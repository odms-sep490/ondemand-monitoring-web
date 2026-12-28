import { apiRequest } from './httpClient'

const MiB = 1024 * 1024
const chunk = MiB / 2
const types: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}
export type OrderFile = {
  id: string
  metadata: { filename: string; mime: string; size: number; sha256: string }
  state: 'UPLOADING' | 'VERIFYING' | 'READY'
  parts: number[]
}

export function fileType(file: File) {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  const mime = Object.hasOwn(types, ext) ? types[ext] : undefined
  if (
    !mime ||
    file.name.lastIndexOf('.') < 1 ||
    file.name.length > 180 ||
    (file.type && file.type !== mime) ||
    !file.size ||
    file.size > (mime.startsWith('image/') ? 10 : 20) * MiB
  )
    return null
  return mime
}

export async function uploadOrderFile(
  path: string,
  file: File,
  signal: AbortSignal,
  progress: (percent: number) => void,
) {
  const mime = fileType(file)
  if (!mime) throw new Error('INVALID_FILE')
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  const sha256 = Array.from(new Uint8Array(digest), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
  const options = { method: 'POST' as const, signal, timeoutMs: 60000 }
  signal.throwIfAborted()
  const receipt = await apiRequest<OrderFile>(path, {
    ...options,
    body: { filename: file.name, mime, size: file.size, sha256 },
  })
  if (receipt.state === 'READY') return receipt
  const url = path + '/' + receipt.id
  for (let i = 0; i * chunk < file.size; i++) {
    signal.throwIfAborted()
    if (!receipt.parts.includes(i)) {
      const body = new FormData()
      body.append('file', file.slice(i * chunk, (i + 1) * chunk), 'part')
      await apiRequest<void>(url + '/parts/' + i, { ...options, body })
    }
    progress(Math.min(99, Math.floor((100 * (i + 1) * chunk) / file.size)))
  }
  signal.throwIfAborted()
  return apiRequest<OrderFile>(url + '/complete', options)
}
