import { afterEach, expect, it, vi } from 'vitest'
import {
  startOrder,
  restoreOrder,
  rememberOrder,
  forgetOrder,
  cachedOrder,
  ttl,
} from './orderSession'
const id = crypto.randomUUID()
const owner = 'customer'
function setup(type = 'reload') {
  vi.stubGlobal('performance', { getEntriesByType: () => [{ type }] })
  startOrder({ id, owner, at: Date.now() })
}
afterEach(() => {
  vi.unstubAllGlobals()
  sessionStorage.clear()
})
it('only resumes on reload by the same owner', () => {
  setup()
  expect(restoreOrder(owner)?.id).toBe(id)
  expect(restoreOrder('another')).toBeUndefined()
  setup('navigate')
  expect(restoreOrder(owner)).toBeUndefined()
})
it('does not revive a discarded session or overwrite a different one', () => {
  setup()
  rememberOrder(id, { active: 'building' })
  forgetOrder('different')
  expect(restoreOrder(owner)?.active).toBe('building')
  forgetOrder(id)
  rememberOrder(id, { active: 'park' })
  expect(restoreOrder(owner)).toBeUndefined()
})
it('expires after 30 minutes despite late writes', () => {
  setup()
  rememberOrder(id, { at: Date.now() - ttl })
  rememberOrder(id, { at: Date.now() })
  expect(restoreOrder(owner)).toBeUndefined()
  expect(cachedOrder(id)).toBeUndefined()
})
