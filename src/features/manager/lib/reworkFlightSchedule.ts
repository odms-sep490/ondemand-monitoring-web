export const REWORK_PERMIT_LEAD_MS = 7 * 24 * 60 * 60 * 1000

export function reworkFlightStartAllowed(start: string | null | undefined, finalizedAt?: string | null, now = Date.now()): boolean {
  const anchor = finalizedAt ? Date.parse(finalizedAt) : now
  return Boolean(start) && Date.parse(start!) >= anchor + REWORK_PERMIT_LEAD_MS
}

export function reworkMinimumStartInput(finalizedAt?: string | null, now = Date.now()): string {
  const anchor = finalizedAt ? Date.parse(finalizedAt) : now
  const earliest = new Date(Math.ceil((anchor + REWORK_PERMIT_LEAD_MS) / 60_000) * 60_000)
  return new Date(earliest.getTime() - earliest.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}
