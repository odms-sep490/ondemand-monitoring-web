import { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Tabs, Typography } from 'antd'
import { resourceLifecycleApi } from './api'
import { resourceLifecycleMessages } from './messages'
import { useI18n } from '../../shared/i18n'
import { OverviewTab } from './components/OverviewTab'
import { PoliciesTab } from './components/PoliciesTab'
import './resource-lifecycle.scss'
import type {
  DroneHealthResponse,
  OverviewResponse,
  PolicyResponse,
  StaffWorkloadResponse,
} from './types'

export function ResourceLifecyclePage({
  embedded = false,
  mode,
}: {
  embedded?: boolean
  mode?: 'overview' | 'policies'
} = {}) {
  const { t } = useI18n(resourceLifecycleMessages)
  const resolvedMode = mode ?? (embedded ? 'overview' : 'policies')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [overview, setOverview] = useState<OverviewResponse | null>(null)
  const [drones, setDrones] = useState<DroneHealthResponse[]>([])
  const [staff, setStaff] = useState<StaffWorkloadResponse[]>([])
  const [policies, setPolicies] = useState<PolicyResponse[]>([])

  const loadAll = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true)
      setError(null)
      try {
        const [ov, droneList, staffList, policyList] = await Promise.all([
          resolvedMode === 'overview'
            ? resourceLifecycleApi.getOverview(signal)
            : Promise.resolve(null),
          resourceLifecycleApi.listDrones(signal),
          resourceLifecycleApi.listStaff(signal),
          resourceLifecycleApi.listPolicies(undefined, signal),
        ])
        if (signal?.aborted) return
        setOverview(ov)
        setDrones(droneList)
        setStaff(staffList)
        setPolicies(policyList)
      } catch (err) {
        if (signal?.aborted) return
        setError(
          err instanceof Error
            ? err.message
            : 'Không tải được dữ liệu vòng đời nguồn lực.',
        )
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [resolvedMode],
  )

  useEffect(() => {
    const controller = new AbortController()
    void loadAll(controller.signal)
    return () => {
      controller.abort()
    }
  }, [loadAll])

  return (
    <div className="rl-page">
      {!embedded && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <Typography.Title level={3} style={{ margin: 0 }}>
              {t.pageTitle}
            </Typography.Title>
            <Typography.Text type="secondary">
              {resolvedMode === 'policies'
                ? 'Cấu hình chính sách bảo trì drone và chính sách tải công việc nhân sự.'
                : t.pageSubtitle}
            </Typography.Text>
          </div>
          <Button onClick={() => void loadAll()} loading={loading}>
            {t.refresh}
          </Button>
        </div>
      )}

      {error && (
        <Alert
          type="error"
          showIcon
          message={error}
          action={
            <Button size="small" onClick={() => void loadAll()}>
              {t.refresh}
            </Button>
          }
        />
      )}

      {resolvedMode === 'policies' ? (
        <Tabs
          defaultActiveKey="maintenancePolicies"
          items={[
            {
              key: 'maintenancePolicies',
              label: t.tabs.maintenancePolicies,
              children: (
                <PoliciesTab
                  family="MAINTENANCE"
                  policies={policies}
                  drones={drones}
                  staff={staff}
                  loading={loading}
                  onRefresh={() => void loadAll()}
                />
              ),
            },
            {
              key: 'workforcePolicies',
              label: t.tabs.workforcePolicies,
              children: (
                <PoliciesTab
                  family="WORKFORCE"
                  policies={policies}
                  drones={drones}
                  staff={staff}
                  loading={loading}
                  onRefresh={() => void loadAll()}
                />
              ),
            },
          ]}
        />
      ) : (
        <OverviewTab
          overview={overview}
          drones={drones}
          policies={policies}
          staff={staff}
          loading={loading}
        />
      )}
    </div>
  )
}
