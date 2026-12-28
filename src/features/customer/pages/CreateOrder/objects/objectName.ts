import type { Item } from './draft'

export function nextObjectName(label: string, objects: Pick<Item, 'name'>[]) {
  const used = new Set(objects.map((o) => o.name.trim().toLowerCase()))
  const base = label.trim()
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? '' : ' ' + n
    const candidate =
      base
        .slice(0, 150 - suffix.length)
        .replace(/[\uD800-\uDBFF]$/, '')
        .trimEnd() + suffix
    if (!used.has(candidate.toLowerCase())) return candidate
  }
}
