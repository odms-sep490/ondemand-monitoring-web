export type ChecklistObjectGroup<
  T extends { objectId?: string | null; objectName?: string | null },
> = {
  key: string
  objectId: string | null
  label: string
  rows: T[]
}

export function groupChecklistsByObject<
  T extends { objectId?: string | null; objectName?: string | null },
>(rows: readonly T[]): {
  groups: ChecklistObjectGroup<T>[]
  hasObjectGroups: boolean
} {
  const groups: ChecklistObjectGroup<T>[] = []
  const indexByKey = new Map<string, number>()

  for (const row of rows) {
    const label = row.objectName?.trim() || ''
    const objectId = row.objectId ?? null
    const key = objectId || label || '__general__'
    const existingIndex = indexByKey.get(key)
    if (existingIndex === undefined) {
      indexByKey.set(key, groups.length)
      groups.push({ key, objectId, label, rows: [row] })
    } else {
      const target = groups[existingIndex]
      if (!target.label && label) target.label = label
      target.rows.push(row)
    }
  }

  const hasObjectGroups = groups.some((group) => group.label.length > 0)
  return { groups, hasObjectGroups }
}
