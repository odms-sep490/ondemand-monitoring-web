import { toClips } from './clips'
import { todayPlus } from './format'
import { DEFAULT_ORDER_RADIUS_M } from '../../../../shared/lib/orderAreaDefaults'
import {
  RETENTION_DAYS,
  type RetentionDays,
  type FormState,
  type MonitoringItemDraft,
  type Step,
  type StoredCreateOrderDraft,
} from './types'

export const CREATE_ORDER_DRAFT_STORAGE_KEY = 'odm.customer.createOrderDraft.v2'

export function createDefaultForm(): FormState {
  return {
    flightPurpose: 'SURVEY_MONITORING',
    otherFlightPurpose: '',
    description: '',
    address: '',
    normalizedAddress: '',
    latitude: '10.6402',
    longitude: '106.6912',
    locationStatus: 'unconfirmed',
    locationSource: '',
    locationConfirmedAt: '',
    radiusM: DEFAULT_ORDER_RADIUS_M,
    coverageAreaShape: '',
    coverageArea: null,
    coverageAreaCenter: null,
    monitoringRelationship: '',
    otherMonitoringRelationship: '',
    monitoringAuthorizationConfirmed: false,
    monitoringAuthorizationDocuments: [],
    altitudeM: 60,
    siteContactName: '',
    siteContactPhone: '',
    accessNotes: '',
    permitStatus: 'NONE',
    permitNumber: '',
    permitExpiresOn: '',
    permitDocuments: [],
    areaFiles: [],
    serviceId: '',
    monitoringItems: [],
    preferredDateFrom: todayPlus(7),
    preferredDateTo: todayPlus(7),
    minimumNoticeDays: 7,
    preferredTimeId: '',
    deliverableTypeId: '',
    mediaType: 'IMAGE',
    quantity: 10,
    resolution: '4K',
    dataRetentionDays: 30,
    termsAccepted: false,
    attachments: [],
  }
}

export function isStep(value: unknown): value is Step {
  return (
    value === 1 ||
    value === 2 ||
    value === 3 ||
    value === 4 ||
    value === 5 ||
    value === 6
  )
}

type StoredItem = MonitoringItemDraft & { clipSeconds?: number[] }

export function readStoredDraft(): StoredCreateOrderDraft | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(CREATE_ORDER_DRAFT_STORAGE_KEY)
    if (!raw) return null
    const draft = JSON.parse(raw) as StoredCreateOrderDraft
    if (!draft.form) return draft
    const storedForm = { ...draft.form } as FormState & {
      estimatedLengthM?: string
      agentChecklistItems?: unknown
    }
    delete storedForm.estimatedLengthM
    // The checklist was retired in favour of items; drop it from drafts saved before that.
    delete storedForm.agentChecklistItems
    return {
      ...draft,
      form: {
        ...storedForm,
        // Drafts saved before permit evidence existed have neither field.
        flightPurpose:
          draft.form.flightPurpose === 'AGRICULTURE'
            ? 'SURVEY_MONITORING'
            : (draft.form.flightPurpose ?? 'SURVEY_MONITORING'),
        otherFlightPurpose: draft.form.otherFlightPurpose ?? '',
        monitoringItems: Array.isArray(draft.form.monitoringItems)
          ? (draft.form.monitoringItems as StoredItem[]).map(({ clipSeconds, ...item }) => ({
              ...item,
              // Drafts saved before clip descriptions only have the durations.
              clips: toClips(item.clips, clipSeconds),
              // Drafts saved before footprints existed only have a pin.
              footprint: item.footprint ?? null,
              pin: item.pin ?? null,
            }))
          : [],
        permitExpiresOn: draft.form.permitExpiresOn ?? '',
        permitDocuments: draft.form.permitDocuments ?? [],
        monitoringRelationship: draft.form.monitoringRelationship ?? '',
        otherMonitoringRelationship:
          draft.form.otherMonitoringRelationship ?? '',
        monitoringAuthorizationConfirmed:
          draft.form.monitoringAuthorizationConfirmed ?? false,
        monitoringAuthorizationDocuments:
          draft.form.monitoringAuthorizationDocuments ?? [],
        normalizedAddress: draft.form.normalizedAddress ?? '',
        locationStatus:
          draft.form.locationStatus === 'confirmed' &&
          Boolean(draft.form.locationConfirmedAt) &&
          Number.isFinite(Number(draft.form.latitude)) &&
          Math.abs(Number(draft.form.latitude)) <= 90 &&
          Number.isFinite(Number(draft.form.longitude)) &&
          Math.abs(Number(draft.form.longitude)) <= 180
            ? 'confirmed'
            : 'unconfirmed',
        locationSource:
          draft.form.locationStatus === 'confirmed'
            ? (draft.form.locationSource ?? 'restored')
            : '',
        locationConfirmedAt: draft.form.locationConfirmedAt ?? '',
        coverageAreaShape: draft.form.coverageAreaShape ?? '',
        coverageArea: draft.form.coverageArea ?? null,
        coverageAreaCenter: draft.form.coverageAreaCenter ?? null,
        dataRetentionDays: RETENTION_DAYS.includes(
          draft.form.dataRetentionDays as RetentionDays,
        )
          ? draft.form.dataRetentionDays
          : 30,
      },
    }
  } catch {
    return null
  }
}

function withoutRetiredFields(draft: StoredCreateOrderDraft): StoredCreateOrderDraft {
  if (!draft.form || !('agentChecklistItems' in draft.form)) return draft
  const form = { ...draft.form } as FormState & { agentChecklistItems?: unknown }
  delete form.agentChecklistItems
  return { ...draft, form }
}

export function writeStoredDraft(draft: StoredCreateOrderDraft) {
  try {
    window.localStorage.setItem(
      CREATE_ORDER_DRAFT_STORAGE_KEY,
      JSON.stringify(withoutRetiredFields(draft)),
    )
  } catch {
    // Storage may be full or blocked; the draft is a convenience only.
  }
}

export function clearStoredDraft() {
  try {
    window.localStorage.removeItem(CREATE_ORDER_DRAFT_STORAGE_KEY)
  } catch {
    // ignore
  }
}
