const MB = 1024 * 1024

// Inspect encoded dimensions before asking the browser to allocate a decoded image.
function dimensions(bytes: DataView): [number, number] {
  if (bytes.byteLength < 24) throw new Error('format')
  const u = (i: number) => bytes.getUint8(i)
  if (u(0) === 137) return [bytes.getUint32(16), bytes.getUint32(20)]
  if (u(0) === 82) {
    const tag = bytes.getUint32(12)
    if (tag === 0x56503858 && bytes.byteLength >= 30) {
      const size = (i: number) =>
        1 + bytes.getUint16(i, true) + 65536 * u(i + 2)
      return [size(24), size(27)]
    }
    if (tag === 0x5650384c && bytes.byteLength >= 25) {
      const bits = bytes.getUint32(21, true)
      return [1 + (bits & 16383), 1 + ((bits >>> 14) & 16383)]
    }
    if (tag === 0x56503820 && bytes.byteLength >= 30)
      return [
        bytes.getUint16(26, true) & 16383,
        bytes.getUint16(28, true) & 16383,
      ]
  } else {
    let i = 2
    while (i + 9 < bytes.byteLength && u(i) === 255) {
      while (i < bytes.byteLength && u(i) === 255) i++
      if (i + 8 >= bytes.byteLength) break
      const marker = u(i++)
      const length = bytes.getUint16(i)
      if (length < 2 || i + length > bytes.byteLength || marker === 0xda) break
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        ![0xc4, 0xc8, 0xcc].includes(marker) &&
        length >= 8
      )
        return [bytes.getUint16(i + 5), bytes.getUint16(i + 3)]
      i += length
    }
  }
  throw new Error('format')
}

export async function normalizePhoto(
  file: File,
  maxMb: number,
  maxPixels?: number,
) {
  if (!file.size || file.size > maxMb * MB) throw new Error('size')
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const matches = (offset: number, ...bytes: number[]) =>
    bytes.every((b, i) => head[offset + i] === b)
  if (
    !matches(0, 255, 216, 255) &&
    !matches(0, 137, 80, 78, 71, 13, 10, 26, 10) &&
    !(matches(0, 82, 73, 70, 70) && matches(8, 87, 69, 66, 80))
  )
    throw new Error('format')
  if (maxPixels) {
    const [width, height] = dimensions(new DataView(await file.arrayBuffer()))
    if (!width || !height || width * height > maxPixels) throw new Error('size')
  }
  const bitmap = await createImageBitmap(file, {
    imageOrientation: 'from-image',
  })
  try {
    if (
      !bitmap.width ||
      !bitmap.height ||
      (maxPixels && bitmap.width * bitmap.height > maxPixels)
    )
      throw new Error('size')
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.92, 0.83, 0.72, 0.6]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', quality),
      )
      if (blob && blob.size <= Math.min(3, maxMb) * MB) return blob
    }
    throw new Error('size')
  } finally {
    bitmap.close()
  }
}
