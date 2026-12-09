import { afterEach, expect, it, vi } from 'vitest'
import { MimiStreamingVoiceClient } from './streamingVoiceClient'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('ignores synthetic speaker echo and resumes recognition after playback', async () => {
  let now = 1000
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  const send = vi.fn()
  const socket = { readyState: 1, send, onopen: () => {}, onmessage: (_event: MessageEvent) => {} }
  const port = { onmessage: (_event: MessageEvent) => {} }
  const node = { connect: vi.fn() }
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({}) } })
  vi.stubGlobal('WebSocket', Object.assign(function () { return socket }, { OPEN: 1 }))
  vi.stubGlobal('AudioContext', function () {
    return {
      state: 'running',
      audioWorklet: { addModule: async () => {} },
      createMediaStreamSource: () => node,
      createGain: () => ({ ...node, gain: { value: 0 } }),
    }
  })
  vi.stubGlobal('AudioWorkletNode', function () { return { ...node, port } })
  const onFinalTranscript = vi.fn()
  const onBargeInDetected = vi.fn()
  const client = new MimiStreamingVoiceClient('ws://localhost', {
    onStateChange: vi.fn(), onPartialTranscript: vi.fn(),
    onFinalTranscript, onBargeInDetected,
  })
  const starting = client.start()
  socket.onopen()
  await starting

  const samples = Int16Array.from({ length: 320 }, (_, i) =>
    Math.round(10000 * Math.sin(i * 2 * Math.PI * 220 / 16000)))
  const frame = () => port.onmessage({ data: { pcm16: samples.buffer, rms: 0.2 } } as MessageEvent)
  const event = (payload: object) =>
    socket.onmessage({ data: JSON.stringify(payload) } as MessageEvent)

  client.setTtsPlaying(true)
  send.mockClear()
  for (let i = 0; i < 12; i++) frame()
  event({ type: 'barge_in' })
  event({ type: 'final', utteranceId: 'echo', text: 'Tiếng vọng' })
  expect(send).not.toHaveBeenCalled()
  expect(onBargeInDetected).not.toHaveBeenCalled()
  expect(onFinalTranscript).not.toHaveBeenCalled()
  expect(client.getState()).toBe('SPEAKING')

  client.setTtsPlaying(false)
  send.mockClear()
  now += 249
  frame()
  expect(send).not.toHaveBeenCalled()
  now += 1
  frame()
  event({ type: 'final', utteranceId: 'customer', text: 'Giám sát công trình' })
  expect(send).toHaveBeenCalledWith(samples.buffer)
  expect(onFinalTranscript).toHaveBeenCalledWith(expect.objectContaining({
    text: 'Giám sát công trình',
  }))
})
