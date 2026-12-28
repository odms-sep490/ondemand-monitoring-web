import '@ant-design/v5-patch-for-react-19'
import React from 'react'
import { root } from '../phase3/live'
import { ChecklistRuleEditor } from '../../src/features/admin/pages/ServiceConfig/ChecklistRuleEditor'
import { ChecklistWorkspace } from '../../src/features/customer/pages/CreateOrder/objectChecklists/ChecklistWorkspace'
import { ManagerChecklistReview } from '../../src/shared/components/ManagerChecklistReview'
import { apiRequest } from '../../src/shared/api/httpClient'
import { ordersApi } from '../../src/features/manager/api/ordersApi'

window.p418 = {
  admin: () =>
    root.render(
      <ChecklistRuleEditor
        profileId="00000000-0000-4000-8000-000000000001"
        code="GEN01"
        revision={1}
        typeCode="BUILDING"
        typeName="Công trình"
        video={false}
        deferred={false}
      />,
    ),
  customer: (id, version) =>
    root.render(
      <ChecklistWorkspace
        launch={{ id, version }}
        tr={(vi) => vi}
        exit={() => {}}
      />,
    ),
  manager: async ({ orderId, scopeId }) => {
    const detail = await ordersApi.getOrder(orderId)
    // OBJECT_SERVICES keeps the legacy list empty. The review endpoint owns V3 tasks.
    if (
      detail.scopeRevisionId !== scopeId ||
      detail.serviceModel !== 'OBJECT_SERVICES' ||
      detail.serviceSummary?.serviceApplicationCount !== 2 ||
      detail.checklistItems?.length !== 0
    )
      throw Error('Order detail did not preserve the two-object snapshot')
    root.render(<ManagerChecklistReview order={orderId} scope={scopeId} />)
  },
  snapshot: async (id) => {
    const path = '/api/order-drafts/' + id + '/checklists/'
    const draft = await apiRequest(path + 'draft')
    if (draft.body.preview.tasks.length !== 2) throw Error('Expected two tasks')
    const body = { version: draft.version, operationId: crypto.randomUUID() }
    return apiRequest(path + 'sandbox-snapshots', { method: 'POST', body })
  },
}
