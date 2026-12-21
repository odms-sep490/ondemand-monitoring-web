import { useEffect, type Dispatch, type SetStateAction } from 'react'

import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { customerApi } from '../../../api/customerApi'
import { todayPlus } from '../../../lib/createOrder/format'
import type { FormState } from '../../../lib/createOrder/types'

/**
 * Loads reference data from the BE: services + preferred times (once), the
 * deliverables of the chosen service. The live estimate is owned by the
 * checklist quote endpoint because it receives the complete pricing form state. Keeps the form
 * pointing at valid defaults when the lists arrive.
 */
export function useCreateOrderMeta(
  serviceId: string,
  setForm: Dispatch<SetStateAction<FormState>>,
  options: {
    /** Item pricing: no service picker, so fall back to the first active service. */
    autoSelectService?: boolean
  } = {},
) {
  const autoSelectService = options.autoSelectService ?? false
  const base = useApiQuery(
    (signal) =>
      Promise.all([
        customerApi.listServices(signal),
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
      serviceId
        ? customerApi.listServiceDeliverables(serviceId, signal)
        : Promise.resolve([]),
    [serviceId],
  )
  const deliverables = serviceId ? (deliverablesQuery.data ?? []) : []

  useEffect(() => {
    if (!base.data) return
    setForm((current) => ({
      ...current,
      // Item pricing has no service picker: keep a saved id that is still active, otherwise fall back to the
      // first active service so the order stays linked to one. Other callers clear a stale id and let the customer pick.
      serviceId: base.data!.services.some((service) => service.id === current.serviceId)
        ? current.serviceId
        : autoSelectService
          ? (base.data!.services[0]?.id ?? '')
          : '',
      // The customer picks the time window themselves (step 4 asks for it). Only a saved id that no longer exists is cleared.
      preferredTimeId: current.preferredTimeId.startsWith('CUSTOM:') || base.data!.times.some((time) => time.id === current.preferredTimeId)
        ? current.preferredTimeId
        : '',
    }))
  }, [base.data, setForm, autoSelectService])

  useEffect(() => {
    if (!serviceId || !deliverablesQuery.data) return
    const items = deliverablesQuery.data
    setForm((current) => {
      const valid = items.some(
        (item) => item.deliverableTypeId === current.deliverableTypeId,
      )
      return valid
        ? current
        : { ...current, deliverableTypeId: items[0]?.deliverableTypeId || '' }
    })
  }, [deliverablesQuery.data, serviceId, setForm])

  return {
    services,
    preferredTimes,
    deliverables,
    pricingEstimate: null,
    pricingLoading: false,
    deliverablesLoading: Boolean(serviceId) && deliverablesQuery.loading,
    deliverablesError: serviceId ? deliverablesQuery.error : undefined,
    reloadDeliverables: deliverablesQuery.reload,
    loading: base.loading,
    error: base.error,
    reload: base.reload,
  }
}
