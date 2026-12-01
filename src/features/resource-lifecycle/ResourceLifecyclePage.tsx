import { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Tabs, Typography } from 'antd'
import { resourceLifecycleApi } from './api'
import { resourceLifecycleMessages } from './messages'
import { useI18n } from '../../shared/i18n'
import { OverviewTab } from './components/OverviewTab'
import { PoliciesTab } from './components/PoliciesTab'
import { AuditTab } from './components/AuditTab'
import './resource-lifecycle.scss'
import type {
  AuditLogResponse,
  DroneHealthResponse,
  OverviewResponse,
  PolicyResponse,
  StaffWorkloadResponse,
} from './types'

export function ResourceLifecyclePage({
  embedded = false,
}: {
  embedded?: boolean
} = {}) {
  const { t } = useI18n(resourceLifecycleMessages)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [overview, setOverview] = useState<OverviewResponse | null>(null)
  const [drones, setDrones] = useState<DroneHealthResponse[]>([])
  const [staff, setStaff] = useState<StaffWorkloadResponse[]>([])
  const [policies, setPolicies] = useState<PolicyResponse[]>([])
  const [audits, setAudits] = useState<AuditLogResponse[]>([])

  const loadAll = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    setError(null)
    try {
      const [
        ov,
        droneList,
        staffList,
        policyList,
        auditList,
      ] = await Promise.all([
        resourceLifecycleApi.getOverview(signal),
        resourceLifecycleApi.listDrones(signal),
        resourceLifecycleApi.listStaff(signal),
        resourceLifecycleApi.listPolicies(undefined, signal),
        resourceLifecycleApi.listAudits(signal),
      ])
      if (signal?.aborted) return
      setOverview(ov)
      setDrones(droneList)
      setStaff(staffList)
      setPolicies(policyList)
      setAudits(auditList)
    } catch (err) {
      if (signal?.aborted) return
      setError(err instanceof Error ? err.message : 'Không tải được dữ liệu vòng đời nguồn lực.')
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void loadAll(controller.signal)
    let refreshing = false
    const timer = window.setInterval(async () => {
      if (document.hidden || refreshing) return
      refreshing = true
      try {
        const [ov, droneList, staffList] = await Promise.all([
          resourceLifecycleApi.getOverview(controller.signal),
          resourceLifecycleApi.listDrones(controller.signal),
          resourceLifecycleApi.listStaff(controller.signal),
        ])
        if (!controller.signal.aborted) {
          setOverview(ov)
          setDrones(droneList)
          setStaff(staffList)
        }
      } catch {
        // Keep the last successful snapshot while the connection recovers.
      } finally {
        refreshing = false
      }
    }, 5000)
    return () => {
      window.clearInterval(timer)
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
            <Typography.Text type="secondary">{t.pageSubtitle}</Typography.Text>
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

      <Tabs
        defaultActiveKey="overview"
        tabBarExtraContent={
          embedded ? (
            <Button size="small" onClick={() => void loadAll()} loading={loading}>
              {t.refresh}
            </Button>
          ) : undefined
        }
        items={[
          {
            key: 'overview',
            label: t.tabs.overview,
            children: (
              <OverviewTab
                overview={overview}
                drones={drones}
                policies={policies}
                staff={staff}
                loading={loading}
              />
            ),
          },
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
          {
            key: 'audits',
            label: t.tabs.audits,
            children: <AuditTab audits={audits} loading={loading} />,
          },
        ]}
      />
    </div>
  )
}
