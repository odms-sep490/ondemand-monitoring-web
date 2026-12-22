import type { BodyV2, Tr } from '../objects/draft'
import { coversPoint } from './pointCoverage'
import type { Application, ServiceOptions, CustomRequest } from './contract'

export function serviceTitle(
  a: Application,
  body: BodyV2,
  services: ServiceOptions['services'],
  tr: Tr,
) {
  if (a.serviceId) {
    const s = services.find((x) => x.id === a.serviceId)
    return s
      ? tr(s.nameVi, s.nameEn)
      : tr('Dịch vụ ngừng cung cấp', 'Unavailable service')
  }
  return (
    body.customServiceRequests
      .find((r) => r.requestId === a.customRequestId)
      ?.name.trim() ||
    tr('Dịch vụ riêng chưa đặt tên', 'Untitled custom service')
  )
}

export function normalizeSearch(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .trim()
}

export function choose(
  body: BodyV2,
  objectId: string,
  serviceId: string | CustomRequest,
  options: ServiceOptions,
): BodyV2 {
  // Replace atomically so preview, cancel and undo see one change.
  const current = body.serviceApplications.filter(
    (a) => a.objectId === objectId,
  )
  if (options.limits.perObject === 1 && current.length) {
    if (current.length > 1) return body
    const [prior] = current
    if (
      typeof serviceId === 'string'
        ? prior.serviceId === serviceId
        : prior.customRequestId === serviceId.requestId
    )
      return body
    body = removeSelection(body, prior.applicationId)
  }
  const application: Application = {
    applicationId: crypto.randomUUID(),
    objectId,
    ...(typeof serviceId === 'string'
      ? { serviceId, sourceType: 'CATALOG' as const, customRequestId: null }
      : {
          serviceId: null,
          sourceType: 'CUSTOM' as const,
          customRequestId: serviceId.requestId,
        }),
    reason: '',
    purpose: '',
    focusArea: '',
    expectedResult: '',
    notes: '',
    outputIds: [],
    focusPoints: [],
    referenceIds: [],
    checklistAdvice: typeof serviceId === 'string' && options.checklistAdvice,
    outputAdvice: typeof serviceId === 'string' && options.outputAdvice,
  }
  return {
    ...body,
    customServiceRequests:
      typeof serviceId === 'string' ||
      body.customServiceRequests.some(
        (r) => r.requestId === serviceId.requestId,
      )
        ? body.customServiceRequests
        : [...body.customServiceRequests, serviceId],
    serviceApplications: [...body.serviceApplications, application],
  }
}

export function removeSelection(body: BodyV2, id: string): BodyV2 {
  const removed = body.serviceApplications.find((a) => a.applicationId === id)
  const remaining = body.serviceApplications.filter(
    (a) => a.applicationId !== id,
  )
  return {
    ...body,
    serviceApplications: remaining,
    customServiceRequests: body.customServiceRequests.filter(
      (r) =>
        r.requestId !== removed?.customRequestId ||
        remaining.some((a) => a.customRequestId === r.requestId),
    ),
    pairReasons: body.pairReasons.filter((r) => r.a !== id && r.b !== id),
  }
}

export function separate(
  body: BodyV2,
  app: Application,
  request: CustomRequest,
): BodyV2 {
  const copy = {
    ...request,
    sourceRequestId: request.requestId,
    requestId: crypto.randomUUID(),
  }
  return {
    ...body,
    customServiceRequests: [...body.customServiceRequests, copy],
    serviceApplications: body.serviceApplications.map((a) =>
      a.applicationId === app.applicationId && a.sourceType === 'CUSTOM'
        ? {
            ...a,
            applicationId: crypto.randomUUID(),
            customRequestId: copy.requestId,
          }
        : a,
    ),
  }
}

export function requestKey(r: CustomRequest) {
  return JSON.stringify(
    [r.name, r.description].map((v) =>
      (v ?? '').normalize().toLowerCase().trim().replace(/\s+/g, ' '),
    ),
  )
}

export function photoUsage(body: BodyV2) {
  const objects = new Map(
    body.objects.map((o) => [o.id, new Set(o.referenceIds ?? [])]),
  )
  for (const app of body.serviceApplications) {
    const shared = body.customServiceRequests.find(
      (r) => r.requestId === app.customRequestId,
    )
    for (const file of [...app.referenceIds, ...(shared?.referenceIds ?? [])])
      objects.get(app.objectId)?.add(file)
  }
  return {
    objects,
    all: new Set([...objects.values()].flatMap((ids) => [...ids])),
  }
}

export function selectionRows(body: BodyV2, options: ServiceOptions) {
  const { perObject, perOrder, warningPercent } = options.limits
  const near = (count: number, max: number) =>
    count >= Math.max(1, Math.floor((max * warningPercent) / 100))
  const total = body.serviceApplications.length
  return body.objects.map((item) => {
    const apps = body.serviceApplications.filter((a) => a.objectId === item.id)
    const byService = new Map(apps.map((a) => [a.serviceId, a]))
    const choices = (options.byType[item.typeCode] ?? []).flatMap((link) => {
      const service = options.services.find((s) => s.id === link.serviceId)
      if (!service || link.compatibility === 'NOT_SUPPORTED') return []
      const block =
        options.limits.perObject === 1
          ? undefined
          : options.rules.find(
              (r) =>
                r.action === 'BLOCK' &&
                ((r.a === service.id && byService.has(r.b)) ||
                  (r.b === service.id && byService.has(r.a))),
            )
      return [{ service, link, block, app: byService.get(service.id) }]
    })
    const pairs = options.rules.flatMap((rule) => {
      const left = byService.get(rule.a),
        right = byService.get(rule.b)
      if (!left || !right) return []
      const [a, b] = [left.applicationId, right.applicationId].sort()
      const reason =
        body.pairReasons.find((r) => r.a === a && r.b === b)?.reason ?? ''
      return [{ rule, a, b, reason, objectId: item.id }]
    })
    const missing = apps.filter(
      (a) => a.sourceType === 'CATALOG' && !choices.some((c) => c.app === a),
    )
    const custom = apps.filter((a) => a.sourceType === 'CUSTOM')
    const keys = new Set<string>()
    const invalid =
      apps.some((a) =>
        a.focusPoints.some(
          (p) => !coversPoint(item.geometry ?? body.area.coverageArea, p),
        ),
      ) ||
      (!options.allowCustom && custom.length > 0) ||
      apps.some(
        (a) =>
          (a.outputAdvice && !options.outputAdvice) ||
          (a.checklistAdvice && !options.checklistAdvice),
      ) ||
      custom.length > options.limits.customPerObject ||
      custom.some((a) => {
        const req = body.customServiceRequests.find(
          (r) => r.requestId === a.customRequestId,
        )
        if (
          !req ||
          (req.name ?? '').trim().length < 5 ||
          (req.description ?? '').trim().length < 20 ||
          (!a.outputAdvice && !a.outputIds.length) ||
          keys.has(requestKey(req))
        )
          return true
        keys.add(requestKey(req))
        return false
      }) ||
      apps.some((a) =>
        a.outputIds.some(
          (id) =>
            !(
              a.serviceId
                ? choices.find((c) => c.app === a)?.service.outputs
                : options.customOutputs
            )?.some((o) => o.id === id),
        ),
      ) ||
      missing.length > 0 ||
      apps.length > perObject ||
      choices.some(
        (c) =>
          c.app &&
          c.link.compatibility === 'REVIEW_REQUIRED' &&
          (c.app.reason ?? '').trim().length < 10,
      ) ||
      pairs.some(
        (p) =>
          p.rule.action === 'BLOCK' ||
          (p.rule.action === 'REQUIRE_REASON' && p.reason.trim().length < 10),
      )
    const status: 'empty' | 'attention' | 'done' = !apps.length
      ? 'empty'
      : invalid
        ? 'attention'
        : 'done'
    return {
      item,
      apps,
      choices,
      pairs,
      missing,
      status,
      full: apps.length >= perObject || total >= perOrder,
      near:
        near(apps.length, perObject) ||
        near(total, perOrder) ||
        near(custom.length, options.limits.customPerObject) ||
        near(body.customServiceRequests.length, options.limits.customPerOrder),
    }
  })
}
