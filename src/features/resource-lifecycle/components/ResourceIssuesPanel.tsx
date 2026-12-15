import { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Card, Table, Tag } from 'antd'
import { resourceLifecycleApi } from '../api'
import type {
  DeviceReplacementRequestResponse,
  FailedDeviceCheckResponse,
  ResourceIssuesResponse,
  StaffDeclineResponse,
} from '../types'

const PAGINATION = { pageSize: 5, hideOnSinglePage: true, size: 'small' } as const

const REPLACEMENT_STATE = {
  PENDING: { label: 'Chờ đổi', color: 'gold' },
  REPLACED: { label: 'Đã đổi', color: 'green' },
  CLOSED: { label: 'Đã đóng', color: 'default' },
} as const

function formatTime(value: string | null): string {
  return value
    ? new Date(value).toLocaleString('vi-VN', {
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : '—'
}

/** "Name × count" chips, most frequent first. */
function Tally({ names }: { names: string[] }) {
  const counts = new Map<string, number>()
  names.forEach((name) => counts.set(name, (counts.get(name) ?? 0) + 1))
  return (
    <div style={{ marginBottom: 12 }}>
      {[...counts]
        .sort((a, b) => b[1] - a[1])
        .map(([name, count]) => (
          <Tag key={name} color="red">
            {name} × {count}
          </Tag>
        ))}
    </div>
  )
}

export function ResourceIssuesPanel() {
  const [data, setData] = useState<ResourceIssuesResponse | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async (signal?: AbortSignal) => {
    setFailed(false)
    try {
      const result = await resourceLifecycleApi.getIssues(signal)
      if (!signal?.aborted) setData(result)
    } catch {
      if (!signal?.aborted) setFailed(true)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  if (failed) {
    return (
      <Alert
        type="error"
        showIcon
        message="Không tải được danh sách theo dõi nhân sự và thiết bị."
        action={
          <Button size="small" onClick={() => void load()}>
            Thử lại
          </Button>
        }
      />
    )
  }

  const declines = data?.staffDeclines ?? []
  const checks = data?.failedDeviceChecks ?? []
  const replacements = data?.deviceReplacementRequests ?? []
  const droneName = (row: { deviceName: string | null }) =>
    row.deviceName ?? 'Không rõ drone'

  return (
    <div className="rl-charts-grid">
      <Card
        className="rl-chart-card"
        title={`Nhân viên từ chối nhiệm vụ (${declines.length})`}
      >
        <Tally names={declines.map((row) => row.staffName)} />
        <Table<StaffDeclineResponse>
          size="small"
          rowKey="assignmentId"
          loading={!data}
          dataSource={declines}
          pagination={PAGINATION}
          scroll={{ x: 'max-content' }}
          locale={{ emptyText: 'Chưa có nhân viên nào từ chối' }}
          columns={[
            { title: 'Nhân viên', dataIndex: 'staffName' },
            {
              title: 'Nhiệm vụ',
              render: (_, row) => row.missionCode ?? '—',
            },
            { title: 'Lý do', render: (_, row) => row.reason || '—' },
            { title: 'Thời gian', render: (_, row) => formatTime(row.declinedAt) },
          ]}
        />
      </Card>

      <Card
        className="rl-chart-card"
        title={`Drone kiểm tra không đạt (${checks.length})`}
      >
        <Tally names={checks.map(droneName)} />
        <Table<FailedDeviceCheckResponse>
          size="small"
          rowKey="checkId"
          loading={!data}
          dataSource={checks}
          pagination={PAGINATION}
          scroll={{ x: 'max-content' }}
          locale={{ emptyText: 'Chưa có lượt kiểm tra không đạt' }}
          columns={[
            { title: 'Drone', render: (_, row) => droneName(row) },
            {
              title: 'Nhiệm vụ',
              render: (_, row) => row.missionCode ?? '—',
            },
            {
              title: 'Đợt',
              render: (_, row) => (row.phase === 'PRE' ? 'Trước bay' : 'Sau bay'),
            },
            {
              title: 'Hạng mục không đạt',
              render: (_, row) =>
                row.failedItems.join(', ') ||
                `${row.failedChecks}/${row.totalChecks}`,
            },
            { title: 'Thời gian', render: (_, row) => formatTime(row.checkedAt) },
          ]}
        />
      </Card>

      <Card
        className="rl-chart-card"
        style={{ gridColumn: '1 / -1' }}
        title={`Yêu cầu đổi thiết bị (${replacements.length})`}
      >
        <Tally names={replacements.map(droneName)} />
        <Table<DeviceReplacementRequestResponse>
          size="small"
          rowKey="assignmentId"
          loading={!data}
          dataSource={replacements}
          pagination={PAGINATION}
          scroll={{ x: 'max-content' }}
          locale={{ emptyText: 'Chưa có yêu cầu đổi thiết bị' }}
          columns={[
            { title: 'Thiết bị', render: (_, row) => droneName(row) },
            {
              title: 'Nhiệm vụ',
              render: (_, row) => row.missionCode ?? '—',
            },
            {
              title: 'Người yêu cầu',
              render: (_, row) => row.requestedByName ?? '—',
            },
            {
              title: 'Lý do',
              render: (_, row) => (
                <div style={{ maxWidth: 360, whiteSpace: 'normal' }}>
                  {row.reason || '—'}
                </div>
              ),
            },
            {
              title: 'Trạng thái',
              render: (_, row) => (
                <>
                  <Tag color={REPLACEMENT_STATE[row.state].color}>
                    {REPLACEMENT_STATE[row.state].label}
                  </Tag>
                  {row.replacementDeviceName && `→ ${row.replacementDeviceName}`}
                </>
              ),
            },
            { title: 'Thời gian', render: (_, row) => formatTime(row.requestedAt) },
          ]}
        />
      </Card>
    </div>
  )
}
