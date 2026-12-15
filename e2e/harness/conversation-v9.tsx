import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { OrderConversation } from '../../src/features/customer/pages/CreateOrder/components/OrderConversation'
import { createDefaultForm } from '../../src/features/customer/lib/createOrder/draftStorage'
import type { FormState } from '../../src/features/customer/lib/createOrder/types'

function ConversationHarness() {
  const [form, setForm] = useState<FormState>(() => ({
    ...createDefaultForm(),
    serviceId: 'svc-build',
    flightPurpose: 'CONSTRUCTION_MONITORING',
    description: 'Quay toàn cảnh tòa nhà, kiểm tra mái và ghi nhận tiến độ thi công.',
  }))
  const [videos, setVideos] = useState(0)
  return <>
    <output data-testid="draft">{JSON.stringify(form)}</output>
    <output data-testid="video-count">{videos}</output>
    <OrderConversation
      form={form}
      setForm={setForm}
      services={[{ id: 'svc-build', name: 'Giám sát công trình', isActive: true }]}
      deliverables={[]}
      preferredTimes={[]}
      stepValidity={{ 1: true }}
      serializeChecklist={() => []}
      checklistValid={false}
      checklistActions={{ checklistSetVideos: count => { setVideos(count); return 1 } }}
      mediaTotals={{ images: 0, videos }}
      onApply={() => {}}
      onOpenStep={() => {}}
      serviceSelectionStep
    />
  </>
}

createRoot(document.getElementById('root')!).render(<ConversationHarness />)
