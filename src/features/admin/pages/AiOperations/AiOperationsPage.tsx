import { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Button,
  Empty,
  Input,
  Modal,
  Space,
  Spin,
  Switch,
  Tag,
} from 'antd'
import {
  ApiOutlined,
  ReloadOutlined,
  SettingOutlined,
} from '@ant-design/icons'
import {
  aiOpsApi,
  type AiModelView,
  type AiOpsTab,
  type AiOverviewView,
  type AiTraceView,
} from '../../api/aiOpsApi'
import { adminHref } from '../../routes'
import { PromptManagementWorkspace } from './PromptManagementWorkspace'
import './aiOperations.css'

const TABS: Array<{ id: AiOpsTab; label: string }> = [
  { id: 'overview', label: 'Tổng quan AI' },
  { id: 'models', label: 'Danh mục mô hình' },
  { id: 'tracing', label: 'Truy vết AI' },
  { id: 'promptLab', label: 'Quản lý Prompt' },
]

const STATUS_META: Record<string, { label: string; color: string }> = {
  HEALTHY: { label: 'Hoạt động tốt', color: 'green' },
  DEGRADED: { label: 'Suy giảm', color: 'orange' },
  OFFLINE: { label: 'Ngoại tuyến', color: 'red' },
  IDLE: { label: 'Sẵn sàng', color: 'blue' },
  UNCONFIGURED: { label: 'Chưa cấu hình', color: 'orange' },
  LOADING: { label: 'Đang tải', color: 'gold' },
  DISABLED: { label: 'Đã tắt', color: 'default' },
}

const VALIDATION_STATUS_LABEL: Record<string, string> = {
  PASSED: 'Đạt',
  FAILED: 'Không đạt',
}

const SECURITY_DECISION_LABEL: Record<string, string> = {
  ALLOW: 'Cho phép',
  BLOCK: 'Đã chặn',
}

const MODEL_TYPE_LABEL: Record<string, string> = {
  LLM: 'LLM',
  COMPUTER_VISION: 'Thị giác máy tính',
  ASR: 'Nhận dạng giọng nói',
  TTS: 'Tổng hợp giọng nói',
}

function formatTime(iso: string | null | undefined) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

export function AiOperationsPage({
  initialTab = 'overview',
}: {
  initialTab?: AiOpsTab
}) {
  const [tab, setTab] = useState<AiOpsTab>(initialTab)
  const [overview, setOverview] = useState<AiOverviewView | null>(null)
  const [traces, setTraces] = useState<AiTraceView[]>([])
  const [loading, setLoading] = useState(true)
  const [busyKey, setBusyKey] = useState('')
  const [error, setError] = useState('')
  const [selectedTraceId, setSelectedTraceId] = useState('')
  const [configTarget, setConfigTarget] = useState<AiModelView | null>(null)
  const [configDraft, setConfigDraft] = useState('')
  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  const loadAll = async () => {
    setLoading(true)
    setError('')
    try {
      const [ov, tr] = await Promise.all([
        aiOpsApi.getOverview(),
        aiOpsApi.listTraces(100),
      ])
      setOverview(ov)
      setTraces(tr)
      if (tr.length > 0 && !selectedTraceId) {
        setSelectedTraceId(tr[0].id)
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Không thể tải dữ liệu Trung tâm vận hành AI.',
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadAll()
  }, [])

  const switchTab = (next: AiOpsTab) => {
    setTab(next)
    const targetHash = adminHref({ screen: 'aiOps', tab: next })
    if (window.location.hash !== targetHash) {
      window.history.replaceState(null, '', targetHash)
    }
  }

  const handleToggleModel = async (model: AiModelView, enabled: boolean) => {
    setBusyKey(`toggle:${model.code}`)
    setError('')
    try {
      await aiOpsApi.toggleModel(model.code, enabled)
      await loadAll()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể đổi trạng thái model.')
    } finally {
      setBusyKey('')
    }
  }

  const handleProbeModel = async (model: AiModelView) => {
    setBusyKey(`probe:${model.code}`)
    setError('')
    try {
      await aiOpsApi.probeModel(model.code)
      await loadAll()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Kiểm tra sức khỏe thất bại.')
    } finally {
      setBusyKey('')
    }
  }

  const handleSaveConfig = async () => {
    if (!configTarget) return
    setBusyKey(`config:${configTarget.code}`)
    setError('')
    try {
      const parsed = JSON.parse(configDraft) as Record<string, unknown>
      await aiOpsApi.updateModelConfig(configTarget.code, parsed)
      setConfigTarget(null)
      await loadAll()
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'JSON cấu hình không hợp lệ hoặc không thể lưu.',
      )
    } finally {
      setBusyKey('')
    }
  }

  const selectedTrace = useMemo(
    () => traces.find((t) => t.id === selectedTraceId) ?? traces[0] ?? null,
    [traces, selectedTraceId],
  )

  const maxVolume = useMemo(
    () =>
      Math.max(
        1,
        ...(overview?.volumeSeries ?? []).map((p) => p.requests),
      ),
    [overview],
  )

  return (
    <div className="aiops-page">
      <header className="aiops-header">
        <div>
          <div className="aiops-header-title-row">
            <h1>Trung tâm Vận hành &amp; Quản trị AI</h1>
          </div>
          <p className="aiops-subtitle">
            Trung tâm vận hành, giám sát, kiểm định chất lượng và kiểm toán AI nội bộ · OnDemand Monitor
          </p>
        </div>
        <Space wrap>
          <Button
            icon={<ReloadOutlined />}
            loading={loading}
            onClick={() => void loadAll()}
          >
            Làm mới trực tiếp
          </Button>
        </Space>
      </header>

      <nav className="aiops-tabs" role="tablist" aria-label="Phân hệ quản trị AI">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`aiops-tab${tab === item.id ? ' is-active' : ''}`}
            onClick={() => switchTab(item.id)}
          >
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {error && (
        <Alert
          type="error"
          showIcon
          message={error}
          closable
          onClose={() => setError('')}
        />
      )}

      {loading && !overview ? (
        <div className="aiops-loading">
          <Spin size="large" />
          <p>Đang thu thập trạng thái AI Workers, Ollama và dữ liệu kiểm toán…</p>
        </div>
      ) : null}

      {overview && tab === 'overview' && (
        <div className="aiops-stack">
          <section className="aiops-kpi-grid" aria-label="Chỉ số tổng quan AI">
            <div className="aiops-kpi-card">
              <span>Mô hình AI đã đăng ký</span>
              <strong>{overview.totalModels}</strong>
              <small>
                {overview.activeModels} sẵn sàng · {overview.degradedModels} lỗi/ngoại tuyến
              </small>
            </div>
            <div className="aiops-kpi-card">
              <span>Lượt gọi AI hôm nay</span>
              <strong>{overview.requestsToday}</strong>
              <small>Tổng {traces.length} bản ghi truy vết gần nhất</small>
            </div>
            <div className="aiops-kpi-card">
              <span>Tỷ lệ thành công</span>
              <strong className={overview.successRatePercent >= 95 ? 'is-ok' : 'is-warn'}>
                {overview.successRatePercent.toFixed(1)}%
              </strong>
              <small>Tính trên toàn bộ lượt chạy đã ghi nhận</small>
            </div>
            <div className="aiops-kpi-card">
              <span>Độ trễ P95</span>
              <strong>
                {overview.p95LatencyMs > 0
                  ? `${(overview.p95LatencyMs / 1000).toFixed(2)}s`
                  : '—'}
              </strong>
              <small>Thời gian xử lý phân vị 95%</small>
            </div>
          </section>

          <div className="aiops-two-col">
            <section className="aiops-panel">
              <div className="aiops-panel-head">
                <h2>Tình trạng mô hình AI</h2>
                <Button size="small" onClick={() => switchTab('models')}>
                  Quản lý danh mục
                </Button>
              </div>
              <div className="aiops-model-list">
                {overview.models.map((m) => {
                  const meta = STATUS_META[m.status] ?? {
                    label: m.status,
                    color: 'default',
                  }
                  return (
                    <div key={m.code} className="aiops-model-row">
                      <div>
                        <strong>{m.name}</strong>
                        <small>
                          {MODEL_TYPE_LABEL[m.modelType] ?? m.modelType} · {m.capability}
                        </small>
                      </div>
                      <Tag color={meta.color}>{meta.label}</Tag>
                    </div>
                  )
                })}
              </div>
            </section>

            <section className="aiops-panel">
              <div className="aiops-panel-head">
                <h2>Tài nguyên hệ thống &amp; Lưu lượng 7 ngày</h2>
                <small>{overview.resources.osName}</small>
              </div>
              <div className="aiops-resource-bars">
                <div className="aiops-meter">
                  <div>
                    <span>CPU ({overview.resources.availableProcessors} nhân)</span>
                    <strong>{overview.resources.cpuUsagePercent.toFixed(1)}%</strong>
                  </div>
                  <div className="aiops-track">
                    <span style={{ width: `${Math.min(100, overview.resources.cpuUsagePercent)}%` }} />
                  </div>
                </div>
                <div className="aiops-meter">
                  <div>
                    <span>
                      RAM ({overview.resources.memoryUsedMb.toLocaleString('vi-VN')} /{' '}
                      {overview.resources.memoryTotalMb.toLocaleString('vi-VN')} MB)
                    </span>
                    <strong>{overview.resources.memoryUsagePercent.toFixed(1)}%</strong>
                  </div>
                  <div className="aiops-track">
                    <span style={{ width: `${Math.min(100, overview.resources.memoryUsagePercent)}%` }} />
                  </div>
                </div>
                <div className="aiops-meter">
                  <div>
                    <span>
                      JVM Heap ({overview.resources.jvmHeapUsedMb} /{' '}
                      {overview.resources.jvmHeapMaxMb} MB)
                    </span>
                    <strong>
                      {overview.resources.jvmHeapMaxMb > 0
                        ? `${Math.round((overview.resources.jvmHeapUsedMb * 100) / overview.resources.jvmHeapMaxMb)}%`
                        : '0%'}
                    </strong>
                  </div>
                  <div className="aiops-track">
                    <span
                      style={{
                        width: `${overview.resources.jvmHeapMaxMb > 0 ? Math.min(100, Math.round((overview.resources.jvmHeapUsedMb * 100) / overview.resources.jvmHeapMaxMb)) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="aiops-volume-chart" aria-label="Biểu đồ lưu lượng request 7 ngày">
                {overview.volumeSeries.map((pt) => (
                  <div key={pt.day} className="aiops-bar-col">
                    <div className="aiops-bar-wrap">
                      <div
                        className="aiops-bar-req"
                        style={{ height: `${Math.max(4, Math.round((pt.requests / maxVolume) * 100))}%` }}
                        title={`${pt.day}: ${pt.requests} requests, ${pt.errors} lỗi`}
                      />
                      {pt.errors > 0 && (
                        <div
                          className="aiops-bar-err"
                          style={{ height: `${Math.max(6, Math.round((pt.errors / maxVolume) * 100))}%` }}
                        />
                      )}
                    </div>
                    <small>{pt.day}</small>
                  </div>
                ))}
              </div>
            </section>
          </div>

        </div>
      )}

      {overview && tab === 'models' && (
        <section className="aiops-panel">
          <div className="aiops-panel-head">
            <div>
              <h2>Danh mục mô hình AI &amp; Công tắc khẩn cấp</h2>
              <small>
                Quản lý phiên bản, nguồn gốc, giấy phép, bật/tắt tính năng AI và cấu hình an toàn (không cho phép thực thi lệnh hệ thống).
              </small>
            </div>
          </div>
          <div className="aiops-table-wrap">
            <table className="aiops-table">
              <thead>
                <tr>
                  <th>Mô hình</th>
                  <th>Loại &amp; Nhiệm vụ</th>
                  <th>Môi trường / Thiết bị</th>
                  <th>Nguồn &amp; Giấy phép</th>
                  <th>Trạng thái</th>
                  <th>Bật / Tắt</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {overview.models.map((m) => {
                  const meta = STATUS_META[m.status] ?? {
                    label: m.status,
                    color: 'default',
                  }
                  return (
                    <tr key={m.code}>
                      <td>
                        <strong>{m.name}</strong>
                        <div className="aiops-cell-sub">
                          {m.code}
                          {m.code !== 'checklist-image-vision' && <> · {m.version} · {m.modelSize}</>}
                        </div>
                      </td>
                      <td>
                        <div>{MODEL_TYPE_LABEL[m.modelType] ?? m.modelType}</div>
                        <div className="aiops-cell-sub">{m.capability}</div>
                      </td>
                      <td>
                        <div>{m.runtime}</div>
                        <div className="aiops-cell-sub">
                          {m.device && <>{m.device} · </>}{m.endpoint}
                        </div>
                      </td>
                      <td>
                        <div>{m.source}</div>
                        <div className="aiops-cell-sub">
                          {m.license}{m.code !== 'checklist-image-vision' && <> · SHA: {m.checksumSha256}</>}
                        </div>
                      </td>
                      <td>
                        <Tag color={meta.color}>{meta.label}</Tag>
                      </td>
                      <td>
                        <Switch
                          checked={m.enabled}
                          loading={busyKey === `toggle:${m.code}`}
                          checkedChildren="Bật"
                          unCheckedChildren="Tắt"
                          onChange={(checked) => void handleToggleModel(m, checked)}
                        />
                      </td>
                      <td>
                        <Space size={6}>
                          <Button
                            size="small"
                            icon={<ApiOutlined />}
                            loading={busyKey === `probe:${m.code}`}
                            onClick={() => void handleProbeModel(m)}
                          >
                            Kiểm tra
                          </Button>
                          <Button
                            size="small"
                            icon={<SettingOutlined />}
                            onClick={() => {
                              setConfigTarget(m)
                              setConfigDraft(JSON.stringify(m.code === 'checklist-image-vision'
                                ? { ...(m.source === 'Ollama' ? { temperature: 0 } : {}), timeoutSec: m.source === 'Ollama' ? 90 : 25, ...m.config }
                                : m.config ?? {}, null, 2))
                            }}
                          >
                            Cấu hình
                          </Button>
                        </Space>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'tracing' && (
        <div className="aiops-trace-layout">
          <section className="aiops-panel">
            <div className="aiops-panel-head">
              <h2>Danh sách truy vết ({traces.length})</h2>
            </div>
            {traces.length === 0 ? (
              <Empty description="Chưa có bản ghi truy vết AI nào." />
            ) : (
              <div className="aiops-trace-list">
                {traces.map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    className={`aiops-trace-item${selectedTrace?.id === tr.id ? ' is-selected' : ''}`}
                    onClick={() => setSelectedTraceId(tr.id)}
                  >
                    <div className="aiops-trace-item-top">
                      <strong>{tr.traceId}</strong>
                      {tr.securityDecision === 'BLOCK' && <Tag color="red">Đã chặn</Tag>}
                      <Tag color={tr.httpStatus < 400 ? 'green' : 'red'}>
                        HTTP {tr.httpStatus}
                      </Tag>
                    </div>
                    <div className="aiops-trace-item-mid">{tr.feature}</div>
                    <small>
                      {tr.modelCode} · {tr.durationMs} ms · {formatTime(tr.createdAt)}
                    </small>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="aiops-panel">
            {selectedTrace ? (
              <div className="aiops-stack">
                <div className="aiops-panel-head">
                  <div>
                    <h2>Truy vết #{selectedTrace.traceId}</h2>
                    <small>{selectedTrace.feature}</small>
                  </div>
                  <Space>
                    <Tag color={selectedTrace.httpStatus < 400 ? 'green' : 'red'}>
                      HTTP {selectedTrace.httpStatus}
                    </Tag>
                    <Tag color="blue">{selectedTrace.durationMs} ms</Tag>
                  </Space>
                </div>

                <dl className="aiops-kv-grid">
                  <div><dt>Mã tương quan</dt><dd><code>{selectedTrace.traceId}</code></dd></div>
                  <div><dt>Rào chắn</dt><dd><Tag color={selectedTrace.securityDecision === 'BLOCK' ? 'red' : 'default'}>{SECURITY_DECISION_LABEL[selectedTrace.securityDecision] ?? selectedTrace.securityDecision}</Tag></dd></div>
                  <div><dt>Tham chiếu đầu vào</dt><dd>{selectedTrace.inputRef || '—'}</dd></div>
                  <div><dt>Tham chiếu đầu ra</dt><dd>{selectedTrace.outputRef || '—'}</dd></div>
                  <div>
                    <dt>Mô hình</dt>
                    <dd>{selectedTrace.modelCode} ({selectedTrace.modelVersion || 'v1'})</dd>
                  </div>
                  <div>
                    <dt>Tài nguyên</dt>
                    <dd>{selectedTrace.resourceId || '—'}</dd>
                  </div>
                  <div>
                    <dt>Người yêu cầu</dt>
                    <dd>{selectedTrace.userRole}</dd>
                  </div>
                  <div>
                    <dt>Thiết bị suy luận</dt>
                    <dd>{selectedTrace.inferenceDevice}</dd>
                  </div>
                  <div>
                    <dt>Dự phòng</dt>
                    <dd>{selectedTrace.fallbackUsed ? 'Có' : 'Không'}</dd>
                  </div>
                  <div>
                    <dt>Kiểm định đầu ra</dt>
                    <dd>{VALIDATION_STATUS_LABEL[selectedTrace.validationStatus] ?? selectedTrace.validationStatus}</dd>
                  </div>
                </dl>

                <div className="aiops-spans">
                  <h3>Chi tiết từng bước xử lý</h3>
                  {selectedTrace.spans.length === 0 ? (
                    <small>Không có chi tiết span cho lượt chạy này.</small>
                  ) : (
                    selectedTrace.spans.map((sp, i) => {
                      const total = Math.max(1, selectedTrace.durationMs)
                      const pct = Math.max(4, Math.min(100, Math.round((sp.durationMs / total) * 100)))
                      return (
                        <div key={`${sp.name}-${i}`} className="aiops-span-row">
                          <div className="aiops-span-head">
                            <span>{sp.name}</span>
                            <Tag color={['ERROR', 'BLOCKED', 'BLOCK'].includes(sp.status) ? 'red' : 'default'}>{sp.status}</Tag>
                            <strong>{sp.durationMs} ms</strong>
                          </div>
                          {sp.versionId && <div className="aiops-cell-sub">Mã ngữ cảnh Prompt: <code>{sp.versionId}</code></div>}
                          {sp.contentHash && <div className="aiops-cell-sub">Mã băm nội dung: <code>{sp.contentHash}</code></div>}
                          {sp.staleCacheUsed != null && <div className="aiops-cell-sub">Bộ nhớ đệm cũ: {sp.staleCacheUsed ? 'Có' : 'Không'}</div>}
                          <div className="aiops-track">
                            <span
                              className={['ERROR', 'BLOCKED', 'BLOCK'].includes(sp.status) ? 'is-danger' : ''}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            ) : (
              <Empty description="Chọn một Trace bên trái để xem chi tiết." />
            )}
          </section>
        </div>
      )}

      {tab === 'promptLab' && (
        <div className="aiops-stack">
          <PromptManagementWorkspace />
        </div>
      )}

      <Modal
        open={!!configTarget}
        title={`Cấu hình model · ${configTarget?.name ?? ''}`}
        onCancel={() => setConfigTarget(null)}
        onOk={() => void handleSaveConfig()}
        okText="Lưu cấu hình"
        cancelText="Hủy"
        confirmLoading={busyKey.startsWith('config:')}
      >
        <p className="aiops-modal-hint">
          {configTarget?.code === 'checklist-image-vision' ? <>
            Nhiệt độ sinh kết quả (<code>temperature</code>): 0–2. Thời gian chờ (<code>timeoutSec</code>):
            1–{configTarget.source === 'Ollama' ? 90 : 25} giây. Giới hạn token (<code>maxTokens</code>): 1–4096.
            Khi bỏ maxTokens, Ollama tự tính theo số tiêu chí, OpenRouter dùng 4096 token.
          </> : <>Chỉ cho phép các tham số an toàn: <code>temperature</code>, <code>timeoutSec</code>,{' '}
            <code>maxTokens</code>, <code>threshold</code>, <code>blurThreshold</code>,{' '}
            <code>language</code>, <code>sampleRate</code>.</>}
        </p>
        <Input.TextArea
          rows={8}
          value={configDraft}
          onChange={(e) => setConfigDraft(e.target.value)}
          style={{ fontFamily: 'monospace' }}
        />
      </Modal>

    </div>
  )
}
