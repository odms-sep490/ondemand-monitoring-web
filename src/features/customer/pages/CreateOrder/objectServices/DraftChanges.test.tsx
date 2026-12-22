import { afterEach, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import * as http from '../../../../../shared/api/httpClient'
import { applyChange, ChangeSummary, type Impact } from './DraftChanges'

const delta = { kept: 1, changed: 0, added: 0, removed: 0 }
const info: Impact = {
  canApply: true,
  version: 6,
  operationType: 'RESTORE',
  confirmation: 'bound-to-preview',
  baseVersion: 2,
  expiresAt: '2026-12-20T10:00:00Z',
  editedSince: true,
  replacing: false,
  targets: ['Alpha'],
  objects: delta,
  applications: delta,
  photos: delta,
  points: delta,
  requests: delta,
  photoLinksRemoved: 1,
  reasonsRemoved: 0,
  outputLinksRemoved: 0,
  totalPhotos: 1,
  totalApplications: 1,
  edits: [
    {
      objectName: 'Alpha',
      field: 'notes',
      before: 'New note',
      after: 'Original note',
    },
  ],
  validation: {
    valid: true,
    objectCount: 1,
    completedObjectCount: 1,
    serviceApplicationCount: 1,
    customRequestCount: 0,
    managerReviewCount: 0,
    blockingIssues: [],
    warnings: [],
  },
}
afterEach(() => vi.restoreAllMocks())
it('summarizes only affected rows when removing a service', () => {
  render(
    <ChangeSummary
      info={{
        ...info,
        operationType: 'REMOVE_SERVICE',
        applications: { ...delta, removed: 1 },
        edits: [],
        editedSince: false,
        photoLinksRemoved: 0,
      }}
      tr={(vi) => vi}
    />,
  )
  expect(screen.getByText('Gỡ 1')).toBeInTheDocument()
  expect(screen.queryByText('Điểm quan tâm')).toBeNull()
  expect(screen.queryByRole('table')).toBeNull()
})
it('compares changed notes and flags edits after the recovery point', () => {
  render(<ChangeSummary info={info} tr={(vi) => vi} />)
  expect(screen.getByText(/Bạn đã sửa tiếp/)).toBeInTheDocument()
  expect(screen.getByText('New note').tagName).toBe('DEL')
  expect(screen.getByText(/Original note/)).toBeInTheDocument()
})
it('reuses the operation id after a lost response and never sends a recovery body', async () => {
  const send = vi
    .spyOn(http, 'apiRequest')
    .mockRejectedValueOnce(
      new http.ApiError('offline', { method: 'POST', path: 'x' }),
    )
    .mockResolvedValueOnce({ version: 7 })
  await expect(applyChange('draft', info)).resolves.toEqual({ version: 7 })
  expect(send.mock.calls[1]).toEqual(send.mock.calls[0])
  const data = send.mock.calls[0][1]?.body
  expect(data).toMatchObject({
    version: 6,
    operation: 'RESTORE',
    confirmation: info.confirmation,
    operationId: expect.any(String),
  })
  expect(JSON.parse(JSON.stringify(data))).not.toHaveProperty('body')
})
it('does not retry a version conflict', async () => {
  const send = vi
    .spyOn(http, 'apiRequest')
    .mockRejectedValue(
      new http.ApiError('stale', { method: 'POST', path: 'x', status: 409 }),
    )
  await expect(applyChange('draft', info)).rejects.toThrow('stale')
  expect(send).toHaveBeenCalledTimes(1)
})
