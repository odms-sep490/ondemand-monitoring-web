import { ImagePreview } from '../../../../../shared/components/media/ImagePreview'
import { VideoThumbnail } from '../../../../../shared/components/media/VideoThumbnail'
import {
  Alert,
  Button,
  Card,
  Collapse,
  Space,
  Spin,
  Tag,
  Typography,
} from 'antd'
import { RetweetOutlined } from '@ant-design/icons'
import { useId } from 'react'
import { formatDeliveryMediaLabel } from '../../../../delivery/formatDeliveryMediaLabel'
import { ChecklistGuidance } from '../../../../../shared/components/ChecklistGuidance'
import './ReworkMissionContextPanel.css'
import { useI18n } from '../../../../../shared/i18n'
import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { missionApi } from '../../../../mission/api/missionApi'
import type { MissionReworkContext } from '../../../../mission/types/mission'
import { reworkMissionContextMessages } from './ReworkMissionContextPanel.messages'

function feedbackReason(
  t: typeof reworkMissionContextMessages.vi,
  code: string,
) {
  return t.reasons[code as keyof typeof t.reasons] ?? code
}

function EvidencePreview({
  evidence,
  index,
  t,
}: {
  evidence: MissionReworkContext['checklists'][number]['customerFeedback'][number]['evidence'][number]
  index: number
  t: typeof reworkMissionContextMessages.vi
}) {
  const isVideo = evidence.mediaType.toUpperCase().includes('VIDEO')
  const fileLabel = formatDeliveryMediaLabel(
    evidence.fileName,
    index + 1,
    isVideo,
    t,
  )
  const unavailableText = evidence.unavailableReason === 'RETENTION_EXPIRED'
    ? t.evidenceExpired
    : evidence.url
      ? t.evidencePreviewPending
      : t.evidenceUnavailable
  return (
    <div className="rework-context-evidence" key={evidence.roundEvidenceId}>
      {isVideo && evidence.previewUrl ? (
        <VideoThumbnail src={evidence.previewUrl} poster={evidence.thumbnailUrl} fileName={fileLabel} fallbackUrl={evidence.url} />
      ) : !isVideo && evidence.previewUrl ? (
        <ImagePreview
          src={evidence.thumbnailUrl ?? evidence.previewUrl}
          previewSrc={evidence.previewUrl}
          fileName={fileLabel}
        />
      ) : (
        <div className="rework-context-evidence__unavailable">
          {unavailableText}
        </div>
      )}
      <Typography.Text ellipsis={{ tooltip: fileLabel }}>
        {fileLabel}
      </Typography.Text>
    </div>
  )
}

export function ReworkMissionContextPanel({
  missionId,
}: {
  missionId: string
}) {
  const { t, locale } = useI18n(reworkMissionContextMessages)
  const headingId = useId()
  const query = useApiQuery(
    () => missionApi.getReworkContext(missionId),
    [missionId],
  )

  if (query.loading && !query.data) {
    return (
      <Card className="rework-context-panel">
        <Spin size="small" /> {t.loading}
      </Card>
    )
  }
  if (query.error || !query.data) {
    return (
      <Alert
        className="rework-context-panel"
        type="error"
        showIcon
        message={t.loadFailed}
        action={
          <Button size="small" onClick={query.reload}>
            {t.retry}
          </Button>
        }
      />
    )
  }

  return (
    <section className="rework-context-panel" aria-labelledby={headingId}>
      <Card
        size="small"
        title={
          <Space>
            <RetweetOutlined aria-hidden="true" />
            <span id={headingId}>{t.title(query.data.missionCode)}</span>
          </Space>
        }
      >
        <p className="rework-context-intro">{t.description}</p>
          <Collapse
            key={missionId}
            className="rework-context-checklists"
            defaultActiveKey={query.data.checklists
              .slice(0, 1)
              .map((item) => item.caseItemId)}
            items={query.data.checklists.map((checklist, index) => ({
              key: checklist.caseItemId,
              label: (
                <span className="rework-context-checklist-title">
                  <span className="rework-context-index">{index + 1}</span>
                  {checklist.title}
                </span>
              ),
              extra: (
                <Tag>{t.feedbackCount(checklist.customerFeedback.length)}</Tag>
              ),
              children: (
                <div className="rework-context-content">
                  {checklist.managerInstructions && (
                    <div className="rework-context-instructions">
                      <strong>{t.managerInstructions}</strong>
                      <p>{checklist.managerInstructions}</p>
                    </div>
                  )}
                  {checklist.customerFeedback.length > 0 && (
                    <section
                      className="rework-context-feedback-list"
                      aria-label={t.customerFeedback}
                    >
                      <h3>{t.customerFeedback}</h3>
                      {checklist.customerFeedback.map((feedback) => (
                        <article
                          className="rework-context-feedback"
                          key={`${feedback.roundNumber}-${feedback.submittedAt}`}
                        >
                          <div className="rework-context-feedback-main">
                            <div className="rework-context-feedback-meta">
                              <div className="rework-context-feedback-tags">
                                <Tag color="gold">
                                  {feedbackReason(t, feedback.reasonCode)}
                                </Tag>
                                <span>{t.round(feedback.roundNumber)}</span>
                              </div>
                              <time dateTime={feedback.submittedAt}>
                                {new Date(feedback.submittedAt).toLocaleString(
                                  locale,
                                  { dateStyle: 'short', timeStyle: 'short' },
                                )}
                              </time>
                            </div>
                            {feedback.customerNote && (
                              <p className="rework-context-customer-note">
                                {feedback.customerNote}
                              </p>
                            )}
                          </div>
                          {feedback.evidence.length > 0 && (
                            <div className="rework-context-evidence-list">
                              {feedback.evidence.map((evidence, evIndex) => (
                                <EvidencePreview
                                  key={evidence.roundEvidenceId}
                                  evidence={evidence}
                                  index={evIndex}
                                  t={t}
                                />
                              ))}
                            </div>
                          )}
                        </article>
                      ))}
                    </section>
                  )}
                  <ChecklistGuidance
                    guidance={checklist.guidance}
                    summaryLabel={t.originalGuidance}
                  />
                </div>
              ),
            }))}
          />
      </Card>
    </section>
  )
}
