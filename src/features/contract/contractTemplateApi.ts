import { apiRequest } from '../../shared/api/httpClient'

export type TemplateDetails = {
  name: string
  description?: string
  changeNote?: string
}
export type TemplateSelection = {
  id: string
  versionNumber: number
  name: string
  description?: string
  activatedAt?: string
}
export type ContractTemplate = TemplateSelection &
  TemplateDetails & {
    version: number
    status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED'
    originalFileName: string
    fileSize: number
    createdAt: string
    createdBy: string
    updatedAt: string
    updatedBy: string
    activatedBy?: string
    archivedBy?: string
    archivedAt?: string
  }

type Download = { url: string; fileName: string; expiresAt: string }
const admin = '/api/admin/contract-templates'
const order = (id: string) =>
  '/api/orders/' + encodeURIComponent(id) + '/contract-template'

async function download(path: string, templateId?: string) {
  const file = await apiRequest<Download>(path, {
    method: 'POST',
    query: { templateId },
  })
  const url = new URL(file.url, window.location.origin)
  if (!['https:', 'http:'].includes(url.protocol))
    throw new Error('Invalid download link')
  const link = document.createElement('a')
  link.href = url.href
  link.download = file.fileName
  link.rel = 'noopener noreferrer'
  link.click()
}

export const contractTemplateApi = {
  list: (signal: AbortSignal) =>
    apiRequest<ContractTemplate[]>(admin, { signal }),
  upload: (details: TemplateDetails, file: File, activate: boolean) => {
    const body = new FormData()
    body.set('file', file)
    body.set('name', details.name.trim())
    body.set('description', details.description?.trim() ?? '')
    body.set('changeNote', details.changeNote?.trim() ?? '')
    body.set('activate', String(activate))
    return apiRequest<ContractTemplate>(admin, { method: 'POST', body })
  },
  edit: (item: ContractTemplate, details: TemplateDetails) =>
    apiRequest<ContractTemplate>(admin + '/' + item.id, {
      method: 'PATCH',
      query: { version: item.version },
      body: details,
    }),
  change: (item: ContractTemplate, action: 'activate' | 'archive') =>
    apiRequest<ContractTemplate>(admin + '/' + item.id + '/' + action, {
      method: 'POST',
      query: { version: item.version },
    }),
  download: (id: string) => download(admin + '/' + id + '/download'),
  current: (id: string, signal: AbortSignal) =>
    apiRequest<TemplateSelection | null>(order(id), { signal }),
  downloadForOrder: (id: string, templateId: string) =>
    download(order(id) + '/download', templateId),
}
