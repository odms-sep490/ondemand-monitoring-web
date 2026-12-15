import {
  GlobalWorkerOptions,
  getDocument,
  type PDFDocumentProxy,
} from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { fetchAsset } from '../../shared/api/fetchAsset'

GlobalWorkerOptions.workerSrc = workerUrl

export async function openContract(url: string, signal: AbortSignal) {
  const response = await fetchAsset(url, { signal })
  if (!response.ok) throw new Error('Contract download failed')
  const data = await response.arrayBuffer()
  signal.throwIfAborted()
  const assets = new URL(
    import.meta.env.BASE_URL + 'pdf-assets/',
    location.origin,
  )
  const task = getDocument({
    data,
    isEvalSupported: false,
    stopAtErrors: true,
    useSystemFonts: false,
    cMapUrl: new URL('cmaps/', assets).href,
    cMapPacked: true,
    standardFontDataUrl: new URL('standard_fonts/', assets).href,
    wasmUrl: new URL('wasm/', assets).href,
    iccUrl: new URL('iccs/', assets).href,
  })
  const destroy = () => {
    void task.destroy().catch(() => {})
  }
  signal.addEventListener('abort', destroy, { once: true })
  return task.promise
}

async function renderPage(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  signal: AbortSignal,
) {
  if (pageNumber > pdf.numPages) return null
  const page = await pdf.getPage(pageNumber)
  const size = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({
    scale: 1440 / Math.max(size.width, size.height),
  })
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil(viewport.width))
  canvas.height = Math.max(1, Math.ceil(viewport.height))
  try {
    signal.throwIfAborted()
    const render = page.render({ canvas, viewport })
    const cancel = () => render.cancel()
    signal.addEventListener('abort', cancel, { once: true })
    try {
      await render.promise
    } finally {
      signal.removeEventListener('abort', cancel)
    }
    const content = await page.getTextContent()
    const text = content.items
      .flatMap((item) => ('str' in item ? [item.str] : []))
      .join(' ')
      .replace(/\s+/gu, ' ')
      .trim()
    return { canvas, text, width: size.width, height: size.height }
  } finally {
    page.cleanup()
  }
}

export type Change = 'added' | 'removed' | 'changed' | 'same'
export async function comparePage(
  original: PDFDocumentProxy,
  signed: PDFDocumentProxy,
  number: number,
  signal: AbortSignal,
  preview = false,
) {
  const [before, after] = await Promise.all(
    [original, signed].map((pdf) => renderPage(pdf, number, signal)),
  )
  signal.throwIfAborted()
  let kind: Change = 'same'
  if (!before) kind = 'added'
  else if (!after) kind = 'removed'
  else {
    const a = before.canvas,
      b = after.canvas
    const left = a.getContext('2d')!,
      right = b.getContext('2d')!
    if (
      before.width !== after.width ||
      before.height !== after.height ||
      before.text !== after.text
    )
      kind = 'changed'
    const width = Math.min(a.width, b.width),
      height = Math.min(a.height, b.height)
    const x = left.getImageData(0, 0, width, height).data
    const y = right.getImageData(0, 0, width, height).data
    // Shade only the neighbourhood of changed pixels, keeping the original text legible.
    const cell = 12,
      columns = Math.ceil(width / cell)
    const tiles = new Uint8Array(columns * Math.ceil(height / cell))
    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        const i = (row * width + col) * 4
        if (x[i] === y[i] && x[i + 1] === y[i + 1] && x[i + 2] === y[i + 2])
          continue
        kind = 'changed'
        if (!preview) break
        tiles[Math.floor(row / cell) * columns + Math.floor(col / cell)] = 1
      }
      if (!preview && kind === 'changed') break
    }
    if (preview) {
      left.fillStyle = 'rgba(220,38,38,.22)'
      right.fillStyle = 'rgba(245,158,11,.32)'
      tiles.forEach((changed, index) => {
        if (!changed) return
        const col = (index % columns) * cell,
          row = Math.floor(index / columns) * cell
        left.fillRect(col, row, cell, cell)
        right.fillRect(col, row, cell, cell)
      })
    }
  }
  const image = (page: typeof before) =>
    preview && page ? page.canvas.toDataURL('image/png') : undefined
  const result = { kind, before: image(before), after: image(after) }
  for (const page of [before, after]) if (page) page.canvas.width = 0
  return result
}
