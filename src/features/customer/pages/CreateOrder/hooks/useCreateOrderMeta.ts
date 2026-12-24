import { useEffect, type Dispatch, type SetStateAction } from 'react'

import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { customerApi, type ServiceDeliverableOption } from '../../../api/customerApi'
import { todayPlus } from '../../../lib/createOrder/format'
import type { FormState } from '../../../lib/createOrder/types'

/**
 * One entry per deliverable type across all services, the most widely shared first, so the types picked for an
 * order without a chosen service are the ones any default service offers.
 */
export function sharedDeliverables(links: ServiceDeliverableOption[]) {
  const uses = new Map<string, number>()
  for (const link of links) uses.set(link.deliverableTypeId, (uses.get(link.deliverableTypeId) ?? 0) + 1)
  return links
    .filter((link, index) => links.findIndex((other) => other.deliverableTypeId === link.deliverableTypeId) === index)
    .sort((a, b) => uses.get(b.deliverableTypeId)! - uses.get(a.deliverableTypeId)!)
}

/**
 * Loads reference data from the BE: services + preferred times (once), the
 * deliverables of the chosen service. The live estimate is owned by the
 * checklist quote endpoint because it receives the complete pricing form state. Keeps the form
 * pointing at valid defaults when the lists arrive.
 */
export function useCreateOrderMeta(
  serviceId: string,
  setForm: Dispatch<SetStateAction<FormState>>,
  /** Item-based orders pick no service: services are not loaded and deliverable types come from all services. */
  { itemBased = false }: { itemBased?: boolean } = {},
) {
  const base = useApiQuery(
    (signal) =>
      Promise.all([
        itemBased ? Promise.resolve([]) : customerApi.listServices(signal),
        customerApi.listPreferredTimes(signal),
      ]).then(([services, times]) => ({ services, times })),
    [],
  )
  const services = base.data?.services ?? []
  const preferredTimes = base.data?.times ?? []

  const scheduleSettings = useApiQuery(
    (signal) => customerApi.getFlightScheduleSettings(signal),
    [],
  )

  useEffect(() => {
    const days = scheduleSettings.data?.minimumNoticeDays
    if (days == null || !Number.isInteger(days) || days < 1 || days > 365) return
    setForm((current) => {
      const oldDefault = todayPlus(current.minimumNoticeDays || 7)
      const nextDefault = todayPlus(days)
      return {
        ...current,
        minimumNoticeDays: days,
        preferredDateFrom: current.preferredDateFrom === oldDefault ? nextDefault : current.preferredDateFrom,
        preferredDateTo: current.preferredDateTo === oldDefault ? nextDefault : current.preferredDateTo,
      }
    })
  }, [scheduleSettings.data, setForm])

  const deliverablesQuery = useApiQuery(
    (signal) =>
      itemBased
        ? customerApi.listServiceDeliverables(undefined, signal).then(sharedDeliverables)
        : serviceId
          ? customerApi.listServiceDeliverables(serviceId, signal)
          : Promise.resolve([]),
    [serviceId, itemBased],
  )
  const hasDeliverableSource = itemBased || Boolean(serviceId)
  const deliverables = hasDeliverableSource ? (deliverablesQuery.data ?? []) : []

  useEffect(() => {
    if (!base.data) return
    setForm((current) => ({
      ...current,
      // Keep a saved service id that is still active; otherwise clear it and let the customer pick.
      serviceId: !itemBased && base.data!.services.some((service) => service.id === current.serviceId)
        ? current.serviceId
        : '',
      // The customer picks the time window themselves (step 4 asks for it). Only a saved id that no longer exists is cleared.
      preferredTimeId: current.preferredTimeId.startsWith('CUSTOM:') || base.data!.times.some((time) => time.id === current.preferredTimeId)
        ? current.preferredTimeId
        : '',
    }))
  }, [base.data, itemBased, setForm])

  useEffect(() => {
    if (!hasDeliverableSource || !deliverablesQuery.data) return
    const items = deliverablesQuery.data
    setForm((current) => {
      const valid = items.some(
        (item) => item.deliverableTypeId === current.deliverableTypeId,
      )
      return valid
        ? current
        : { ...current, deliverableTypeId: items[0]?.deliverableTypeId || '' }
    })
  }, [deliverablesQuery.data, hasDeliverableSource, setForm])

  return {
    services,
    preferredTimes,
    deliverables,
    pricingEstimate: null,
    pricingLoading: false,
    deliverablesLoading: hasDeliverableSource && deliverablesQuery.loading,
    deliverablesError: hasDeliverableSource ? deliverablesQuery.error : undefined,
    reloadDeliverables: deliverablesQuery.reload,
    loading: base.loading,
    error: base.error,
    reload: base.reload,
  }
}
