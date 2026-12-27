import { CheckCircleOutlined, EnvironmentOutlined, ExclamationCircleOutlined } from '@ant-design/icons'
import { VideoThumbnail } from '../../shared/components/media/VideoThumbnail'
import { groupDeliveryObjects } from './groupDeliveryObjects'
import { useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Checkbox,
  Col,
  Collapse,
  Form,
  Input,
  Row,
  Select,
  Skeleton,
  Space,
  Tabs,
  Tag,
  Typography,
} from 'antd'
import { ApiError } from '../../shared/api/httpClient'
import { useI18n } from '../../shared/i18n'
import {
  deliveryApi,
  type ResultReview,
  type ResultReviewHistory,
  type RevisionReasonCode,
  type RevisionRequestBody,
} from './api'
import { customerDeliveryPanelMessages } from './customerDeliveryPanel.messages'
import { DeliveryRoundHistory } from './DeliveryRoundHistory'
import { formatDeliveryMediaLabel } from './formatDeliveryMediaLabel'
import { ImagePreview } from '../../shared/components/media/ImagePreview'
import { ChecklistGuidance, hasChecklistGuidance } from '../../shared/components/ChecklistGuidance'

type Props = {
  orderId: string
  missionId?: string
  hideHistory?: boolean
  onRoundLoaded?: (reviewRoundId: string) => void
  onComplete: () => void
  onSubmitted: (ticket: { id: string; code: string }) => void
}
const reasonCodes: RevisionReasonCode[] = [
  'MISSING_EVIDENCE',
  'POOR_QUALITY',
  'WRONG_LOCATION',
  'REQUIREMENT_NOT_MET',
  'OTHER',
]

export function CustomerResultReview({
  orderId,
  missionId,
  hideHistory = false,
  onRoundLoaded,
  onComplete,
  onSubmitted,
}: Props) {
  const { t, locale } = useI18n(customerDeliveryPanelMessages)
  const [review, setReview] = useState<ResultReview | null>(null)
  const [history, setHistory] = useState<ResultReviewHistory | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [feedback, setFeedback] = useState<
    Record<
      string,
      { reasonCode: RevisionReasonCode; note: string; evidenceIds: string[] }
    >
  >({})
  const [selectedItems, setSelectedItems] = useState<string[]>([])
  const [generalNote, setGeneralNote] = useState('')
  const [confirm, setConfirm] = useState<'accept' | 'revision' | null>(null)
  const [busy, setBusy] = useState(false)
  // Kept in component state across uncertain network retries; never persisted.
  const [clientRequestId, setClientRequestId] = useState<string | null>(null)
  const [pendingRevision, setPendingRevision] =
    useState<RevisionRequestBody | null>(null)

  async function load() {
    setLoading(true)
    setError(null)
    try {
      const [currentResult, historyResult] = await Promise.allSettled([
        deliveryApi.getResultReview(orderId, undefined, missionId),
        hideHistory
          ? Promise.resolve(null)
          : deliveryApi.getResultReviewHistory(orderId, undefined, missionId),
      ])
      if (currentResult.status === 'rejected') throw currentResult.reason
      setReview(currentResult.value)
      onRoundLoaded?.(currentResult.value.reviewRoundId)
      setHistory(
        historyResult.status === 'fulfilled' ? historyResult.value : null,
      )
    } catch (cause) {
      setError(cause)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    void load()
  }, [orderId, missionId])

  function updateItem(
    id: string,
    patch: Partial<{
      reasonCode: RevisionReasonCode
      note: string
      evidenceIds: string[]
    }>,
  ) {
    setFeedback((current) => {
      const previous = current[id] ?? {
        reasonCode: 'OTHER' as const,
        note: '',
        evidenceIds: [],
      }
      return { ...current, [id]: { ...previous, ...patch } }
    })
  }

  async function submit() {
    if (!review || busy) return
    setBusy(true)
    setError(null)
    try {
      if (confirm === 'accept') {
        await deliveryApi.accept(
          orderId,
          review.reviewRoundId,
          review.roundVersion,
        )
      } else {
        const body =
          pendingRevision ??
          (() => {
            const id =
              clientRequestId ??
              crypto.randomUUID?.() ??
              `${Date.now()}-${Math.random()}`
            const selected = review.items.filter((item) =>
              selectedItems.includes(item.roundItemId),
            )
            const request: RevisionRequestBody = {
              reviewRoundId: review.reviewRoundId,
              expectedRoundVersion: review.roundVersion,
              clientRequestId: id,
              generalNote: generalNote.trim(),
              items: selected.map((item) => ({
                roundItemId: item.roundItemId,
                reasonCode: feedback[item.roundItemId].reasonCode,
                note: feedback[item.roundItemId].note.trim(),
                roundEvidenceIds: feedback[item.roundItemId].evidenceIds.filter(
                  (evidenceId) =>
                    item.evidence.some((e) => e.roundEvidenceId === evidenceId),
                ),
              })),
            }
            setClientRequestId(id)
            setPendingRevision(request)
            return request
          })()
        const response = await deliveryApi.requestRevision(orderId, body)
        setReview({
          ...review,
          existingRequest: {
            revisionRequestId: response.revisionRequestId,
            ticketId: response.ticketId,
            ticketCode: response.ticketCode,
          },
        })
        onSubmitted({ id: response.ticketId, code: response.ticketCode })
        setClientRequestId(null)
        setPendingRevision(null)
      }
      setConfirm(null)
      onComplete()
      if (confirm === 'accept') await load()
    } catch (cause) {
      // Do not refresh/remap a stale round: preserve all feedback for explicit customer review.
      setConfirm(null)
      setError(cause)
    } finally {
      setBusy(false)
    }
  }

  if (loading)
    return (
      <div className="delivery-review-round">
        <Skeleton active paragraph={{ rows: 2 }} />
      </div>
    )
  if (error && !review)
    return (
      <Alert
        type="error"
        showIcon
        message={error instanceof Error ? error.message : t.genericError}
        action={
          <Button type="link" onClick={() => void load()}>
            {t.retry}
          </Button>
        }
      />
    )
  if (!review) return null
  const revisionLocked = pendingRevision !== null
  const showRoundDelta = review.roundNumber > 1
  const objectGroups = groupDeliveryObjects(review.items, t.objectOtherGroup)
  const hasObjectGroups = objectGroups.some((group) => group.objectName !== null)

  function renderReviewCollapseItem(
    item: ResultReview['items'][number],
    index: number,
  ) {
    const value = feedback[item.roundItemId] ?? {
      reasonCode: 'OTHER' as const,
      note: '',
      evidenceIds: [],
    }
    const selected = selectedItems.includes(item.roundItemId)
    return {
      key: item.roundItemId,
      label: (
        <div className="delivery-review-item-heading">
          <Space size={10}>
            <span className="delivery-review-item-number">
              {String(index + 1).padStart(2, '0')}
            </span>
            <Typography.Text strong>{item.title}</Typography.Text>
          </Space>
          <Space size={6} wrap>
            <Tag>{t.evidenceCount(item.evidence.length)}</Tag>
            {showRoundDelta && (
              <Tag color={item.changedInRound ? 'blue' : 'default'}>
                {item.changedInRound ? t.changedInRound : t.unchangedInRound}
              </Tag>
            )}
            {selected && <Tag color="warning">{t.requestRevision}</Tag>}
          </Space>
        </div>
      ),
      children: (
        <div className="delivery-review-item">
          <div className="delivery-review-item__bar">
            <Checkbox
              disabled={revisionLocked || item.canRequestRevision === false}
              checked={selectedItems.includes(item.roundItemId)}
              onChange={(event) =>
                setSelectedItems((current) =>
                  event.target.checked
                    ? [...current, item.roundItemId]
                    : current.filter((id) => id !== item.roundItemId),
                )
              }
            >
              {t.selectChecklistItem}
            </Checkbox>
            {item.missionCode && (
              <Tag>{t.missionCode(item.missionCode)}</Tag>
            )}
          </div>
          {item.canRequestRevision === false && (
            <Typography.Text type="secondary">
              {t.revisionNotAvailable}
            </Typography.Text>
          )}
          {hasChecklistGuidance(item) && (
            <div className="delivery-review-item__guidance">
              <ChecklistGuidance guidance={item} collapsible={false} />
            </div>
          )}
          <Typography.Text strong>{t.checklistMedia}</Typography.Text>
          <div className="delivery-review-evidence">
            {item.evidence.length === 0 ? (
              <p className="delivery-review-media-empty" role="status">
                {t.noEvidence}
              </p>
            ) : (
              item.evidence.map((evidence, evIndex) => {
                const isVideo = evidence.type
                  .toUpperCase()
                  .includes('VIDEO')
                const label = formatDeliveryMediaLabel(
                  evidence.fileName,
                  evIndex + 1,
                  isVideo,
                  t,
                )
                const isPicked = selected && value.evidenceIds.includes(evidence.roundEvidenceId)
                return (
                <article
                  className={`delivery-review-evidence-card${isPicked ? ' is-picked' : ''}`}
                  key={evidence.roundEvidenceId}
                >
                  {!evidence.previewUrl ? (
                    <span className="delivery-review-media-unavailable">
                      {evidence.accessReason
                        ? t.mediaUnavailable
                        : evidence.previewStatus === 'FAILED'
                          ? t.previewFailed
                          : evidence.previewStatus === 'UNSUPPORTED'
                            ? t.previewUnsupported
                            : evidence.previewStatus === 'PENDING' ||
                                evidence.previewStatus === 'PROCESSING'
                              ? t.previewPending
                              : t.mediaUnavailable}
                    </span>
                  ) : isVideo ? (
                    <VideoThumbnail
                      poster={evidence.thumbnailUrl}
                      src={evidence.previewUrl}
                      mediaId={evidence.mediaAssetId}
                      fileName={label}
                      fileSize={evidence.size}
                      original={evidence.previewStatus !== 'READY'}
                    />
                  ) : (
                    <ImagePreview
                      src={evidence.thumbnailUrl ?? evidence.previewUrl}
                      mediaId={evidence.mediaAssetId}
                      fileSize={evidence.size}
                      original={evidence.previewStatus !== 'READY'}
                      previewSrc={evidence.previewUrl}
                      fileName={label}
                    />
                  )}
                  <Checkbox
                    disabled={revisionLocked || !selected}
                    checked={value.evidenceIds.includes(
                      evidence.roundEvidenceId,
                    )}
                    onChange={(event) =>
                      updateItem(item.roundItemId, {
                        evidenceIds: event.target.checked
                          ? [
                              ...value.evidenceIds,
                              evidence.roundEvidenceId,
                            ]
                          : value.evidenceIds.filter(
                              (id) => id !== evidence.roundEvidenceId,
                            ),
                      })
                    }
                  >
                    <Typography.Text
                      className="delivery-review-file-name"
                      ellipsis={{ tooltip: label }}
                    >
                      {label}
                    </Typography.Text>
                  </Checkbox>
                  <Typography.Text type="secondary">
                    {formatSize(evidence.size)}
                  </Typography.Text>
                </article>
                )
              })
            )}
          </div>
          {selected && (
            <Form
              layout="vertical"
              component="div"
              className="delivery-review-feedback"
            >
              <Row gutter={[16, 12]} align="top">
                <Col xs={24} lg={8}>
                  <Form.Item
                    label={t.reasonLabel}
                    htmlFor={`reason-${item.roundItemId}`}
                  >
                    <Select
                      id={`reason-${item.roundItemId}`}
                      disabled={revisionLocked}
                      value={value.reasonCode}
                      onChange={(reasonCode: RevisionReasonCode) =>
                        updateItem(item.roundItemId, { reasonCode })
                      }
                      options={reasonCodes.map((code) => ({
                        value: code,
                        label: t.reasonCodes[code],
                      }))}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} lg={16}>
                  <Form.Item
                    label={t.itemNote}
                    htmlFor={`note-${item.roundItemId}`}
                    required
                  >
                    <Input.TextArea
                      id={`note-${item.roundItemId}`}
                      disabled={revisionLocked}
                      autoSize={{ minRows: 3, maxRows: 7 }}
                      placeholder={t.itemNotePlaceholder}
                      showCount
                      maxLength={2000}
                      value={value.note}
                      onChange={(event) =>
                        updateItem(item.roundItemId, {
                          note: event.target.value,
                        })
                      }
                      required
                    />
                  </Form.Item>
                </Col>
              </Row>
            </Form>
          )}
        </div>
      ),
    }
  }

  const pastRounds = hideHistory
    ? []
    : (history?.rounds ?? []).filter(
        (round) => round.reviewRoundId !== review.reviewRoundId,
      )

  const latestRoundView = (
    <section
      className="delivery-review-round"
      aria-labelledby="result-review-title"
    >
      <div className="delivery-section__head">
        <div>
          <h3 id="result-review-title">{t.reviewRound(review.roundNumber)}</h3>
          <p>
            {t.publishedAt(new Date(review.publishedAt).toLocaleString(locale))}
          </p>
        </div>
      </div>
      {review.blockedReason && (
        <Alert type="warning" showIcon message={review.blockedReason} />
      )}
      {review.existingRequest && (
        <Alert
          type="info"
          showIcon
          message={t.requestAlreadyExists(review.existingRequest.ticketCode)}
          action={
            <a
              href={`#help/tickets/${encodeURIComponent(review.existingRequest.ticketId)}`}
            >
              {t.openTicket}
            </a>
          }
        />
      )}
      {hasObjectGroups ? (
        <div className="delivery-object-groups">
          {objectGroups.map((group) => {
            const totalFiles = group.items.reduce(
              (sum, row) => sum + row.evidence.length,
              0,
            )
            return (
              <section key={group.key} className="delivery-object-group">
                <header className="delivery-object-group__head">
                  <div className="delivery-object-group__title">
                    <span className="delivery-object-group__icon" aria-hidden="true">
                      <EnvironmentOutlined />
                    </span>
                    <h4>{group.objectName}</h4>
                  </div>
                  <div className="delivery-object-group__badges">
                    <span className="delivery-object-group__count is-items">
                      {t.objectSummary(group.items.length, totalFiles)}
                    </span>
                  </div>
                </header>
                <Collapse
                  accordion
                  className="delivery-review-collapse"
                  expandIconPosition="end"
                  items={group.items.map((item, index) =>
                    renderReviewCollapseItem(item, index),
                  )}
                />
              </section>
            )
          })}
        </div>
      ) : (
        <Collapse
          accordion
          className="delivery-review-collapse"
          expandIconPosition="end"
          items={review.items.map((item, index) =>
            renderReviewCollapseItem(item, index),
          )}
        />
      )}
      {review.canSubmitRevision &&
        !review.existingRequest &&
        selectedItems.length > 0 && (
          <label className="delivery-feedback-label">
            {t.generalNote}
            <Input.TextArea
              disabled={revisionLocked}
              rows={2}
              maxLength={2000}
              value={generalNote}
              onChange={(event) => setGeneralNote(event.target.value)}
            />
          </label>
        )}
      {((review.canSubmitRevision && !review.existingRequest) ||
        (review.canAcceptResult && !review.existingRequest)) && (
        <footer className="delivery-review-actions">
          <span className="delivery-review-actions__hint">
            {selectedItems.length > 0
              ? t.selectedItemsForRevision(selectedItems.length)
              : t.reviewDecisionHint}
          </span>
          <div className="delivery-actions">
            {review.canSubmitRevision &&
              !review.existingRequest &&
              selectedItems.length > 0 && (
                <Button
                  onClick={() => setConfirm('revision')}
                  disabled={
                    busy ||
                    selectedItems.some((id) => !feedback[id]?.note.trim())
                  }
                >
                  {revisionLocked ? t.retrySubmission : t.sendStructuredRequest}
                </Button>
              )}
            {review.canAcceptResult && !review.existingRequest && (
              <Button
                type="primary"
                onClick={() => setConfirm('accept')}
                disabled={busy || revisionLocked}
              >
                {missionId ? t.acceptMission : t.acceptAll}
              </Button>
            )}
          </div>
        </footer>
      )}
      {confirm && (
        <div
          className={`delivery-review-confirm is-${confirm}`}
          role="alertdialog"
          aria-labelledby="review-confirm-title"
        >
          <div className="delivery-review-confirm__body">
            <span className="delivery-review-confirm__icon" aria-hidden="true">
              {confirm === 'accept' ? (
                <CheckCircleOutlined />
              ) : (
                <ExclamationCircleOutlined />
              )}
            </span>
            <div className="delivery-review-confirm__copy">
              <h4 id="review-confirm-title">
                {confirm === 'accept'
                  ? missionId
                    ? t.acceptMissionTitle
                    : t.acceptAllConfirmTitle
                  : t.revisionConfirmTitle}
              </h4>
              <p>
                {confirm === 'accept'
                  ? missionId
                    ? t.acceptMissionBody
                    : t.acceptAllConfirmBody
                  : t.revisionConfirmBody}
              </p>
            </div>
          </div>
          <div className="delivery-actions delivery-review-confirm__actions">
            <Button onClick={() => setConfirm(null)} disabled={busy}>
              {t.cancel}
            </Button>
            <Button type="primary" onClick={() => void submit()} loading={busy}>
              {t.confirmSend}
            </Button>
          </div>
        </div>
      )}
      {Boolean(error) && (
        <Alert
          type="error"
          showIcon
          message={
            error instanceof ApiError && error.status === 409
              ? t.staleRound
              : error instanceof Error
                ? error.message
                : t.genericError
          }
          description={
            error instanceof ApiError && error.status === 409
              ? t.staleRoundHelp
              : undefined
          }
          action={
            error instanceof ApiError && error.status === 409 ? (
              <Button
                type="link"
                onClick={() => {
                  setPendingRevision(null)
                  setClientRequestId(null)
                  setSelectedItems([])
                  void load()
                }}
              >
                {t.reloadRound}
              </Button>
            ) : undefined
          }
        />
      )}
    </section>
  )

  if (!pastRounds.length) return latestRoundView

  return (
    <Tabs
      className="delivery-customer-tabs"
      defaultActiveKey="latest"
      items={[
        {
          key: 'latest',
          label: t.latestResultTab,
          children: latestRoundView,
        },
        {
          key: 'history',
          label: t.historyTab(pastRounds.length),
          children: <DeliveryRoundHistory rounds={pastRounds} />,
        },
      ]}
    />
  )
}

function formatSize(size: number) {
  return size > 0 ? `${Math.ceil(size / 1024)} KB` : ''
}
