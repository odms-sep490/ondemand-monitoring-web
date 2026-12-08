import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchAsset } from './fetchAsset'
import { authenticatedFetch } from '../../features/auth/api/authApi'

vi.mock('../../config/env', () => ({ env: { apiBaseUrl: 'http://localhost:8080' } }))
vi.mock('../../features/auth/api/authApi', () => ({ authenticatedFetch: vi.fn() }))

beforeEach(() => { vi.clearAllMocks() })

describe('document download authentication', () => {
  it.each(['http://localhost:8080/api/contracts/document', '/api/permits/document'])(
    'uses refresh-aware authentication for backend document %s', async url => {
      vi.mocked(authenticatedFetch).mockResolvedValue(new Response('pdf'))
      await fetchAsset(url)
      expect(authenticatedFetch).toHaveBeenCalledWith(
        expect.stringMatching(/^http:\/\/localhost:8080\/api\//), {},
      )
    },
  )

  it('never attaches session credentials to a signed external storage URL', async () => {
    const fetcher = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('pdf'))
    try {
      await fetchAsset('https://bucket.example/api/file?signature=abc', {
        headers: { Authorization: 'Bearer must-not-leak' },
      })
      expect(authenticatedFetch).not.toHaveBeenCalled()
      expect(fetcher).toHaveBeenCalledWith('https://bucket.example/api/file?signature=abc', {
        credentials: 'omit', headers: expect.any(Headers),
      })
      expect(new Headers(fetcher.mock.calls[0][1]?.headers).has('Authorization')).toBe(false)
    } finally { fetcher.mockRestore() }
  })
})
