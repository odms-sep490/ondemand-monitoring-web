import { useEffect, useMemo, useState } from 'react'
import { EnvironmentOutlined } from '@ant-design/icons'
import { Collapse, Empty, Space, Tag, Typography } from 'antd'
import { ChecklistGuidance } from '../../shared/components/ChecklistGuidance'
import { ImagePreview } from '../../shared/components/media/ImagePreview'
import { VideoThumbnail } from '../../shared/components/media/VideoThumbnail'
import { useI18n } from '../../shared/i18n'
import type { ResultReviewHistory } from './api'
import { customerDeliveryPanelMessages } from './customerDeliveryPanel.messages'
import { formatDeliveryMediaLabel } from './formatDeliveryMediaLabel'
import { groupDeliveryObjects } from './groupDeliveryObjects'

export function DeliveryRoundHistory({
  rounds,
}: {
  rounds: ResultReviewHistory['rounds']
}) {
  const { t, locale } = useI18n(customerDeliveryPanelMessages)
  const orderedRounds = useMemo(
    () => [...rounds].sort((a, b) => b.roundNumber - a.roundNumber),
    [rounds],
  )
  const [selectedRoundId, setSelectedRoundId] = useState<string>(
    orderedRounds[0]?.reviewRoundId ?? '',
  )

  useEffect(() => {
    if (!orderedRounds.some((r) => r.reviewRoundId === selectedRoundId)) {
      setSelectedRoundId(orderedRounds[0]?.reviewRoundId ?? '')
    }
  }, [orderedRounds, selectedRoundId])

  if (!orderedRounds.length) {
    return (
      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t.historyEmpty} />
    )
  }

  const activeRound =
    orderedRounds.find((r) => r.reviewRoundId === selectedRoundId) ??
    orderedRounds[0]
  const localizedStatus =
    t.historyStatuses[activeRound.status] ?? activeRound.status
  const statusColor =
    activeRound.status === 'REVISION_REQUESTED'
      ? 'orange'
      : activeRound.status === 'ACCEPTED'
        ? 'green'
        : ['PUBLISHED', 'CUSTOMER_REVIEW'].includes(activeRound.status)
          ? 'blue'
          : 'default'

  const objectGroups = groupDeliveryObjects(
    activeRound.items,
    t.objectOtherGroup,
  )
  const hasObjectGroups = objectGroups.some((group) => group.objectName !== null)

  const renderHistoryItems = (
    items: ResultReviewHistory['rounds'][number]['items'],
  ) => (
    <Collapse
      accordion
      className="delivery-review-collapse"
      expandIconPosition="end"
      items={items.map((item, index) => ({
        key: `${activeRound.reviewRoundId}:${item.roundItemId}`,
        label: (
          <div className="delivery-review-item-heading">
            <Space>
              <span className="delivery-review-item-number">
                {String(index + 1).padStart(2, '0')}
              </span>
              <Typography.Text strong>{item.title}</Typography.Text>
            </Space>
            <Tag>{t.evidenceCount(item.evidence.length)}</Tag>
          </div>
        ),
        children: (
          <div className="delivery-review-item">
            <div className="delivery-review-item__guidance">
              <ChecklistGuidance guidance={item} collapsible={false} />
            </div>
            <div className="delivery-review-evidence">
              {item.evidence.map((evidence, evIndex) => {
                const isVideo = evidence.type.toUpperCase().includes('VIDEO')
                const label = formatDeliveryMediaLabel(
                  evidence.fileName,
                  evIndex + 1,
                  isVideo,
                  t,
                )
                return (
                  <article
                    className="delivery-review-evidence-card"
                    key={evidence.roundEvidenceId}
                  >
                    {!evidence.previewUrl ? (
                      <span className="delivery-review-media-unavailable">
                        {t.mediaUnavailable}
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
                    <Typography.Text
                      className="delivery-review-file-name"
                      ellipsis={{ tooltip: label }}
                    >
                      {label}
                    </Typography.Text>
                  </article>
                )
              })}
            </div>
          </div>
        ),
      }))}
    />
  )

  return (
    <section
      className="delivery-result-history"
      aria-label={t.resultHistory}
    >
      {orderedRounds.length > 1 ? (
        <div
          className="delivery-history-round-pills"
          role="tablist"
          aria-label={t.resultHistory}
        >
          {orderedRounds.map((round) => {
            const active = round.reviewRoundId === activeRound.reviewRoundId
            return (
              <button
                key={round.reviewRoundId}
                type="button"
                role="tab"
                aria-selected={active}
                className={`delivery-history-round-pill${active ? ' is-active' : ''}`}
                onClick={() => setSelectedRoundId(round.reviewRoundId)}
              >
                {t.reviewRound(round.roundNumber)}
              </button>
            )
          })}
        </div>
      ) : null}

      <div className="delivery-history-round-card">
        <header className="delivery-history-round-head">
          <Space size={[8, 6]} wrap>
            <Typography.Text strong>
              {t.reviewRound(activeRound.roundNumber)}
            </Typography.Text>
            <Tag color={statusColor}>{t.historyStatus(localizedStatus)}</Tag>
          </Space>
          <Typography.Text type="secondary" className="delivery-history-round-date">
            {t.publishedAt(
              new Date(activeRound.publishedAt).toLocaleString(locale),
            )}
          </Typography.Text>
        </header>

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
                      <span
                        className="delivery-object-group__icon"
                        aria-hidden="true"
                      >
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
                  {renderHistoryItems(group.items)}
                </section>
              )
            })}
          </div>
        ) : (
          renderHistoryItems(activeRound.items)
        )}
      </div>
    </section>
  )
}
