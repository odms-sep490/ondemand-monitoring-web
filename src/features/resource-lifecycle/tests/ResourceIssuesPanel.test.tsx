import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resourceLifecycleApi } from '../api'
import { ResourceIssuesPanel } from '../components/ResourceIssuesPanel'

describe('ResourceIssuesPanel', () => {
  afterEach(() => vi.restoreAllMocks())

  it('lists declined assignments and failed drone checks', async () => {
    vi.spyOn(resourceLifecycleApi, 'getIssues').mockResolvedValue({
      staffDeclines: [
        {
          assignmentId: 'a-1',
          staffId: 's-1',
          staffName: 'Nguyễn Văn A',
          missionId: 'm-1',
          missionCode: 'MS-001',
          reason: 'Trùng lịch',
          declinedAt: '2026-12-08T02:00:00Z',
        },
      ],
      failedDeviceChecks: [
        {
          checkId: 'c-1',
          phase: 'PRE',
          deviceId: 'drone-1',
          deviceName: 'Drone Beta',
          missionId: 'm-2',
          missionCode: 'MS-002',
          failedChecks: 1,
          totalChecks: 8,
          failedItems: ['Cánh quạt'],
          checkedAt: '2026-12-08T03:00:00Z',
        },
      ],
    })

    render(<ResourceIssuesPanel />)

    expect(await screen.findByText('Trùng lịch')).toBeTruthy()
    expect(screen.getByText('Cánh quạt')).toBeTruthy()
    expect(screen.getByText('Trước bay')).toBeTruthy()
    expect(screen.getByText('Drone Beta × 1')).toBeTruthy()
  })

  it('offers a retry when loading fails', async () => {
    vi.spyOn(resourceLifecycleApi, 'getIssues').mockRejectedValue(new Error('x'))

    render(<ResourceIssuesPanel />)

    expect(await screen.findByText('Thử lại')).toBeTruthy()
  })
})
