export type ObjectNamedRow = {
  objectId?: string | null
  objectName?: string | null
}

/** Group items by monitoring object while preserving order; falls back to a single ungrouped bucket when unnamed. */
export function groupDeliveryObjects<T extends ObjectNamedRow>(
  items: T[],
  otherLabel: string,
): Array<{ key: string; objectName: string | null; items: T[] }> {
  const hasNamedObjects = items.some((item) => Boolean(item.objectName?.trim()))
  if (!hasNamedObjects) {
    return [{ key: 'default', objectName: null, items }]
  }
  const order: string[] = []
  const byKey = new Map<
    string,
    { key: string; objectName: string; items: T[] }
  >()
  for (const item of items) {
    const label = item.objectName?.trim() || otherLabel
    const key = item.objectId?.trim() || `name:${label}`
    let bucket = byKey.get(key)
    if (!bucket) {
      bucket = { key, objectName: label, items: [] }
      byKey.set(key, bucket)
      order.push(key)
    }
    bucket.items.push(item)
  }
  return order.map((key) => byKey.get(key)!)
}
