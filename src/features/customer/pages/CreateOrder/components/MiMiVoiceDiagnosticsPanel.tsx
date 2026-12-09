import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

export interface MiMiDiagnosticsSnapshot {
  micPermission: 'granted' | 'denied' | 'prompt' | 'unknown'
  inputVolumeRms: number
  vadState: 'IDLE' | 'SPEECH' | 'SILENCE'
  wsStatus: 'CONNECTED' | 'CONNECTING' | 'DISCONNECTED' | 'BROWSER_SR'
  partialTranscript: string
  finalTranscript: string
  activeAsrModel: string
  gpuStatus: string
  llmLatencyMs: number | null
  currentTool: string
  ttsPlaybackState: 'IDLE' | 'FETCHING' | 'PLAYING' | 'INTERRUPTED' | 'ERROR'
  ttsFirstAudibleMs: number | null
  bargeInCount: number
  /** Times MiMi's audio ran out mid-sentence, and the silence that caused. */
  ttsUnderruns: number
  ttsUnderrunMs: number
  totalResponseLatencyMs: number | null
}

export interface MiMiVoiceDiagnosticsPanelProps {
  visible: boolean
  onClose: () => void
  snapshot: MiMiDiagnosticsSnapshot
}

const PHYSICAL_MIC_CHECKLIST = [
  { id: 'mic-perm', label: '1. Cấp quyền micro vật lý (không dùng virtual mic) & thấy thanh Input Volume nhảy khi nói' },
  { id: 'vad-onset', label: '2. VAD chuyển IDLE → SPEECH trong ≤ 150ms khi bắt đầu nói câu tiếng Việt' },
  { id: 'asr-acc', label: '3. Final transcript PhoWhisper-small đúng dấu tiếng Việt (FPT University, đa giác, khung giờ)' },
  { id: 'ui-sync', label: '4. Tool execution cập nhật đúng UI thật & không tạo đơn khi chưa xác nhận' },
  { id: 'tts-local', label: '5. Loa phát giọng MiMi (Local Free TTS / cache) rõ ràng, không vọng ngược vào micro (AEC)' },
  { id: 'barge-in', label: '6. Nói ngắt lời ("Khoan đã") khi MiMi đang đọc -> loa dừng ngay ≤ 200ms, Barge-in tăng +1' },
  { id: 'auto-listen', label: '7. Sau khi MiMi đọc xong, tự động quay lại trạng thái nghe liên tục' },
]

export function MiMiVoiceDiagnosticsPanel({ visible, onClose, snapshot }: MiMiVoiceDiagnosticsPanelProps) {
  const [checked, setChecked] = useState<Record<string, boolean>>({})

  useEffect(() => {
    if (!visible) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [visible, onClose])

  if (!visible) return null

  const passedCount = Object.values(checked).filter(Boolean).length

  const panel = (
    <aside
      data-testid="mimi-voice-diagnostics"
      style={{
        position: 'fixed',
        bottom: 16,
        left: 16,
        width: 360,
        maxHeight: '70vh',
        overflowY: 'auto',
        background: 'rgba(10, 15, 28, 0.96)',
        color: '#e2e8f0',
        border: '1px solid #334155',
        borderRadius: 12,
        padding: 14,
        fontSize: 12,
        zIndex: 9999,
        boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <strong style={{ color: '#38bdf8', fontSize: 13 }}>MiMi Voice Diagnostics (DEV)</strong>
        <button
          type="button"
          onClick={onClose}
          style={{
            background: '#1e293b',
            color: '#cbd5e1',
            border: '1px solid #475569',
            borderRadius: 6,
            padding: '2px 8px',
            cursor: 'pointer',
          }}
        >
          Đóng
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 10 }}>
        <div>Mic Perm: <strong style={{ color: snapshot.micPermission === 'granted' ? '#34d399' : '#fbbf24' }}>{snapshot.micPermission}</strong></div>
        <div>VAD: <strong style={{ color: snapshot.vadState === 'SPEECH' ? '#34d399' : '#94a3b8' }}>{snapshot.vadState}</strong></div>
        <div>WS: <strong>{snapshot.wsStatus}</strong></div>
        <div>GPU: <strong style={{ color: '#38bdf8' }}>{snapshot.gpuStatus}</strong></div>
        <div>ASR: <strong>{snapshot.activeAsrModel}</strong></div>
        <div>TTS: <strong>{snapshot.ttsPlaybackState}</strong></div>
        <div>LLM Lat: <strong>{snapshot.llmLatencyMs != null ? `${snapshot.llmLatencyMs}ms` : '—'}</strong></div>
        <div>TTS 1st Aud: <strong>{snapshot.ttsFirstAudibleMs != null ? `${snapshot.ttsFirstAudibleMs}ms` : '—'}</strong></div>
        <div>Barge-in: <strong style={{ color: '#f472b6' }}>{snapshot.bargeInCount}</strong></div>
        <div>Hụt tiếng: <strong style={{ color: '#fbbf24' }}>{snapshot.ttsUnderruns} lần · {snapshot.ttsUnderrunMs}ms</strong></div>
        <div>Total E2E: <strong style={{ color: '#34d399' }}>{snapshot.totalResponseLatencyMs != null ? `${snapshot.totalResponseLatencyMs}ms` : '—'}</strong></div>
      </div>

      <div style={{ marginBottom: 8 }}>
        <div style={{ marginBottom: 3 }}>Input Volume RMS: {(snapshot.inputVolumeRms * 100).toFixed(1)}%</div>
        <div style={{ height: 6, background: '#1e293b', borderRadius: 4, overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              width: `${Math.min(100, Math.round(snapshot.inputVolumeRms * 100))}%`,
              background: snapshot.inputVolumeRms > 0.15 ? '#34d399' : '#38bdf8',
              transition: 'width 60ms linear',
            }}
          />
        </div>
      </div>

      <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 8, padding: 8, marginBottom: 10 }}>
        <div><span style={{ color: '#94a3b8' }}>Tool:</span> {snapshot.currentTool || 'NONE'}</div>
        <div><span style={{ color: '#94a3b8' }}>Partial:</span> {snapshot.partialTranscript || '—'}</div>
        <div><span style={{ color: '#94a3b8' }}>Final:</span> {snapshot.finalTranscript || '—'}</div>
      </div>

      <div style={{ borderTop: '1px solid #1e293b', paddingTop: 8 }}>
        <div style={{ color: '#93c5fd', fontWeight: 600, marginBottom: 6 }}>
          Physical Mic &amp; Speaker Checklist ({passedCount}/{PHYSICAL_MIC_CHECKLIST.length})
        </div>
        {PHYSICAL_MIC_CHECKLIST.map((item) => (
          <label key={item.id} style={{ display: 'flex', gap: 6, alignItems: 'flex-start', marginBottom: 4, cursor: 'pointer', fontFamily: 'system-ui, sans-serif' }}>
            <input
              type="checkbox"
              checked={Boolean(checked[item.id])}
              onChange={(e) => setChecked((prev) => ({ ...prev, [item.id]: e.target.checked }))}
            />
            <span style={{ color: checked[item.id] ? '#34d399' : '#cbd5e1' }}>{item.label}</span>
          </label>
        ))}
      </div>
    </aside>
  )

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(panel, document.body)
  }
  return panel
}
