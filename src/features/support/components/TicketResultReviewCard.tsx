import {
  EnvironmentOutlined,
  FileSearchOutlined,
} from '@ant-design/icons'
import { VideoThumbnail } from '../../../shared/components/media/VideoThumbnail'
import { useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Collapse,
  Empty,
  Skeleton,
  Space,
  Tag,
  Typography,
} from 'antd'
import { useI18n, defineMessages } from '../../../shared/i18n'
import { supportApi } from '../api/supportApi'
import { ChecklistGuidance } from '../../../shared/components/ChecklistGuidance'
import { ImagePreview } from '../../../shared/components/media/ImagePreview'
import { groupDeliveryObjects } from '../../delivery/groupDeliveryObjects'
import { formatDeliveryMediaLabel } from '../../delivery/formatDeliveryMediaLabel'
import './TicketResultReviewCard.css'
import type { TicketResultReviewResponse } from '../api/supportApi'

const messages = defineMessages({
  vi: {
    title: 'Kết quả đã đánh giá',
    round: (n: number) => `Đợt ${n}`,
    reason: 'Lý do khách yêu cầu',
    note: 'Ghi chú của khách hàng',
    general: 'Ghi chú chung của khách hàng',
    noFeedback: 'Phiếu này chưa có nội dung đánh giá kết quả.',
    evidence: 'Bằng chứng được chọn',
    unavailable: 'Tệp không còn khả dụng',
    itemCount: (count: number) => `${count} hạng mục`,
    fileCount: (count: number) => `${count} tệp`,
    mediaFallbackImage: (index: number) => `Ảnh kết quả #${index}`,
    mediaFallbackVideo: (index: number) => `Video kết quả #${index}`,
    objectOtherGroup: 'Hạng mục khác',
    missionLabel: (code: string) => `Nhiệm vụ ${code}`,
    reasons: {
      MISSING_EVIDENCE: 'Thiếu bằng chứng',
      POOR_QUALITY: 'Chất lượng kém',
      WRONG_LOCATION: 'Sai vị trí',
      REQUIREMENT_NOT_MET: 'Chưa đáp ứng yêu cầu',
      OTHER: 'Khác',
    },
    loading: 'Đang tải kết quả đánh giá…',
    retry: 'Thử lại',
    error: 'Không tải được kết quả đánh giá.',
    noOrder: 'Phiếu này không liên kết với kết quả đơn hàng.',
    scopeResponseTitle: 'Phản hồi về phạm vi yêu cầu',
    scopeWaiting:
      'Quản lý cho biết hạng mục này nằm ngoài phạm vi đơn hàng. Vui lòng xem lý do bên dưới.',
    scopeAcknowledged: 'Bạn đã xác nhận đã nhận phản hồi này.',
    acknowledge: 'Tôi đã nhận phản hồi',
    acknowledgeFailed: 'Không xác nhận được phản hồi. Vui lòng thử lại.',
  },
  en: {
    title: 'Reviewed results',
    round: (n: number) => `Round ${n}`,
    reason: 'Customer reason',
    note: 'Customer note',
    general: 'Customer general note',
    noFeedback: 'This ticket has no result review feedback.',
    evidence: 'Selected evidence',
    unavailable: 'File is no longer available',
    itemCount: (count: number) => `${count} item${count === 1 ? '' : 's'}`,
    fileCount: (count: number) => `${count} file${count === 1 ? '' : 's'}`,
    mediaFallbackImage: (index: number) => `Result photo #${index}`,
    mediaFallbackVideo: (index: number) => `Result video #${index}`,
    objectOtherGroup: 'Other items',
    missionLabel: (code: string) => `Mission ${code}`,
    reasons: {
      MISSING_EVIDENCE: 'Missing evidence',
      POOR_QUALITY: 'Poor quality',
      WRONG_LOCATION: 'Wrong location',
      REQUIREMENT_NOT_MET: 'Requirement not met',
      OTHER: 'Other',
    },
    loading: 'Loading result review…',
    retry: 'Retry',
    error: 'Could not load the result review.',
    noOrder: 'This ticket is not linked to an order result.',
    scopeResponseTitle: 'Scope decision',
    scopeWaiting:
      'The manager marked this checklist item as outside the order scope. Please review the explanation below.',
    scopeAcknowledged: 'You confirmed that you received this response.',
    acknowledge: 'I received this response',
    acknowledgeFailed: 'Could not acknowledge the response. Please retry.',
  },
})

export function TicketResultReviewCard({ ticketId }: { ticketId: string }) {
  const { t } = useI18n(messages)
  const [data, setData] = useState<TicketResultReviewResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null)
  async function load() {
    setLoading(true)
    setFailed(false)
    try {
      setData(await supportApi.getResultReview(ticketId))
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    void load()
  }, [ticketId])
  if (loading)
    return (
      <section
        className="sp-card"
        role="status"
        aria-busy="true"
        aria-label={t.loading}
      >
        <Skeleton active paragraph={{ rows: 2 }} />
      </section>
    )
  if (failed)
    return (
      <Alert
        type="error"
        showIcon
        message={t.error}
        action={
          <Button type="link" onClick={() => void load()}>
            {t.retry}
          </Button>
        }
      />
    )
  if (!data) return null
  const feedbackItems = data.items.filter(
    (item) => item.reasonCode || item.note || item.roundEvidenceIds.length > 0,
  )
  const hasFeedback = Boolean(data.generalNote) || feedbackItems.length > 0
  const orderId = data.orderId
  async function acknowledge(caseItemId: string) {
    setAcknowledgingId(caseItemId)
    try {
      await supportApi.acknowledgeOutOfScope(orderId, caseItemId)
      await load()
    } catch {
      setFailed(true)
    } finally {
      setAcknowledgingId(null)
    }
  }
  return (
    <Card
      className="sp-result-review"
      title={
        <div className="sp-result-review__head-title">
          <span className="sp-result-review__head-icon" aria-hidden="true">
            <FileSearchOutlined />
          </span>
          <span>{t.title}</span>
          <Tag color="blue">{t.round(data.roundNumber)}</Tag>
        </div>
      }
      extra={<span className="sp-result-review__total">{t.itemCount(feedbackItems.length)}</span>}
    >
      {data.generalNote && (
        <div className="sp-result-review__general">
          <Typography.Text strong>{t.general}</Typography.Text>
          <Typography.Paragraph>{data.generalNote}</Typography.Paragraph>
        </div>
      )}
      {!hasFeedback ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={t.noFeedback}
        />
      ) : feedbackItems.length > 0 ? (
        (() => {
          const objectGroups = groupDeliveryObjects(feedbackItems, t.objectOtherGroup)
          const hasObjectGroups = objectGroups.some((group) => group.objectName !== null)
          const renderItemPanel = (
            item: TicketResultReviewResponse['items'][number],
            index: number,
          ) => {
            const selectedEvidence = item.evidence.filter((e) =>
              item.roundEvidenceIds.includes(e.roundEvidenceId),
            )
            return {
              key: item.roundItemId,
              label: (
                <div className="sp-result-review__item-heading">
                  <div className="sp-result-review__item-title">
                    <span className="sp-result-review__item-num">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <div>
                      <strong>{item.title}</strong>
                      <div className="sp-result-review__item-meta">
                        {item.missionCode && (
                          <span className="sp-result-review__mission-chip">
                            {t.missionLabel(item.missionCode)}
                          </span>
                        )}
                        {item.roundNumber != null && item.roundNumber !== data.roundNumber && (
                          <span>{t.round(item.roundNumber)}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="sp-result-review__item-badges">
                    <Tag color="gold">{t.reasons[item.reasonCode] ?? t.reasons.OTHER}</Tag>
                    <span className="sp-result-review__file-pill">
                      {t.fileCount(selectedEvidence.length)}
                    </span>
                  </div>
                </div>
              ),
              children: (
                <div className={`sp-result-review__body${selectedEvidence.length ? ' has-evidence' : ''}`}>
                  <div className="sp-result-review__feedback">
                    {item.note && (
                      <dl className="sp-result-review__details">
                        <div>
                          <dt>{t.note}</dt>
                          <dd className="sp-result-review__note">{item.note}</dd>
                        </div>
                      </dl>
                    )}
                    <ChecklistGuidance guidance={item} collapsible={false} />
                  </div>
                  {selectedEvidence.length > 0 && (
                    <div className="sp-result-review__evidence">
                      <Typography.Text strong>{t.evidence}</Typography.Text>
                      <div className="sp-result-review__media">
                        {selectedEvidence.map((e, evIndex) => {
                          const isVideo = e.type.toUpperCase().includes('VIDEO')
                          const label = formatDeliveryMediaLabel(
                            e.fileName,
                            evIndex + 1,
                            isVideo,
                            t,
                          )
                          return (
                            <div
                              className="sp-result-review__asset"
                              key={e.roundEvidenceId}
                            >
                              {isVideo && e.previewUrl ? (
                                <VideoThumbnail
                                  src={e.previewUrl}
                                  poster={e.thumbnailUrl}
                                  fileName={label}
                                  fileSize={e.size}
                                  fallbackUrl={e.url}
                                />
                              ) : e.previewUrl ? (
                                <ImagePreview
                                  src={e.thumbnailUrl ?? e.previewUrl}
                                  previewSrc={e.previewUrl}
                                  fileName={label}
                                />
                              ) : (
                                <Empty
                                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                                  description={t.unavailable}
                                />
                              )}
                              {e.url ? (
                                <Typography.Link
                                  href={e.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  ellipsis
                                  title={label}
                                >
                                  {label}
                                </Typography.Link>
                              ) : (
                                <Typography.Text ellipsis={{ tooltip: label }}>
                                  {label}
                                </Typography.Text>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ),
            }
          }

          if (hasObjectGroups) {
            return (
              <div className="sp-result-review__object-groups">
                {objectGroups.map((group) => (
                  <section key={group.key} className="sp-result-review__object-group">
                    <header className="sp-result-review__object-head">
                      <div className="sp-result-review__object-title">
                        <span className="sp-result-review__object-icon" aria-hidden="true">
                          <EnvironmentOutlined />
                        </span>
                        <h4>{group.objectName}</h4>
                      </div>
                      <span className="sp-result-review__total">
                        {t.itemCount(group.items.length)}
                      </span>
                    </header>
                    <Collapse
                      className="sp-result-review__items"
                      bordered={false}
                      defaultActiveKey={[group.items[0].roundItemId]}
                      expandIconPosition="end"
                      items={group.items.map((item, idx) => renderItemPanel(item, idx))}
                    />
                  </section>
                ))}
              </div>
            )
          }

          return (
            <Collapse
              className="sp-result-review__items"
              bordered={false}
              defaultActiveKey={[feedbackItems[0].roundItemId]}
              expandIconPosition="end"
              items={feedbackItems.map((item, idx) => renderItemPanel(item, idx))}
            />
          )
        })()
      ) : null}
      {(data.outOfScopeItems ?? []).length > 0 && (
        <section
          className="sp-result-review__scope"
          aria-label={t.scopeResponseTitle}
        >
          <Typography.Title level={5}>{t.scopeResponseTitle}</Typography.Title>
          {(data.outOfScopeItems ?? []).map((item) => (
            <Alert
              key={item.caseItemId}
              type={
                item.status === 'OUT_OF_SCOPE_ACKNOWLEDGED'
                  ? 'success'
                  : 'warning'
              }
              showIcon
              message={item.objectName ? `${item.objectName} · ${item.title}` : item.title}
              description={
                <Space direction="vertical" size={8}>
                  <span>{item.explanation}</span>
                  {item.canAcknowledge ? (
                    <>
                      <span>{t.scopeWaiting}</span>
                      <Button
                        type="primary"
                        loading={acknowledgingId === item.caseItemId}
                        disabled={acknowledgingId !== null}
                        onClick={() => void acknowledge(item.caseItemId)}
                      >
                        {t.acknowledge}
                      </Button>
                    </>
                  ) : item.status === 'OUT_OF_SCOPE_ACKNOWLEDGED' ? (
                    <span>{t.scopeAcknowledged}</span>
                  ) : null}
                </Space>
              }
            />
          ))}
        </section>
      )}
    </Card>
  )
}
