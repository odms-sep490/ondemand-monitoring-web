import {
  fetchPersistedPreflight,
  updatePersistedPreflightItem,
} from './preflightApi'
import {
  collectPreflightSuggestions,
  type PreflightSuggestions,
} from './preflightTelemetry'
import type { PersistedPreflightCheck } from './preflightTypes'

/** Save available values through the unchanged manual-entry API, one item at a time. */
export async function savePreflightTelemetry(
  missionId: string,
  deviceId: string,
  check: PersistedPreflightCheck,
  signal: AbortSignal,
  onSaved: (check: PersistedPreflightCheck) => void,
  onApplied: (values: PreflightSuggestions) => void,
) {
  const suggestions = await collectPreflightSuggestions(
    missionId,
    deviceId,
    signal,
  )
  if (signal.aborted || !Object.keys(suggestions).length) return
  const current = await fetchPersistedPreflight(check.id, signal)
  if (signal.aborted) return
  if (!current || current.id !== check.id)
    throw new Error('Không thể tải lại kết quả kiểm tra để ghi nhận telemetry.')
  let latest = current
  onSaved(latest)
  const applied: PreflightSuggestions = {}
  for (const [key, suggestion] of Object.entries(suggestions)) {
    if (signal.aborted) return
    const item = latest.items.find((item) => item.checkType === key)
    if (!item || item.status !== 'PENDING') continue
    const battery = key === 'battery_health'
    if (!battery && !suggestion.result) continue
    latest = await updatePersistedPreflightItem(
      check.id,
      key,
      {
        // The backend evaluates the battery percentage exactly as in manual entry.
        status: !battery && suggestion.result === 'fail' ? 'FAILED' : 'PASSED',
        message: `Đã ghi nhận từ telemetry: ${suggestion.measuredValue}`,
        measuredValue: suggestion.measuredValue,
        onlyIfPending: true,
      },
      signal,
    )
    if (signal.aborted) return
    applied[key] = suggestion
    onApplied({ ...applied })
    onSaved(latest)
  }
}
