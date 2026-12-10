import {
  BulbOutlined,
  CalendarOutlined,
  ClockCircleOutlined,
  CloseOutlined,
  RightOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Modal } from '../../../../shared/components/ui/Modal'
import { OrderIcon } from './OrderIcon'
import type {
  AiDailyAvailabilityEstimate,
  AiResourceEstimateResponse,
} from '../../types/missions'

type FilterMode = 'ALL' | 'FULFILLED' | 'SHORT'
type Tone = 'is-low' | 'is-medium'
type DeviceRole = 'MAIN' | 'SUPPORT'

/** What the panel needs to assign suggested resources; omitted when the mission cannot be edited. */
export interface MissionAiAssignContext {
  /** Mission flight date as YYYY-MM-DD in local time, or null when no schedule is set. */
  scheduledDate: string | null
  assignedDeviceIds: ReadonlySet<string>
  assignedStaffIds: ReadonlySet<string>
  /** Mission roles still open; one click gives a person all of them. */
  openRoleCount: number
  /** True while the card is saving; buttons wait for it. */
  busy: boolean
  /** Starts the assignment and its flight from the clicked row; the panel closes the list. */
  /** The mission already has a MAIN device; only one is allowed. */
  hasMainDevice: boolean
  onAssignDevice: (deviceId: string, role: DeviceRole, source: HTMLElement | null) => void
  onAssignStaff: (staffId: string, name: string, source: HTMLElement | null) => void
}

export interface MissionAiEstimatePanelMessages {
  recommendationTitle: string
  recommendationClose: string
  recommendationWhy: string
  recommendationDaysReady: (ready: number, total: number) => string
  recommendationDailySectionTitle: string
  recommendationFilterAll: (count: number) => string
  recommendationFilterFull: (count: number) => string
  recommendationFilterShort: (count: number) => string
  recommendationReady: string
  recommendationTypeName: (code: string) => string
  recommendationDevicesPicked: (count: number) => string
  recommendationMoreDevices: (count: number) => string
  recommendationNoStaff: string
  recommendationAssign: string
  recommendationAlreadyAssigned: string
  recommendationRolesFull: string
  deviceRoleAria: string
  deviceRoleShortMain: string
  deviceRoleShortSupport: string
  recommendationNoSchedule: string
  recommendationOtherDay: (date: string) => string
  recommendationStaffFree: (free: number) => string
  recommendationMissingTypes: string
  recommendationNoCombinations: string
  recommendationEmpty: string
}

interface MissionAiEstimatePanelProps {
  data: AiResourceEstimateResponse
  locale: 'vi-VN' | 'en-US'
  t: MissionAiEstimatePanelMessages
  assign?: MissionAiAssignContext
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

function statusTone(satisfied: boolean): Tone {
  return satisfied ? 'is-low' : 'is-medium'
}

/** Picks one free device per required unit, preferring devices that can do nothing else. */
function pickDevices(day: AiDailyAvailabilityEstimate) {
  const free = day.availableCombinations
    .flatMap((combo) =>
      (combo.devices ?? []).map((device) => ({ ...device, types: combo.deviceTypeCodes })),
    )
    .sort((a, b) => a.types.length - b.types.length)
  const picked = new Set<(typeof free)[number]>()
  const candidates = (code: string) => free.filter((device) => device.types.includes(code))

  ;[...day.byDeviceType]
    .sort((a, b) => candidates(a.deviceTypeCode).length - candidates(b.deviceTypeCode).length)
    .forEach((need) => {
      candidates(need.deviceTypeCode)
        .filter((device) => !picked.has(device))
        .slice(0, need.requiredQuantity)
        .forEach((device) => picked.add(device))
    })

  return [...picked]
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
  assign,
  onClose,
}: MissionAiEstimatePanelProps) {
  const [filter, setFilter] = useState<FilterMode>('ALL')
  const [selectedDate, setSelectedDate] = useState<string | null>(() =>
    pickBestDate(data.dailyAvailability),
  )

  const [openList, setOpenList] = useState<'devices' | 'staff' | null>(null)
  const [deviceRoles, setDeviceRoles] = useState<Record<string, DeviceRole>>({})

  useEffect(() => {
    setFilter('ALL')
    setSelectedDate(pickBestDate(data.dailyAvailability))
    setOpenList(null)
  }, [data])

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
  const readinessTone = statusTone(
    data.dailyAvailability.length > 0 && fullDaysCount === data.dailyAvailability.length,
  )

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

      {data.reason && (
        <details className="odm-ai-why">
          <summary>{t.recommendationWhy}</summary>
          <p>{data.reason}</p>
        </details>
      )}

      {/* Daily Availability Master-Detail */}
      {data.dailyAvailability.length === 0 ? (
        <p className="odm-ai-empty">{t.recommendationEmpty}</p>
      ) : (
        <>
          {/* Filtering only helps when ready and short days are mixed */}
          {fullDaysCount > 0 && shortDaysCount > 0 && (
            <div className="odm-ai-filter-group" role="group" aria-label={t.recommendationDailySectionTitle}>
              {(
                [
                  ['ALL', t.recommendationFilterAll(data.dailyAvailability.length)],
                  ['FULFILLED', t.recommendationFilterFull(fullDaysCount)],
                  ['SHORT', t.recommendationFilterShort(shortDaysCount)],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  className={filter === mode ? 'is-active' : ''}
                  aria-pressed={filter === mode}
                  onClick={() => setFilter(mode)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <div className="odm-ai-day-strip" role="listbox" aria-label={t.recommendationDailySectionTitle}>
            {visibleDays.map((day) => {
              const overallReady = isDayOverallReady(day)
              const isSelected = activeDay?.date === day.date

              return (
                <button
                  key={day.date}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`odm-ai-day-tile${isSelected ? ' is-selected' : ''}`}
                  onClick={() => setSelectedDate(day.date)}
                >
                  <span className="odm-ai-day-tile-date">
                    {formatShortWeekday(day.date, locale)} {formatShortDate(day.date, locale)}
                  </span>
                  {overallReady && (
                    <span className="odm-ai-day-tile-status is-low">{t.recommendationReady}</span>
                  )}
                </button>
              )
            })}
          </div>

          {activeDay && (() => {
            const devices = pickDevices(activeDay)
            const freeDeviceCount = activeDay.availableCombinations.reduce(
              (sum, combo) => sum + combo.availableCount,
              0,
            )
            const extraDevices = Math.max(0, freeDeviceCount - devices.length)
            const missingTypes = activeDay.byDeviceType.filter((match) => match.shortageQuantity > 0)
            const staff = activeDay.staff
            const freeStaff = staff?.availableStaff ?? []
            const dayLabel = formatFullDate(activeDay.date, locale)
            const blockedReason = !assign
              ? null
              : !assign.scheduledDate
                ? t.recommendationNoSchedule
                : assign.scheduledDate !== activeDay.date
                  ? t.recommendationOtherDay(formatRangeDate(assign.scheduledDate, locale))
                  : null

            function assignButton(
              done: boolean,
              unavailable: string | null,
              start: (source: HTMLElement | null) => void,
            ) {
              if (!assign) return null
              if (done) return <span className="odm-ai-assigned">{t.recommendationAlreadyAssigned}</span>
              return (
                <button
                  type="button"
                  className="odm-btn odm-btn-sm odm-btn-p"
                  disabled={assign.busy || Boolean(blockedReason) || Boolean(unavailable)}
                  title={blockedReason ?? unavailable ?? undefined}
                  onClick={(event) => {
                    // Measure the row before the list closes so the flight starts from it.
                    start(event.currentTarget.closest('li'))
                    setOpenList(null)
                  }}
                >
                  {t.recommendationAssign}
                </button>
              )
            }

            const modalNotes = (
              <>
                {blockedReason && <p className="odm-ai-modal-hint">{blockedReason}</p>}
              </>
            )
            const deviceNote =
              freeDeviceCount === 0
                ? t.recommendationNoCombinations
                : missingTypes.length > 0
                  ? `${t.recommendationMissingTypes}: ${missingTypes
                      .map((match) => `${t.recommendationTypeName(match.deviceTypeCode)} × ${match.shortageQuantity}`)
                      .join(', ')}`
                  : extraDevices > 0
                    ? t.recommendationMoreDevices(extraDevices)
                    : t.recommendationReady

            return (
              <>
                <div className="odm-ai-boxes" aria-label={dayLabel}>
                  <button type="button" className="odm-ai-box" onClick={() => setOpenList('devices')}>
                    <span className="odm-ai-box-icon" aria-hidden="true">
                      <OrderIcon name="drone" size={18} />
                    </span>
                    <span className="odm-ai-box-copy">
                      <strong>{t.recommendationDevicesPicked(devices.length)}</strong>
                      <small>{deviceNote}</small>
                    </span>
                    <span className="odm-ai-box-cta">
                      <RightOutlined aria-hidden="true" />
                    </span>
                  </button>
                  {staff && (
                    <button type="button" className="odm-ai-box" onClick={() => setOpenList('staff')}>
                      <span className="odm-ai-box-icon" aria-hidden="true">
                        <TeamOutlined />
                      </span>
                      <span className="odm-ai-box-copy">
                        <strong>{t.recommendationStaffFree(staff.availableStaffCount)}</strong>
                        <small>{freeStaff.slice(0, 3).map((person) => person.name).join(', ')}</small>
                      </span>
                      <span className="odm-ai-box-cta">
                        <RightOutlined aria-hidden="true" />
                      </span>
                    </button>
                  )}
                </div>

                {openList === 'devices' && (
                  // Rendered on <body>: the card's hover transform would otherwise scale a fixed dialog.
                  createPortal(
                    <Modal
                      title={t.recommendationDevicesPicked(devices.length)}
                      subtitle={dayLabel}
                      icon="cpu"
                      width={560}
                      onClose={() => setOpenList(null)}
                    >
                      {modalNotes}
                      <ul className="odm-ai-modal-list">
                        {devices.map((device) => (
                          <li key={device.id}>
                            <span className="odm-ai-modal-name">
                              {device.name}
                              <small>{device.types.map(t.recommendationTypeName).join(', ')}</small>
                            </span>
                            {(() => {
                              const done = Boolean(assign?.assignedDeviceIds.has(device.id))
                              const role: DeviceRole = assign?.hasMainDevice
                                ? 'SUPPORT'
                                : (deviceRoles[device.id] ?? 'MAIN')
                              return (
                                <span className="odm-ai-modal-actions">
                                  {assign && !done && (
                                    <select
                                      className="odm-ai-role-select"
                                      aria-label={`${t.deviceRoleAria}: ${device.name}`}
                                      value={role}
                                      onChange={(event) =>
                                        setDeviceRoles((current) => ({
                                          ...current,
                                          [device.id]: event.target.value as DeviceRole,
                                        }))
                                      }
                                    >
                                      {/* Only one MAIN device per mission */}
                                      <option value="MAIN" disabled={assign.hasMainDevice}>
                                        {t.deviceRoleShortMain}
                                      </option>
                                      <option value="SUPPORT">{t.deviceRoleShortSupport}</option>
                                    </select>
                                  )}
                                  {assignButton(done, null, (source) =>
                                    assign!.onAssignDevice(device.id, role, source),
                                  )}
                                </span>
                              )
                            })()}
                          </li>
                        ))}
                      </ul>
                      {devices.length === 0 && <p className="odm-ai-empty">{t.recommendationNoCombinations}</p>}
                      {extraDevices > 0 && <p className="odm-ai-empty">{t.recommendationMoreDevices(extraDevices)}</p>}
                    </Modal>,
                    document.body,
                  )
                )}

                {openList === 'staff' && staff && (
                  // Rendered on <body>: the card's hover transform would otherwise scale a fixed dialog.
                  createPortal(
                    <Modal
                      title={t.recommendationStaffFree(staff.availableStaffCount)}
                      subtitle={dayLabel}
                      icon="users"
                      width={560}
                      onClose={() => setOpenList(null)}
                    >
                      {modalNotes}
                      <ul className="odm-ai-modal-list">
                        {freeStaff.map((person) => (
                          <li key={person.id}>
                            <span className="odm-ai-modal-name">{person.name}</span>
                            {assignButton(
                              Boolean(assign?.assignedStaffIds.has(person.id)),
                              assign && assign.openRoleCount === 0 ? t.recommendationRolesFull : null,
                              (source) => assign!.onAssignStaff(person.id, person.name, source),
                            )}
                          </li>
                        ))}
                      </ul>
                      {freeStaff.length === 0 && <p className="odm-ai-empty">{t.recommendationNoStaff}</p>}
                    </Modal>,
                    document.body,
                  )
                )}
              </>
            )
          })()}
        </>
      )}
    </section>
  )
}
