import { DownOutlined, EnvironmentOutlined } from '@ant-design/icons'
import type { OperatorMission } from '../../../types/mission'
import { useEffect, useState } from 'react'
import { missionCoverageRadius } from '../missionFormat'
import { useOperatorMissionMap } from '../useOperatorMissionMap'

export function MissionMapCard({
  mission,
  focusRequest = null,
  compact = false,
  title = 'Bản đồ nhiệm vụ',
  locationSubtitle,
  collapsible = false,
  open = true,
  onToggleOpen,
}: {
  mission: OperatorMission
  focusRequest?: { objectId?: string; nonce: number } | null
  compact?: boolean
  title?: string
  locationSubtitle?: string | null
  collapsible?: boolean
  open?: boolean
  onToggleOpen?: () => void
}) {
  const [viewMode, setViewMode] = useState<'area' | 'route'>('area')
  const [activeObjectId, setActiveObjectId] = useState<string | null>(null)
  const { container, target, focusObject } = useOperatorMissionMap(
    mission,
    viewMode,
    setActiveObjectId,
  )
  useEffect(() => {
    if (!focusRequest || !open) return
    setViewMode('area')
    setActiveObjectId(focusRequest.objectId ?? null)
    focusObject(focusRequest.objectId)
  }, [focusRequest, focusObject, open])
  const radius = missionCoverageRadius(mission)
  const monitoringObjects = mission.monitoringObjects ?? []
  const focusedObject = activeObjectId
    ? monitoringObjects.find((obj) => obj.id === activeObjectId) ?? null
    : null
  const accessibleMapDescription = target
    ? `Điểm giám sát tại ${target.latitude.toFixed(6)}, ${target.longitude.toFixed(6)}. ${monitoringObjects.length > 0 ? `Nhiệm vụ gồm ${monitoringObjects.length} đối tượng: ${monitoringObjects.map((o) => o.name).join(', ')}. ` : ''}${mission.coverageArea ? 'Bản đồ hiển thị ranh giới vùng do khách hàng vẽ.' : radius ? `Vùng giám sát bán kính ${radius.meters} mét.` : ''} ${viewMode === 'route' ? 'Bản đồ hiển thị tuyến tham chiếu từ HOME đến điểm giám sát.' : 'Bản đồ tập trung vào vùng giám sát.'}`
    : 'Chưa có tọa độ hợp lệ để hiển thị điểm giám sát.'

  return (
    <section
      className={`odm-card mds-map-card${compact ? ' is-compact' : ''}${!open ? ' is-collapsed' : ''}`}
      aria-labelledby="mission-map-heading"
    >
      <div className="odm-card-header mds-map-header">
        <div className="mds-map-title-wrap">
          <span className="mds-map-title-icon" aria-hidden="true">
            <EnvironmentOutlined />
          </span>
          <div>
            <h2 id="mission-map-heading" className="mds-card-heading">
              {title}
            </h2>
            {locationSubtitle ? (
              <p className="mds-map-subtitle">{locationSubtitle}</p>
            ) : null}
          </div>
        </div>
        <div className="mds-map-actions">
          {open ? (
            <div
              className="mds-map-modes"
              role="group"
              aria-label="Chế độ xem bản đồ"
            >
              <button
                type="button"
                className={`mds-map-mode${viewMode === 'area' ? ' is-active' : ''}`}
                aria-pressed={viewMode === 'area'}
                disabled={!target}
                onClick={() => setViewMode('area')}
              >
                Vùng giám sát
              </button>
              <button
                type="button"
                className={`mds-map-mode${viewMode === 'route' ? ' is-active' : ''}`}
                aria-pressed={viewMode === 'route'}
                disabled={!target}
                onClick={() => setViewMode('route')}
              >
                Toàn tuyến
              </button>
            </div>
          ) : null}
          {collapsible && onToggleOpen ? (
            <button
              type="button"
              className="mds-map-collapse-btn"
              aria-expanded={open}
              onClick={onToggleOpen}
            >
              <span>{open ? 'Thu gọn bản đồ' : 'Mở bản đồ'}</span>
              <DownOutlined
                aria-hidden="true"
                className={`mds-map-collapse-icon${open ? ' is-open' : ''}`}
              />
            </button>
          ) : null}
        </div>
      </div>
      {open ? (
        <>
          <div className="mds-map-viewport">
            <div
              ref={container}
              className="mds-leaflet-map"
              style={{ position: 'absolute', inset: 0, zIndex: 0 }}
              role="region"
              aria-label="Bản đồ vệ tinh nhiệm vụ"
              aria-describedby="mission-map-description"
            />
            <p id="mission-map-description" className="mds-sr-only">
              {accessibleMapDescription}
            </p>

            {focusedObject ? (
              <div className="mds-map-focus-pill" role="status">
                <span className="mds-map-focus-dot" aria-hidden="true" />
                <strong>{focusedObject.name}</strong>
                <span>
                  {[
                    `${focusedObject.checklistCount} hạng mục`,
                    focusedObject.imageCount > 0
                      ? `${focusedObject.imageCount} ảnh`
                      : '',
                    focusedObject.videoCount > 0
                      ? `${focusedObject.videoCount} video`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <button
                  type="button"
                  className="mds-map-focus-reset"
                  aria-label="Xem toàn bộ đối tượng"
                  onClick={() => {
                    setActiveObjectId(null)
                    focusObject()
                  }}
                >
                  ×
                </button>
              </div>
            ) : null}

            {radius ? (
              <div className="mds-map-radius">
                {radius.label}: {radius.meters} m · Diện tích: {radius.area} ·
                Chu vi: {radius.perimeter}
              </div>
            ) : null}

            <div className="mds-map-restriction">
              Vùng cấm bay Tân Sơn Nhất
            </div>
          </div>
          {monitoringObjects.length > 0 ? (
            <div
              className="mds-map-objects"
              role="group"
              aria-label="Đối tượng giám sát trong nhiệm vụ"
            >
              <span className="mds-map-objects-label">
                Đối tượng cần giám sát:
              </span>
              <button
                type="button"
                className={`mds-map-object-chip${activeObjectId === null ? ' is-active' : ''}`}
                aria-pressed={activeObjectId === null}
                onClick={() => {
                  setActiveObjectId(null)
                  focusObject()
                }}
              >
                <span className="mds-chip-dot is-all" aria-hidden="true" />
                <strong>Tất cả</strong>
                <span>({monitoringObjects.length})</span>
              </button>
              {monitoringObjects.map((obj) => {
                const media = [
                  obj.imageCount > 0 ? `${obj.imageCount} ảnh` : '',
                  obj.videoCount > 0 ? `${obj.videoCount} video` : '',
                ]
                  .filter(Boolean)
                  .join(', ')
                const summary = [`${obj.checklistCount} hạng mục`, media]
                  .filter(Boolean)
                  .join(' · ')
                const selected = activeObjectId === obj.id
                return (
                  <button
                    key={obj.id}
                    type="button"
                    className={`mds-map-object-chip${selected ? ' is-active' : ''}`}
                    aria-pressed={selected}
                    onClick={() => {
                      setActiveObjectId(obj.id)
                      focusObject(obj.id)
                    }}
                  >
                    <span className="mds-chip-dot" aria-hidden="true" />
                    <strong>{obj.name}</strong>
                    <span className="mds-chip-divider" aria-hidden="true" />
                    <span>{summary}</span>
                  </button>
                )
              })}
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  )
}
