import {
  BulbOutlined,
  CalendarOutlined,
  ClockCircleOutlined,
  CloseOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import { useEffect, useMemo, useState } from 'react'
import type { AiDailyAvailabilityEstimate, AiResourceEstimateResponse } from '../../types/missions'

type FilterMode = 'ALL' | 'FULFILLED' | 'SHORT'
type Tone = 'is-low' | 'is-medium' | 'is-high'

export interface MissionAiEstimatePanelMessages {
  recommendationTitle: string
  recommendationClose: string
  recommendationAiTotal: (total: number) => string
  recommendationStaffTotal: (total: number, pilots: number, support: number) => string
  recommendationDaysReady: (ready: number, total: number) => string
  recommendationDailySectionTitle: string
  recommendationFilterAll: (count: number) => string
  recommendationFilterFull: (count: number) => string
  recommendationFilterShort: (count: number) => string
  recommendationFilterEmpty: string
  recommendationDeviceShortage: (count: number) => string
  recommendationDeviceMet: string
  recommendationTileDeviceShort: (pct: number) => string
  recommendationTileStaffShort: (pct: number) => string
  recommendationDeviceSectionTitle: string
  recommendationStaffSectionTitle: string
  recommendationMatchedSummary: (matched: number, required: number, pct: number) => string
  recommendationStaffMatchedSummary: (matched: number, required: number, pct: number) => string
  recommendationStaffAvailableDetail: (available: number, pilots: number, support: number) => string
  recommendationFulfilledBadge: string
  recommendationPartialBadge: (pct: number) => string
  recommendationByTypeHeading: string
  recommendationCombinationsHeading: (count: number) => string
  recommendationNoCombinations: string
  recommendationCombinationCount: (count: number) => string
  recommendationEmpty: string
}

interface MissionAiEstimatePanelProps {
  data: AiResourceEstimateResponse
  locale: 'vi-VN' | 'en-US'
  t: MissionAiEstimatePanelMessages
  onClose: () => void
}

function parseLocalDate(isoDate: string): Date {
  return new Date(`${isoDate}T12:00:00`)
}

function formatShortDate(isoDate: string, locale: 'vi-VN' | 'en-US'): string {
  const date = parseLocalDate(isoDate)
  return new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit' }).format(date)
}

function formatShortWeekday(isoDate: string, locale: 'vi-VN' | 'en-US'): string {
  const date = parseLocalDate(isoDate)
  return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date)
}

function formatFullDate(isoDate: string, locale: 'vi-VN' | 'en-US'): string {
  const date = parseLocalDate(isoDate)
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

function formatRangeDate(isoDate: string, locale: 'vi-VN' | 'en-US'): string {
  const date = parseLocalDate(isoDate)
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

function ratioToTone(ratio: number, satisfied: boolean): Tone {
  if (satisfied) return 'is-low'
  if (ratio >= 0.5) return 'is-medium'
  return 'is-high'
}

function isDayOverallReady(day: AiDailyAvailabilityEstimate): boolean {
  if (typeof day.overallFullySatisfied === 'boolean') {
    return day.overallFullySatisfied
  }
  return day.fullySatisfied && (day.staff ? day.staff.fullySatisfied : true)
}

function bottleneckRatio(day: AiDailyAvailabilityEstimate): number {
  return day.staff
    ? Math.min(day.fulfillmentRatio, day.staff.fulfillmentRatio)
    : day.fulfillmentRatio
}

function pickBestDate(days: AiDailyAvailabilityEstimate[]): string | null {
  if (days.length === 0) return null
  let best = days[0]
  for (let i = 1; i < days.length; i++) {
    const candidate = days[i]
    const bestReady = isDayOverallReady(best) ? 1 : 0
    const candReady = isDayOverallReady(candidate) ? 1 : 0
    if (candReady !== bestReady) {
      if (candReady > bestReady) best = candidate
      continue
    }
    const bestMin = bottleneckRatio(best)
    const candMin = bottleneckRatio(candidate)
    if (candMin > bestMin) {
      best = candidate
      continue
    }
    if (candMin === bestMin) {
      const bestSum = best.fulfillmentRatio + (best.staff?.fulfillmentRatio ?? 1)
      const candSum = candidate.fulfillmentRatio + (candidate.staff?.fulfillmentRatio ?? 1)
      if (candSum > bestSum) {
        best = candidate
      }
    }
  }
  return best.date
}

export function MissionAiEstimatePanel({
  data,
  locale,
  t,
  onClose,
}: MissionAiEstimatePanelProps) {
  const [filter, setFilter] = useState<FilterMode>('ALL')
  const [selectedDate, setSelectedDate] = useState<string | null>(() =>
    pickBestDate(data.dailyAvailability),
  )

  useEffect(() => {
    setFilter('ALL')
    setSelectedDate(pickBestDate(data.dailyAvailability))
  }, [data])

  const totalAiDevices = useMemo(
    () => data.devicesByType.reduce((sum, item) => sum + item.quantity, 0),
    [data.devicesByType],
  )
  const fullDaysCount = useMemo(
    () => data.dailyAvailability.filter(isDayOverallReady).length,
    [data.dailyAvailability],
  )
  const shortDaysCount = data.dailyAvailability.length - fullDaysCount

  const visibleDays = useMemo(() => {
    if (filter === 'FULFILLED') {
      return data.dailyAvailability.filter(isDayOverallReady)
    }
    if (filter === 'SHORT') {
      return data.dailyAvailability.filter((day) => !isDayOverallReady(day))
    }
    return data.dailyAvailability
  }, [data.dailyAvailability, filter])

  const activeDay = useMemo(() => {
    if (visibleDays.length === 0) return null
    return visibleDays.find((day) => day.date === selectedDate) ?? visibleDays[0]
  }, [visibleDays, selectedDate])

  const startShort = data.startTime.slice(0, 5)
  const endShort = data.endTime.slice(0, 5)
  const readinessTone: Tone =
    data.dailyAvailability.length === 0
      ? 'is-high'
      : fullDaysCount === data.dailyAvailability.length
        ? 'is-low'
        : fullDaysCount > 0
          ? 'is-medium'
          : 'is-high'

  return (
    <section className="odm-mcard-ai-estimate-result odm-mcard-recommendations odm-ai-panel">
      {/* Header */}
      <div className="odm-ai-panel-header">
        <div className="odm-ai-panel-title-block">
          <span className="odm-ai-panel-icon" aria-hidden="true">
            <BulbOutlined />
          </span>
          <div className="odm-ai-panel-title-copy">
            <strong className="odm-ai-panel-title">{t.recommendationTitle}</strong>
            <div className="odm-ai-panel-meta">
              <span>
                <CalendarOutlined aria-hidden="true" />{' '}
                {formatRangeDate(data.dateFrom, locale)} – {formatRangeDate(data.dateTo, locale)}
              </span>
              <span>
                <ClockCircleOutlined aria-hidden="true" /> {startShort}–{endShort}
              </span>
            </div>
          </div>
        </div>
        <div className="odm-ai-panel-header-actions">
          {data.dailyAvailability.length > 0 && (
            <span className={`odm-ai-summary-pill ${readinessTone}`}>
              {t.recommendationDaysReady(fullDaysCount, data.dailyAvailability.length)}
            </span>
          )}
          <button
            type="button"
            className="odm-mcard-recommendations-close"
            aria-label={t.recommendationClose}
            title={t.recommendationClose}
            onClick={onClose}
          >
            <CloseOutlined aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* AI Demand Summary */}
      <div className="odm-ai-demand-card">
        <div className="odm-ai-demand-top">
          <strong>{t.recommendationAiTotal(totalAiDevices)}</strong>
          <ul className="odm-mcard-recommendation-chips">
            {data.devicesByType.map((item) => (
              <li key={item.deviceTypeCode}>
                <span>{item.deviceTypeCode}</span>
                <b>× {item.quantity}</b>
              </li>
            ))}
          </ul>
        </div>
        {data.staffRequirement && (
          <div className="odm-ai-staff-demand">
            <TeamOutlined aria-hidden="true" />
            <span>
              {t.recommendationStaffTotal(
                data.staffRequirement.requiredTotalStaff,
                data.staffRequirement.requiredPilotStaff,
                data.staffRequirement.requiredSupportStaff,
              )}
            </span>
          </div>
        )}
        {data.reason && <p className="odm-mcard-recommendation-reason">{data.reason}</p>}
      </div>

      {/* Daily Availability Master-Detail */}
      {data.dailyAvailability.length === 0 ? (
        <p className="odm-ai-empty">{t.recommendationEmpty}</p>
      ) : (
        <div className="odm-ai-days-section">
          <div className="odm-ai-days-toolbar">
            <span className="odm-ai-days-heading">{t.recommendationDailySectionTitle}</span>
            {data.dailyAvailability.length > 1 && (
              <div className="odm-ai-filter-group" role="group" aria-label={t.recommendationDailySectionTitle}>
                <button
                  type="button"
                  className={filter === 'ALL' ? 'is-active' : ''}
                  aria-pressed={filter === 'ALL'}
                  onClick={() => setFilter('ALL')}
                >
                  {t.recommendationFilterAll(data.dailyAvailability.length)}
                </button>
                <button
                  type="button"
                  className={filter === 'FULFILLED' ? 'is-active' : ''}
                  aria-pressed={filter === 'FULFILLED'}
                  onClick={() => setFilter('FULFILLED')}
                >
                  {t.recommendationFilterFull(fullDaysCount)}
                </button>
                <button
                  type="button"
                  className={filter === 'SHORT' ? 'is-active' : ''}
                  aria-pressed={filter === 'SHORT'}
                  onClick={() => setFilter('SHORT')}
                >
                  {t.recommendationFilterShort(shortDaysCount)}
                </button>
              </div>
            )}
          </div>

          {visibleDays.length === 0 ? (
            <p className="odm-ai-empty">{t.recommendationFilterEmpty}</p>
          ) : (
            <>
              <div className="odm-ai-day-strip" role="listbox" aria-label={t.recommendationDailySectionTitle}>
                {visibleDays.map((day) => {
                  const devicePct = Math.round(day.fulfillmentRatio * 100)
                  const staffPct = day.staff ? Math.round(day.staff.fulfillmentRatio * 100) : null
                  const deviceTone = ratioToTone(day.fulfillmentRatio, day.fullySatisfied)
                  const staffTone = day.staff
                    ? ratioToTone(day.staff.fulfillmentRatio, day.staff.fullySatisfied)
                    : deviceTone
                  const overallReady = isDayOverallReady(day)
                  const minRatio = bottleneckRatio(day)
                  const minPct = Math.round(minRatio * 100)
                  const tileTone = ratioToTone(minRatio, overallReady)
                  const isSelected = activeDay?.date === day.date

                  return (
                    <button
                      key={day.date}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`odm-ai-day-tile ${tileTone}${isSelected ? ' is-selected' : ''}`}
                      onClick={() => setSelectedDate(day.date)}
                    >
                      <span className="odm-ai-day-tile-weekday">
                        {formatShortWeekday(day.date, locale)}
                      </span>
                      <strong className="odm-ai-day-tile-date">
                        {formatShortDate(day.date, locale)}
                      </strong>
                      {staffPct === null ? (
                        <span className={`odm-ai-day-tile-pct ${deviceTone}`}>{devicePct}%</span>
                      ) : (
                        <span className="odm-ai-day-tile-metrics">
                          <span className={`odm-ai-day-tile-pct ${deviceTone}`}>
                            {t.recommendationTileDeviceShort(devicePct)}
                          </span>
                          <span className={`odm-ai-day-tile-pct ${staffTone}`}>
                            {t.recommendationTileStaffShort(staffPct)}
                          </span>
                        </span>
                      )}
                      <span className="odm-ai-day-tile-bar" aria-hidden="true">
                        <i className={tileTone} style={{ width: `${Math.min(100, Math.max(0, minPct))}%` }} />
                      </span>
                    </button>
                  )
                })}
              </div>

              {activeDay && (() => {
                const devicePct = Math.round(activeDay.fulfillmentRatio * 100)
                const deviceTone = ratioToTone(activeDay.fulfillmentRatio, activeDay.fullySatisfied)
                const staff = activeDay.staff
                const staffPct = staff ? Math.round(staff.fulfillmentRatio * 100) : null
                const staffTone = staff
                  ? ratioToTone(staff.fulfillmentRatio, staff.fullySatisfied)
                  : deviceTone
                const overallReady = isDayOverallReady(activeDay)
                const overallRatio = bottleneckRatio(activeDay)
                const overallPct = Math.round(overallRatio * 100)
                const overallTone = ratioToTone(overallRatio, overallReady)

                return (
                  <article className="odm-ai-day-detail">
                    <div className="odm-ai-day-detail-head">
                      <strong className="odm-ai-day-detail-date">
                        {formatFullDate(activeDay.date, locale)}
                      </strong>
                      <span className={`odm-ai-status-pill ${overallTone}`}>
                        {overallReady
                          ? t.recommendationFulfilledBadge
                          : t.recommendationPartialBadge(overallPct)}
                      </span>
                    </div>

                    {/* Dual Fulfillment KPIs: Devices + Staff */}
                    <div className={staff ? 'odm-ai-kpi-grid' : 'odm-ai-kpi-grid is-single'}>
                      <div className="odm-ai-kpi-card">
                        <div className="odm-ai-kpi-head">
                          <span className="odm-ai-detail-col-title">
                            {t.recommendationDeviceSectionTitle}
                          </span>
                          <span className={`odm-ai-kpi-badge ${deviceTone}`}>
                            {activeDay.fullySatisfied
                              ? t.recommendationDeviceMet
                              : t.recommendationDeviceShortage(
                                  Math.max(0, activeDay.requiredTotalDevices - activeDay.matchedTotalDevices),
                                )}
                          </span>
                        </div>
                        <p className="odm-ai-kpi-summary">
                          {t.recommendationMatchedSummary(
                            activeDay.matchedTotalDevices,
                            activeDay.requiredTotalDevices,
                            devicePct,
                          )}
                        </p>
                        <div
                          className="odm-mcard-recommendation-bar"
                          role="progressbar"
                          aria-label={t.recommendationDeviceSectionTitle}
                          aria-valuenow={devicePct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <span
                            className={deviceTone}
                            style={{ width: `${Math.min(100, Math.max(0, devicePct))}%` }}
                          />
                        </div>
                      </div>

                      {staff && staffPct !== null && (
                        <div className="odm-ai-kpi-card">
                          <div className="odm-ai-kpi-head">
                            <span className="odm-ai-detail-col-title">
                              {t.recommendationStaffSectionTitle}
                            </span>
                            <span className={`odm-ai-kpi-badge ${staffTone}`}>
                              {staff.fullySatisfied
                                ? t.recommendationDeviceMet
                                : t.recommendationDeviceShortage(staff.shortageStaffCount)}
                            </span>
                          </div>
                          <p className="odm-ai-kpi-summary">
                            {t.recommendationStaffMatchedSummary(
                              staff.matchedStaffCount,
                              staff.requiredTotalStaff,
                              staffPct,
                            )}
                          </p>
                          <div
                            className="odm-mcard-recommendation-bar"
                            role="progressbar"
                            aria-label={t.recommendationStaffSectionTitle}
                            aria-valuenow={staffPct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                          >
                            <span
                              className={staffTone}
                              style={{ width: `${Math.min(100, Math.max(0, staffPct))}%` }}
                            />
                          </div>
                          <small className="odm-ai-kpi-sub">
                            {t.recommendationStaffAvailableDetail(
                              staff.availableStaffCount,
                              staff.requiredPilotStaff,
                              staff.requiredSupportStaff,
                            )}
                          </small>
                        </div>
                      )}
                    </div>

                    <div className="odm-ai-day-detail-grid">
                      <div className="odm-ai-detail-col">
                        <span className="odm-ai-detail-col-title">
                          {t.recommendationByTypeHeading}
                        </span>
                        <ul className="odm-mcard-recommendation-type-list">
                          {activeDay.byDeviceType.map((match) => (
                            <li key={match.deviceTypeCode}>
                              <span className="odm-ai-type-code">{match.deviceTypeCode}</span>
                              <span className="odm-ai-type-metric">
                                <b>
                                  {match.matchedQuantity}/{match.requiredQuantity}
                                </b>
                                <small className={match.shortageQuantity > 0 ? 'is-short' : 'is-met'}>
                                  {match.shortageQuantity > 0
                                    ? t.recommendationDeviceShortage(match.shortageQuantity)
                                    : t.recommendationDeviceMet}
                                </small>
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="odm-ai-detail-col">
                        <span className="odm-ai-detail-col-title">
                          {t.recommendationCombinationsHeading(activeDay.availableCombinations.length)}
                        </span>
                        {activeDay.availableCombinations.length === 0 ? (
                          <div className="odm-ai-empty-combos">
                            {t.recommendationNoCombinations}
                          </div>
                        ) : (
                          <ul className="odm-ai-combo-list">
                            {activeDay.availableCombinations.map((combo) => {
                              const label = combo.deviceTypeCodes.join(' + ')
                              return (
                                <li key={label}>
                                  <span className="odm-ai-combo-codes">{label}</span>
                                  <span className="odm-ai-combo-count">
                                    {t.recommendationCombinationCount(combo.availableCount)}
                                  </span>
                                </li>
                              )
                            })}
                          </ul>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })()}
            </>
          )}
        </div>
      )}
    </section>
  )
}
