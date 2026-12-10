import { describe, expect, it } from 'vitest'
import { playMimiPcm } from './playMimiPcm'

/** 48 kHz mono PCM16 of `seconds` length. */
const pcm = (seconds: number) => new Uint8Array(Math.round(seconds * 48_000) * 2)

function fakeContext() {
  const durations: number[] = []
  const context = {
    currentTime: 0,
    createBuffer: (_channels: number, frames: number, rate: number) => ({
      duration: frames / rate,
      getChannelData: () => new Float32Array(frames),
    }),
    createBufferSource() {
      const source = {
        buffer: undefined as { duration: number } | undefined,
        onended: undefined as (() => void) | undefined,
        connect: () => {},
        disconnect: () => {},
        start: () => {
          durations.push(source.buffer!.duration)
          queueMicrotask(() => source.onended?.())
        },
      }
      return source
    },
  }
  return { context, durations }
}

describe('playMimiPcm', () => {
  it('waits for delayed chunks and plays the reply as a single buffer', async () => {
    const { context, durations } = fakeContext()
    // Each chunk arrives after the previous one has finished playing.
    const arrivals = [0, 1, 2, 3]
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        arrivals.forEach(() => controller.enqueue(pcm(0.1)))
        controller.close()
      },
    })
    let chunk = 0
    const reader = stream.getReader()
    const timed = new ReadableStream<Uint8Array>({
      async pull(controller) {
        const { done, value } = await reader.read()
        if (done) return controller.close()
        context.currentTime = arrivals[chunk++]
        expect(durations).toEqual([])
        controller.enqueue(value)
      },
    })

    await playMimiPcm(timed, context as unknown as AudioContext, {} as AudioNode, new AbortController().signal, () => {})

    expect(durations).toEqual([0.4])
  })

  it('preserves PCM samples split across chunk boundaries', async () => {
    const { context, durations } = fakeContext()
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const bytes = pcm(0.4)
        controller.enqueue(bytes.subarray(0, 101))
        controller.enqueue(bytes.subarray(101))
        controller.close()
      },
    })

    await playMimiPcm(stream, context as unknown as AudioContext, {} as AudioNode, new AbortController().signal, () => {})

    expect(durations).toEqual([0.4])
  })
})
