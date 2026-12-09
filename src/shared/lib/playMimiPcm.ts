const sampleRate = 48_000
// Same first lead as mimi-ai. d3 runs near real time on CPU, so when audio still runs
// out (busy CPU or main thread) the restart waits longer each time: one short pause
// instead of a string of small stutters.
const leadSeconds = 0.18
const maxLeadSeconds = 0.8

export async function playMimiPcm(
  stream: ReadableStream<Uint8Array>,
  context: AudioContext,
  destination: AudioNode,
  signal: AbortSignal,
  onStart: () => void,
  /** Seconds of silence heard because audio ran out mid-sentence. */
  onUnderrun?: (silenceSeconds: number) => void,
) {
  const reader = stream.getReader()
  let trailingByte: number | undefined
  let nextStart = 0
  let lead = leadSeconds
  let finished: Promise<void> | undefined

  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read()
      if (done || signal.aborted) break
      const bytes = new Uint8Array(value.length + (trailingByte === undefined ? 0 : 1))
      if (trailingByte !== undefined) bytes[0] = trailingByte
      bytes.set(value, bytes.length - value.length)
      trailingByte = bytes.length % 2 ? bytes[bytes.length - 1] : undefined

      const frameCount = Math.floor(bytes.length / 2)
      if (!frameCount) continue
      const samples = new DataView(bytes.buffer)
      const buffer = context.createBuffer(1, frameCount, sampleRate)
      const channel = buffer.getChannelData(0)
      for (let i = 0; i < frameCount; i++) {
        channel[i] = samples.getInt16(i * 2, true) / 32768
      }
      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(destination)
      const first = !finished
      finished = new Promise<void>((resolve) => {
        source.onended = () => {
          source.disconnect()
          resolve()
        }
      })
      const underrun = !first && nextStart <= context.currentTime
      if (underrun) {
        onUnderrun?.(context.currentTime - nextStart + lead)
        lead = Math.min(maxLeadSeconds, lead * 2)
      }
      const start = nextStart > context.currentTime ? nextStart : context.currentTime + lead
      source.start(start)
      nextStart = start + buffer.duration
      if (first) onStart()
    }
    if (signal.aborted) return
    if (!finished || trailingByte !== undefined) throw new Error('Âm thanh MiMi bị gián đoạn.')
    const playbackEnded = finished
    await new Promise<void>((resolve) => {
      const done = () => {
        signal.removeEventListener('abort', done)
        resolve()
      }
      signal.addEventListener('abort', done, { once: true })
      void playbackEnded.then(done)
    })
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
