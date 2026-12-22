import type { BodyV2, Item } from '../objects/draft'
import { removeSelection } from './selection'
export function allocations(body: BodyV2, items: Item[]) {
  const old = new Map(body.objects.map((i) => [i.id, i]))
  const next = new Set(items.map((i) => i.id))
  return body.serviceApplications
    .filter((a) => !next.has(a.objectId))
    .map((app) => {
      const parent = old.get(app.objectId)!
      const targets = items.filter(
        (i) =>
          !old.has(i.id) &&
          (i.splitFrom === parent.id ||
            (i.typeCode === 'WHOLE_AREA') !==
              (parent.typeCode === 'WHOLE_AREA')),
      )
      return { parent, app, targets }
    })
}

export function allocate(
  body: BodyV2,
  items: Item[],
  decisions: Record<string, string>,
): BodyV2 {
  let next: BodyV2 = { ...body, step: 'OBJECTS', objects: items }
  for (const { app, targets } of allocations(body, items)) {
    const id = app.applicationId
    const dest = decisions[id]
    if (!targets.length || dest === 'remove') {
      next = removeSelection(next, id)
      continue
    }
    if (!targets.some((t) => t.id === dest))
      throw new Error('Invalid allocation')
    next = {
      ...next,
      serviceApplications: next.serviceApplications.map((a) =>
        a.applicationId === id ? { ...a, objectId: dest, reason: '' } : a,
      ),
      pairReasons: next.pairReasons.filter((p) => p.a !== id && p.b !== id),
    }
  }
  return next
}
