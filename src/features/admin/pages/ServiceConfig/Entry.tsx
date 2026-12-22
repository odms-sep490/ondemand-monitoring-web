import { lazy, Suspense, useEffect, useState } from 'react'
import { Button } from 'antd'
import { env } from '../../../../config/env'
import { useLanguage } from '../../../../shared/i18n'
import { loadServiceFeatures } from '../../../customer/pages/CreateOrder/objectServices/contract'
import { loadChecklistFeatures } from '../../../customer/pages/CreateOrder/objectChecklists/contract'
const ChecklistProposals = lazy(() => import('./ChecklistProposals'))
const Editor = lazy(() => import('./Editor'))
export function useServiceAdmin() {
  const [enabled, setEnabled] = useState(false)
  useEffect(() => {
    if (!env.objectsAdminEnabled || !env.objectServicesAdminEnabled) return
    let current = true
    void loadServiceFeatures().then((flags) => {
      if (current) setEnabled(flags.admin)
    })
    return () => {
      current = false
    }
  }, [])
  return enabled
}
export function ConfigDialog({
  source,
  onClose,
}: {
  source?: string
  onClose: () => void
}) {
  return (
    <Suspense fallback={<span role="status">…</span>}>
      <Editor source={source} onClose={onClose} />
    </Suspense>
  )
}
export function ServiceConfigEntry() {
  const enabled = useServiceAdmin()
  const { lang } = useLanguage()
  const [open, setOpen] = useState(false)
  const [available, setAvailable] = useState(false)
  const [review, setReview] = useState(false)
  useEffect(() => {
    if (!enabled) return
    let current = true
    void loadChecklistFeatures().then((flags) => {
      if (current) setAvailable(flags.enabled)
    })
    return () => {
      current = false
    }
  }, [enabled])
  if (!enabled) return null
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        {lang === 'vi' ? 'Dịch vụ theo đối tượng' : 'Services by object'}
      </Button>
      {open && <ConfigDialog onClose={() => setOpen(false)} />}
      {available && (
        <Button onClick={() => setReview(true)}>
          {lang === 'vi' ? 'Đối chiếu checklist' : 'Compare checklists'}
        </Button>
      )}
      {available && review && (
        <Suspense fallback={<span role="status">…</span>}>
          <ChecklistProposals onClose={() => setReview(false)} />
        </Suspense>
      )}
    </>
  )
}
