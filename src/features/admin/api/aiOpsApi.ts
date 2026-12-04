import { apiRequest } from '../../../shared/api/httpClient'

export type AiOpsTab =
  | 'overview'
  | 'models'
  | 'tracing'
  | 'promptLab'

export type AiModelView = {
  id: string
  code: string
  name: string
  version: string
  modelType: string
  capability: string
  source: string
  license: string
  checksumSha256: string
  runtime: string
  device: string
  endpoint: string
  modelSize: string
  status: 'HEALTHY' | 'DEGRADED' | 'OFFLINE' | 'IDLE' | 'LOADING' | 'DISABLED' | string
  enabled: boolean
  config: Record<string, unknown>
  lastEvaluatedAt: string | null
  updatedAt: string | null
}

export type ServiceHealthView = {
  code: string
  name: string
  endpoint: string
  status: string
  latencyMs: number
  detail: string
  loadedModels: string[]
  checkedAt: string
}

export type SystemResourceView = {
  cpuUsagePercent: number
  memoryUsagePercent: number
  memoryUsedMb: number
  memoryTotalMb: number
  jvmHeapUsedMb: number
  jvmHeapMaxMb: number
  availableProcessors: number
  osName: string
}

export type DailyVolumePoint = {
  day: string
  requests: number
  errors: number
}

export type TraceSpan = {
  name: string
  durationMs: number
  status: string
  versionId?: string | null
  contentHash?: string | null
  staleCacheUsed?: boolean | null
}

export type AiTraceView = {
  id: string
  traceId: string
  userId: string
  userRole: string
  modelCode: string
  modelVersion: string
  promptVersion: string
  feature: string
  resourceId: string
  inputRef: string
  outputRef: string
  durationMs: number
  httpStatus: number
  inferenceDevice: string
  fallbackUsed: boolean
  validationStatus: string
  securityDecision: string
  humanReviewStatus: string
  spans: TraceSpan[]
  createdAt: string
}

export type AiOverviewView = {
  totalModels: number
  activeModels: number
  degradedModels: number
  requestsToday: number
  successRatePercent: number
  p95LatencyMs: number
  volumeSeries: DailyVolumePoint[]
  models: AiModelView[]
  resources: SystemResourceView
  generatedAt: string
}

const BASE = '/api/admin/ai-ops'

export type ChecklistVisionResult = {
  findings: Array<{ code: string; verdict: string; observation: string; label: string }>
}

export const aiOpsApi = {
  runChecklistVision: (image: File, promptVersionId: string, criteria: string[], language: string) => {
    const body = new FormData()
    body.append('image', image)
    body.append('promptVersionId', promptVersionId)
    body.append('criteria', JSON.stringify(criteria))
    body.append('language', language)
    return apiRequest<ChecklistVisionResult>(`${BASE}/checklist-vision/playground`, { method: 'POST', body })
  },
  getOverview: (signal?: AbortSignal) =>
    apiRequest<AiOverviewView>(`${BASE}/overview`, { signal }),
  listModels: (signal?: AbortSignal) =>
    apiRequest<AiModelView[]>(`${BASE}/models`, { signal }),
  toggleModel: (code: string, enabled: boolean) =>
    apiRequest<AiModelView>(`${BASE}/models/${encodeURIComponent(code)}/toggle`, {
      method: 'PATCH',
      body: { enabled },
    }),
  updateModelConfig: (code: string, config: Record<string, unknown>) =>
    apiRequest<AiModelView>(`${BASE}/models/${encodeURIComponent(code)}/config`, {
      method: 'PATCH',
      body: { config },
    }),
  probeModel: (code: string) =>
    apiRequest<ServiceHealthView>(
      `${BASE}/models/${encodeURIComponent(code)}/probe`,
      { method: 'POST' },
    ),
  listTraces: (limit = 80, signal?: AbortSignal) =>
    apiRequest<AiTraceView[]>(`${BASE}/traces?limit=${limit}`, { signal }),
  getTrace: (traceId: string) =>
    apiRequest<AiTraceView>(`${BASE}/traces/${encodeURIComponent(traceId)}`),
}
