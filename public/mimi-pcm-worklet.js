/**
 * MiMi AI AudioWorkletProcessor — Continuous 16kHz Mono PCM16 Frame Capture
 * Zero Base64 overhead; downsamples from AudioContext sampleRate to 16000Hz Int16
 * and posts 20ms (320-sample) frames directly to the main thread for WebSocket streaming.
 */
class MimiPcmWorkletProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this._buffer = []
    this._targetRate = 16000
    this._frameSamples = 320 // 20ms at 16kHz
    this._ratio = sampleRate / this._targetRate
    this._phase = 0
  }

  process(inputs) {
    const input = inputs[0]
    if (!input || !input[0] || input[0].length === 0) return true
    const ch = input[0]

    // Exact fractional-phase resampling from native hardware rate (48kHz/44.1kHz) to 16kHz mono PCM16
    while (this._phase < ch.length) {
      const idx = Math.floor(this._phase)
      const s = Math.max(-1, Math.min(1, ch[idx]))
      this._buffer.push(s < 0 ? s * 0x8000 : s * 0x7fff)
      this._phase += this._ratio
    }
    this._phase -= ch.length

    while (this._buffer.length >= this._frameSamples) {
      const frame = new Int16Array(this._buffer.splice(0, this._frameSamples))
      // Compute frame RMS energy for instant client-side barge-in / VAD telemetry
      let sumSq = 0
      for (let i = 0; i < frame.length; i++) {
        const n = frame[i] / 32768
        sumSq += n * n
      }
      const rms = Math.sqrt(sumSq / frame.length)
      this.port.postMessage({ pcm16: frame.buffer, rms }, [frame.buffer])
    }
    return true
  }
}

registerProcessor('mimi-pcm-worklet', MimiPcmWorkletProcessor)
