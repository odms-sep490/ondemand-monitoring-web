import { describe, expect, it } from 'vitest'
import { playMimiPcm } from './playMimiPcm'

/** 48 kHz mono PCM16 of `seconds` length. */
const pcm = (seconds: number) => new Uint8Array(Math.round(seconds * 48_000) * 2)

function fakeContext() {
  const starts: number[] = []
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
        start: (when: number) => {
          starts.push(when)
          queueMicrotask(() => source.onended?.())
        },
      }
      return source
    },
  }
  return { context, starts }
}

describe('playMimiPcm', () => {
  it('waits longer after each underrun instead of stuttering', async () => {
    const { context, starts } = fakeContext()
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
        controller.enqueue(value)
      },
    })

    await playMimiPcm(timed, context as unknown as AudioContext, {} as AudioNode, new AbortController().signal, () => {})

    const leads = starts.map((when, i) => +(when - arrivals[i]).toFixed(2))
    expect(leads).toEqual([0.18, 0.36, 0.72, 0.8])
  })

  it('plays chunks back to back when audio arrives in time', async () => {
    const { context, starts } = fakeContext()
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(pcm(0.2))
        controller.enqueue(pcm(0.2))
        controller.close()
      },
    })

    await playMimiPcm(stream, context as unknown as AudioContext, {} as AudioNode, new AbortController().signal, () => {})

    expect(starts).toEqual([0.18, 0.38])
  })
})
