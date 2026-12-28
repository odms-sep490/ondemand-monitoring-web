import React from 'react'
import { createRoot } from 'react-dom/client'
import { setLanguage } from '../../src/shared/i18n'
import { setHttpTransport } from '../../src/shared/api/httpClient'
import {
  getConfig,
  saveConfig,
} from '../../src/features/admin/pages/ServiceConfig/model'
import { api } from '../../src/features/customer/pages/CreateOrder/objects/draft'
import ObjectDraftWizard from '../../src/features/customer/pages/CreateOrder/objects/ObjectDraftWizard'
import { ServicePicker } from '../../src/features/customer/pages/CreateOrder/objectServices/ServicePicker'
import { ordersApi } from '../../src/features/manager/api/ordersApi'
import { ObjectServiceOrder } from '../../src/shared/components/ObjectServiceOrder'
import 'antd/dist/reset.css'
export const root = createRoot(document.querySelector('#root'))
// Browser injection supplies the disposable test identity. Send every request to Spring.
setHttpTransport((url, init) => fetch(url, init))
setLanguage('vi')
const uid = () => crypto.randomUUID()
function box(x, y, d) {
  return {
    type: 'Polygon',
    coordinates: [
      [
        [x, y],
        [x + d, y],
        [x + d, y + d],
        [x, y + d],
        [x, y],
      ],
    ],
  }
}
async function configure(only) {
  const base = await getConfig(new AbortController().signal)
  const next = {
    ...base,
    profiles: base.profiles.map((p) =>
      p.pilot && (!only || p.code === only) ? { ...p, active: true } : p,
    ),
  }
  if (
    base.profiles.some(
      (p) => p.pilot && !p.active && (!only || p.code === only),
    )
  ) {
    const preview = await saveConfig(base, next, null)
    await saveConfig(base, next, preview.previewToken)
  }
  return (await getConfig(new AbortController().signal)).profiles.filter(
    (p) => p.active && p.pilot && !p.blockers.length,
  ).length
}
async function save(single = false, repeat = false) {
  const catalog = await api.catalog()
  const config =
    await import('../../src/features/customer/pages/CreateOrder/objectServices/contract').then(
      (m) => m.loadServiceFeatures(),
    )
  if (!config.draft) throw Error('Draft gate off')
  const id = uid()
  const area = {
    coverageArea: box(106.808, 10.84, 0.002),
    coverageAreaShape: 'POLYGON',
    radiusM: 0,
    address: 'FPT HCM ' + id.slice(0, 8),
  }
  const types = repeat
    ? ['BUILDING', 'BUILDING']
    : single
      ? ['BUILDING']
      : ['BUILDING', 'SPORTS', 'GREEN_SPACE']
  const objects = types.map((typeCode, i) => {
    const type = catalog.types.find((t) => t.code === typeCode)
    return {
      id: uid(),
      typeCode,
      name: ['Alpha', 'Beta', 'Garden'][i],
      description: 'FPT HCM',
      shape: 'POLYGON',
      geometry: box(106.8081 + i * 0.00055, 10.8402, 0.0004),
      answers: Object.fromEntries(
        type.fields
          .filter((b) => b.required)
          .map((b) => [b.fieldCode, { unknown: true, value: null }]),
      ),
      referenceIds: [],
    }
  })
  const initial = await api.save(id, 0, {
    step: 'READY',
    catalogVersion: catalog.version,
    area,
    objects,
    reasons: {},
  })
  const options = await api.serviceOptions(id, initial.version)
  const service = options.services.find((s) => s.code === 'AREA_MONITORING')
  const serviceApplications = objects.map((o, i) => ({
    objectId: o.id,
    applicationId: uid(),
    sourceType: 'CATALOG',
    serviceId: service.id,
    customRequestId: null,
    notes: i === 0 ? 'Cổng chính' : '',
    outputIds: service.outputs.map((p) => p.id),
    checklistAdvice: i === 1,
    outputAdvice: false,
    reason: '',
    purpose: '',
    focusArea: '',
    expectedResult: '',
    focusPoints: [
      {
        id: uid(),
        position: 0,
        longitude: 106.8083 + i * 0.00055,
        latitude: 10.8404,
        description: 'Gate ' + i,
      },
    ],
    referenceIds: [],
  }))
  const body = {
    ...initial.body,
    step: 'SERVICES_READY',
    schemaVersion: 2,
    serviceConfigVersion: options.serviceConfigVersion,
    serviceApplications,
    customServiceRequests: [],
    pairReasons: [],
  }
  const result = await api.validateServices(initial, body)
  if (!result.valid) throw Error(JSON.stringify(result.blockingIssues))
  return (await api.save(id, initial.version, body)).id
}
async function review(id, lang, enabled) {
  setLanguage(lang)
  const flags =
    await import('../../src/features/customer/pages/CreateOrder/objectServices/contract').then(
      (m) => m.loadServiceFeatures(),
    )
  if (!flags.review || flags.submit) throw Error('Unexpected feature gates')
  const order = await ordersApi.getOrder(id)
  const row = (await ordersApi.getManaged()).find((o) => o.id === id)
  if (
    !order.managerReview ||
    row?.serviceSummary?.serviceApplicationCount !== 3 ||
    !row.managerReview.advice
  )
    throw Error('Inconsistent manager summary')
  root.render(
    <ObjectServiceOrder
      order={enabled ? order : { ...order, managerReview: undefined }}
      manager
    />,
  )
}
// Exercise edits against an in-memory copy after reloading the real persisted draft.
function PickerProbe({ saved }) {
  const [body, setBody] = React.useState({ ...saved.body, step: 'SERVICES' })
  return (
    <ServicePicker
      saved={saved}
      body={body}
      change={setBody}
      tr={(vi) => vi}
      busy={false}
      failed={false}
      types={{}}
      onApplied={setBody}
    />
  )
}
if (location.search === '?customer')
  root.render(<ObjectDraftWizard legacy={() => {}} />)
window.p312 = {
  async picker(id) {
    const saved = await api.get(id)
    root.render(
      <main className="cus-page co-page od-wizard">
        <PickerProbe key={id} saved={saved} />
      </main>,
    )
  },
  renderFixture(order, lang) {
    setLanguage(lang)
    root.render(<ObjectServiceOrder order={order} manager />)
  },
  configure,
  save,
  review,
  reopen: async (id) => (await api.get(id)).body.serviceApplications.length,
}
