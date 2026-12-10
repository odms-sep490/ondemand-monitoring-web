const sampleRate = 48_000

export async function playMimiPcm(
  input: ReadableStream<Uint8Array> | ArrayBuffer,
  context: AudioContext,
  destination: AudioNode,
  signal: AbortSignal,
  onStart: () => void,
) {
  if (signal.aborted) {
    if (!(input instanceof ArrayBuffer)) await input.cancel().catch(() => {})
    return
  }
  // D3 can generate slower than playback. Buffer the reply before starting
  // so a slow chunk delays the start instead of creating silence mid-sentence.
  const pcm = input instanceof ArrayBuffer ? input : await new Response(input).arrayBuffer()
  if (signal.aborted) return
  if (pcm.byteLength === 0 || pcm.byteLength % 2 !== 0) {
    throw new Error('Âm thanh MiMi bị gián đoạn.')
  }

  const buffer = context.createBuffer(1, pcm.byteLength / 2, sampleRate)
  const channel = buffer.getChannelData(0)
  const samples = new DataView(pcm)
  for (let index = 0; index < channel.length; index++) {
    channel[index] = samples.getInt16(index * 2, true) / 32768
  }
  await playMimiBuffer(buffer, context, destination, signal, onStart)
}

export async function playMimiBuffer(
  buffer: AudioBuffer,
  context: AudioContext,
  destination: AudioNode,
  signal: AbortSignal,
  onStart: () => void,
) {
  if (signal.aborted) return
  const source = context.createBufferSource()
  source.buffer = buffer
  source.connect(destination)
  await new Promise<void>((resolve) => {
    const finish = () => {
      signal.removeEventListener('abort', abort)
      source.onended = null
      source.disconnect()
      resolve()
    }
    const abort = () => {
      source.stop()
      finish()
    }
    source.onended = finish
    signal.addEventListener('abort', abort, { once: true })
    source.start()
    onStart()
  })
}
