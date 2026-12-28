import { Card, Space, Tag } from 'antd'
import { useI18n } from '../../../../../shared/i18n'
import type { Snapshot } from '../../../../../shared/components/ScopeHistory'
import type { Original } from '../../../../customer/pages/CreateOrder/objectChecklists/RequestPanel'
import type { BodyV2 } from '../../../../customer/pages/CreateOrder/objects/draft'

export type ManagerScopeSnapshot = Snapshot

export type ManagerScopeResult = {
  selected: ManagerScopeSnapshot
}

function zoneStatusTag(
  status: Snapshot['report']['zones'][number]['status'] | undefined,
  tr: (vi: string, en: string) => string,
) {
  if (!status || status === 'INSIDE') {
    return <Tag color="green">{tr('Trong vùng bay', 'Inside flight zone')}</Tag>
  }
  if (status === 'OUTSIDE') {
    return <Tag color="red">{tr('Ngoài vùng bay', 'Outside flight zone')}</Tag>
  }
  return <Tag color="orange">{tr('Giao biên / cần xem xét', 'Near boundary')}</Tag>
}

export function ManagerObjectScopeCard({
  scope,
  mode,
}: {
  scope: ManagerScopeSnapshot
  mode: 'overview' | 'area'
}) {
  const { lang } = useI18n({ vi: {}, en: {} })
  const tr = (vi: string, en: string) => (lang === 'en' ? en : vi)
  const objects = scope.body.objects ?? []
  if (!objects.length) return null

  const v2Body = scope.body as Partial<BodyV2> & {
    serviceNames?: Record<string, { vi: string; en: string }>
    checklistRequests?: Array<{ original: Original }>
  }
  const apps = v2Body.serviceApplications ?? []
  const serviceNames = v2Body.serviceNames ?? {}
  const customServices = v2Body.customServiceRequests ?? []
  const requests = (v2Body.checklistRequests ?? []).map((r) => r.original)

  const appServiceName = (app: (typeof apps)[number]) => {
    const snapService = scope.serviceSnapshot?.applications?.[app.applicationId]?.service
    if (snapService) {
      return tr(snapService.nameVi, snapService.nameEn)
    }
    if (app.serviceId) {
      const named = serviceNames[app.serviceId]
      return named ? tr(named.vi, named.en) : app.serviceId
    }
    const custom = customServices.find((q) => q.requestId === app.customRequestId)
    return custom?.name || tr('Dịch vụ theo yêu cầu', 'Custom service')
  }

  return (
    <section
      className="odm-or-card"
      style={mode === 'area' ? { marginBlockEnd: 16 } : undefined}
      aria-label={
        mode === 'area'
          ? tr('Đối tượng trong vùng bay', 'Objects inside flight boundary')
          : tr('Đối tượng giám sát & dịch vụ', 'Monitoring objects & services')
      }
    >
      <header className="odm-or-card-head">
        <span className="odm-or-card-title">
          {mode === 'area'
            ? tr(
                `Đối tượng giám sát trong vùng bay (${objects.length})`,
                `Monitoring objects in boundary (${objects.length})`,
              )
            : tr(
                `Đối tượng giám sát & dịch vụ (${objects.length})`,
                `Monitoring objects & services (${objects.length})`,
              )}
        </span>
      </header>
      <div
        className="odm-or-card-body"
        style={{ display: 'grid', gap: 12 }}
      >
        {objects.map((item) => {
          const typeObj = scope.catalog?.types?.find((t) => t.code === item.typeCode)
          const typeLabel = typeObj ? tr(typeObj.nameVi, typeObj.nameEn) : item.typeCode
          const zone = scope.report?.zones?.find((z) => z.id === item.id)
          const itemApps = apps.filter((a) => a.objectId === item.id)
          const itemRequests = requests.filter(
            (r) =>
              r.kind === 'WORK' &&
              r.targets?.some((target) => target.objectId === item.id),
          )
          const shapeLabel =
            item.shape === 'WHOLE_AREA'
              ? tr('Toàn khu vực', 'Whole area')
              : zone?.source === 'OSM'
                ? tr('Chọn từ bản đồ', 'Selected from map')
                : zone?.source === 'OSM_EDITED'
                  ? tr('Chọn từ bản đồ (đã chỉnh)', 'Selected from map (edited)')
                  : tr('Tự vẽ trên bản đồ', 'Drawn on map')

          return (
            <Card
              key={item.id}
              size="small"
              styles={{ body: { display: 'grid', gap: 8 } }}
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <Space wrap size={6}>
                  <strong>{item.name}</strong>
                  <Tag>{typeLabel}</Tag>
                  <Tag color="blue">{shapeLabel}</Tag>
                  {zone?.areaM2 != null && zone.areaM2 > 0 && (
                    <span style={{ color: '#64748b', fontSize: 12 }}>
                      {Math.round(zone.areaM2).toLocaleString('vi-VN')} m²
                    </span>
                  )}
                </Space>
                {mode === 'area' && zoneStatusTag(zone?.status, tr)}
              </div>

              {itemApps.length > 0 && (
                <Space wrap size={4}>
                  {itemApps.map((app) => (
                    <Tag key={app.applicationId} color="cyan">
                      {appServiceName(app)}
                      {app.focusArea ? ` · ${app.focusArea}` : ''}
                    </Tag>
                  ))}
                </Space>
              )}

              {mode === 'overview' && item.description && (
                <p style={{ margin: 0, color: '#475569', fontSize: 13 }}>
                  {item.description}
                </p>
              )}

              {mode === 'overview' && itemRequests.length > 0 && (
                <div
                  style={{
                    borderTop: '1px solid #eef2f6',
                    paddingTop: 8,
                    display: 'grid',
                    gap: 4,
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#334155' }}>
                    {tr('Hạng mục khách tùy chỉnh / thêm mới', 'Custom checklist items')}
                  </span>
                  {itemRequests.map((req) => (
                    <div key={req.requestId} style={{ fontSize: 13, color: '#334155' }}>
                      • <strong>{req.name}</strong>
                      {(req.images ?? 0) > 0 || (req.videos ?? 0) > 0 ? (
                        <span style={{ color: '#64748b' }}>
                          {' '}
                          (
                          {[
                            (req.images ?? 0) > 0 ? `${req.images} ${tr('ảnh', 'photos')}` : '',
                            (req.videos ?? 0) > 0 ? `${req.videos} video` : '',
                          ]
                            .filter(Boolean)
                            .join(', ')}
                          )
                        </span>
                      ) : null}
                      {req.description ? ` — ${req.description}` : ''}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )
        })}
      </div>
    </section>
  )
}
