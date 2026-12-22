import { useEffect, useState } from 'react'
import { Alert, Button, Input, Spin, Tag } from 'antd'
import { Modal } from '../../../../shared/components/ui'
import { apiRequest } from '../../../../shared/api/httpClient'
import { useLanguage } from '../../../../shared/i18n'
import {
  serviceLabel,
  type Compatibility,
} from '../../../customer/pages/CreateOrder/objectServices/contract'
import type { Config } from './model'
import { ChecklistRuleEditor } from './ChecklistRuleEditor'
import './checklistProposals.css'

type Origin = {
  seedCode: string
  decision: 'KEEP' | 'REVISE' | 'CONSOLIDATE'
  definitionId: string | null
  content: string | null
  active: boolean
  imageAssessmentEnabled: boolean
}
type Proposal = {
  code: string
  revision: number
  stage: 'PROPOSED' | 'DEFERRED'
  titleVi: string
  titleEn: string
  acceptanceVi: string
  acceptanceEn: string
  mediaType: 'IMAGE' | 'VIDEO'
  imageCriterionVi: string | null
  origins: Origin[]
  profileIds: string[]
}
export type Comparison = Pick<Config, 'profiles' | 'types' | 'cells'> & {
  proposals: Proposal[]
}
const symbols: Record<Compatibility, string> = {
  RECOMMENDED: 'R',
  AVAILABLE: 'A',
  REVIEW_REQUIRED: 'X',
  NOT_SUPPORTED: 'B',
}

export default function ChecklistProposals({
  onClose,
}: {
  onClose: () => void
}) {
  const { lang } = useLanguage()
  const t = (vi: string, en: string) => (lang === 'vi' ? vi : en)
  const [data, setData] = useState<Comparison>()
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  const [selected, select] = useState<{ profile: string; type: string }>()
  const [query, search] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void apiRequest<Comparison>(
      '/api/admin/monitoring-objects/checklist-proposals',
      { signal },
    )
      .then((view) => {
        if (!signal.aborted) setData(view)
      })
      .catch(() => {
        if (!signal.aborted) fail(true)
      })
    return () => controller.abort()
  }, [attempt])

  const profile = data?.profiles.find((p) => p.id === selected?.profile)
  const type = data?.types.find((o) => o.code === selected?.type)
  const cells = new Map(
    data?.cells.map((c) => [c.typeCode + '/' + c.serviceId, c]),
  )
  const chosen = cells.get(type?.code + '/' + profile?.id)
  const reason = chosen && t(chosen.reasonVi, chosen.reasonEn)
  const matches = data?.proposals.filter(
    (p) =>
      (!profile || p.profileIds.includes(profile.id)) &&
      [
        p.code,
        p.titleVi,
        p.titleEn,
        ...p.origins.flatMap((o) => [o.seedCode, o.content ?? '']),
      ].some((value) =>
        value.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  )
  const decisions = {
    KEEP: t('Giữ', 'Keep'),
    REVISE: t('Chuẩn hóa', 'Revise'),
    CONSOLIDATE: t('Gộp nguồn', 'Consolidate'),
  }
  return (
    <Modal
      title={t('Đối chiếu checklist', 'Compare checklists')}
      width={1160}
      onClose={onClose}
      footer={<Button onClick={onClose}>{t('Đóng', 'Close')}</Button>}
    >
      {failed ? (
        <Alert
          type="error"
          message={t('Chưa tải được danh mục.', 'Could not load catalog.')}
          action={
            <Button
              onClick={() => {
                fail(false)
                retry((a) => a + 1)
              }}
            >
              {t('Thử lại', 'Retry')}
            </Button>
          }
        />
      ) : !data ? (
        <Spin />
      ) : (
        <div className="od-check-proposals">
          <p>
            {t(
              'Chọn một ô để xem và cấu hình công việc. Phát hành quy tắc không tự bật dịch vụ.',
              'Select a cell to review and configure tasks. Publishing a rule does not activate the service.',
            )}
          </p>
          <details open={!profile}>
            <summary>
              {t('Ma trận dịch vụ và đối tượng', 'Service and object matrix')} ·{' '}
              {data.profiles.length} × {data.types.length}
            </summary>
            <p className="od-check-legend">
              {Object.entries(symbols).map(([key, value]) => (
                <span key={key}>
                  {value} · {serviceLabel(key as Compatibility, t)}
                </span>
              ))}
            </p>
            <div className="od-check-matrix">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{t('Dịch vụ', 'Service')}</th>
                    {data.types.map((o) => (
                      <th scope="col" key={o.code}>
                        {t(o.nameVi, o.nameEn)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.profiles.map((p) => (
                    <tr key={p.id}>
                      <th scope="row">{t(p.nameVi, p.nameEn)}</th>
                      {data.types.map((o) => {
                        const grade =
                          cells.get(o.code + '/' + p.id)?.compatibility ??
                          'REVIEW_REQUIRED'
                        const label = [
                          t(p.nameVi, p.nameEn),
                          t(o.nameVi, o.nameEn),
                          serviceLabel(grade, t),
                        ].join(' · ')
                        return (
                          <td key={o.code}>
                            <button
                              type="button"
                              aria-label={label}
                              title={label}
                              aria-pressed={
                                p.id === profile?.id && o.code === type?.code
                              }
                              onClick={() => {
                                select({ profile: p.id, type: o.code })
                                search('')
                              }}
                            >
                              {symbols[grade]}
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          {profile && type && (
            <section>
              <strong>
                {t(profile.nameVi, profile.nameEn)} ·{' '}
                {t(type.nameVi, type.nameEn)}
              </strong>
              <Button
                type="link"
                onClick={() => {
                  select(undefined)
                  search('')
                }}
              >
                {t('Xem tất cả', 'Show all')}
              </Button>
              <p>
                {serviceLabel(chosen?.compatibility ?? 'REVIEW_REQUIRED', t)}{' '}
                {reason}
                {!chosen &&
                  t(' · Chưa cấu hình quan hệ', ' · Unconfigured pairing')}
              </p>
              {!type.active && (
                <Tag>{t('Loại đối tượng đã tắt', 'Inactive object type')}</Tag>
              )}
              {!profile.pilot && (
                <Tag>{t('Chưa thí điểm', 'Deferred service')}</Tag>
              )}
              {!profile.active && (
                <Tag>{t('Dịch vụ chưa bật', 'Inactive service')}</Tag>
              )}
              {profile.blockers.map((b) => (
                <Tag color="orange" key={b}>
                  {serviceLabel(b, t)}
                </Tag>
              ))}
            </section>
          )}
          <div className="od-check-filter">
            <strong>
              {matches?.length} {t('công việc', 'tasks')}
            </strong>
            <Input
              allowClear
              value={query}
              onChange={(e) => search(e.target.value)}
              aria-label={t('Tìm checklist', 'Search checklists')}
              placeholder={t(
                'Tên hoặc mã cũ, mã đề xuất',
                'Name, original or proposed code',
              )}
            />
          </div>
          {!matches?.length && (
            <p role="status">
              {t('Không có công việc phù hợp.', 'No matching tasks.')}
            </p>
          )}
          {matches?.map((p) => (
            <article key={p.code}>
              <header>
                <strong>
                  {p.code} · {t(p.titleVi, p.titleEn)}
                </strong>
                <Tag>
                  {p.mediaType === 'VIDEO'
                    ? t('Video liên tục', 'Continuous video')
                    : t('Ảnh', 'Photos')}
                </Tag>
                <Tag color={p.stage === 'DEFERRED' ? 'default' : 'blue'}>
                  {p.stage === 'DEFERRED'
                    ? t('Để sau', 'Deferred')
                    : t('Ưu tiên', 'Priority')}{' '}
                  · V{p.revision}
                </Tag>
                {!p.origins.length && (
                  <Tag color="green">{t('Bổ sung', 'New')}</Tag>
                )}
              </header>
              {!profile && (
                <small>
                  {data.profiles
                    .filter((s) => p.profileIds.includes(s.id))
                    .map((s) => t(s.nameVi, s.nameEn))
                    .join(' · ')}
                </small>
              )}
              <div className="od-check-pair">
                <div>
                  <b>{t('Nguồn hiện tại', 'Existing sources')}</b>
                  {!p.origins.length && (
                    <p>
                      {t(
                        'Chưa có mẫu tương ứng.',
                        'No corresponding template.',
                      )}
                    </p>
                  )}
                  {p.origins.map((o) => (
                    <p key={o.seedCode}>
                      <Tag>{decisions[o.decision]}</Tag>
                      {o.seedCode} ·{' '}
                      {o.definitionId
                        ? o.content
                        : t('Thiếu dữ liệu nguồn', 'Source missing')}
                      {o.definitionId &&
                        !o.active &&
                        t(' (đã tắt)', ' (inactive)')}
                      {o.imageAssessmentEnabled && p.mediaType === 'VIDEO' && (
                        <small>
                          {t(
                            'Mẫu cũ đang bật AI ảnh.',
                            'Image AI is enabled on the old template.',
                          )}
                        </small>
                      )}
                    </p>
                  ))}
                </div>
                <div>
                  <b>{t('Nghiệm thu đề xuất', 'Proposed acceptance')}</b>
                  <p>{t(p.acceptanceVi, p.acceptanceEn)}</p>
                  <small>
                    {p.imageCriterionVi
                      ? t('AI từng ảnh · ', 'Image AI (VI) · ') +
                        p.imageCriterionVi
                      : t(
                          'Không dùng AI đánh giá ảnh.',
                          'Image assessment disabled.',
                        )}
                  </small>
                </div>
              </div>
              {profile && type && (
                <ChecklistRuleEditor
                  key={profile.id + '/' + type.code + '/' + p.revision}
                  profileId={profile.id}
                  typeCode={type.code}
                  typeName={t(type.nameVi, type.nameEn)}
                  code={p.code}
                  revision={p.revision}
                  video={p.mediaType === 'VIDEO'}
                  deferred={!profile.pilot || p.stage === 'DEFERRED'}
                />
              )}
            </article>
          ))}
        </div>
      )}
    </Modal>
  )
}
