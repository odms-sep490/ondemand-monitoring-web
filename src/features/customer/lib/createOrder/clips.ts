/** One requested video clip: only `seconds` is priced, the description says what to film. */
export type Clip = { seconds: number; description: string }

export const CLIP_DESCRIPTION_MAX = 500

/** Clips of a stored item, order or draft; data saved before descriptions existed only has the durations. */
export function toClips(
  clips: ReadonlyArray<{ seconds: number; description?: string | null }> | null | undefined,
  seconds?: ReadonlyArray<number> | null,
): Clip[] {
  if (clips) return clips.map((clip) => ({ seconds: clip.seconds, description: clip.description ?? '' }))
  return (seconds ?? []).map((value) => ({ seconds: value, description: '' }))
}

/** Clips as requests send them. */
export function toClipPayload(clips: ReadonlyArray<Clip>): Clip[] {
  return clips.map((clip) => ({ seconds: clip.seconds, description: clip.description.trim() }))
}
