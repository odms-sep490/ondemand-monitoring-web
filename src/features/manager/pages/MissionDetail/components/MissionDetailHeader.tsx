import { Button } from 'antd'
import { AI_REPORTS_ENABLED } from '../../../../inspection-report/aiReportsFeature'
import { ArrowLeftOutlined } from '@ant-design/icons'

import { MissionStatusTag } from '../../../components/common/MissionStatusTag'
import { PageHeader } from '../../../components/common/PageHeader'
import { managerHref } from '../../../routes'
import { missionDetailPageMessages } from '../MissionDetailPage.messages'
import { useI18n } from '../../../../../shared/i18n'
import type { MissionResponse } from '../../../types/missions'
import type { OrderDetail } from '../../../types/orders'
import { OrderDetailsDrawer } from '../../../components/common/OrderDetailsDrawer'

export function MissionDetailHeader({
  mission,
  headline,
  canSetup,
  order,
  onOpenReports,
}: {
  mission: MissionResponse
  headline: string | null
  canSetup: boolean
  order: OrderDetail | null
  onOpenReports?: () => void
}) {
  const { t } = useI18n(missionDetailPageMessages)
  return (
    <PageHeader
      crumb={
        <a href={managerHref({ screen: 'missions' })}>
          <ArrowLeftOutlined aria-hidden="true" /> {t.back}
        </a>
      }
      title={
        <span className="mgr-title-row">
          <span className="odm-mono">{mission.missionCode}</span>
          <MissionStatusTag mission={mission} />
        </span>
      }
      description={headline ?? undefined}
      actions={
        <>
          {order ? (
            <OrderDetailsDrawer order={order} />
          ) : mission.orderId ? (
            <Button disabled>{t.viewOrder}</Button>
          ) : null}
          {mission.inspectionSourceMissionId ? (
            <Button
              href={managerHref({
                screen: 'missionDetail',
                missionId: mission.inspectionSourceMissionId,
              })}
            >
              {t.viewSourceMission}
            </Button>
          ) : null}
          <Button
            href={managerHref(
              mission.inspectionCorrectionId &&
                mission.inspectionSourceMissionId
                ? {
                    screen: 'inspectionPlanning',
                    orderId: mission.orderId,
                    sourceMissionId: mission.inspectionSourceMissionId,
                    correctionId: mission.inspectionCorrectionId,
                  }
                : mission.purpose === 'REWORK' && mission.resultRevisionCaseId
                  ? {
                      screen: 'missionCreate',
                      orderId: mission.orderId,
                      reworkCaseId: mission.resultRevisionCaseId,
                    }
                  : { screen: 'orderReview', orderId: mission.orderId },
            )}
          >
            {t.viewOrderPlan}
          </Button>
          {AI_REPORTS_ENABLED && (
            <Button onClick={onOpenReports} href={onOpenReports ? undefined : `${managerHref({ screen: 'missionDetail', missionId: mission.id })}?tab=reports`}>{t.tabs.reports}</Button>
          )}
          {canSetup ||
          (mission.inspectionCorrectionId &&
            !['COMPLETED', 'FAILED', 'CANCELLED'].includes(mission.status)) ? (
            <Button
              type="primary"
              href={managerHref({
                screen: 'missionSetup',
                missionId: mission.id,
              })}
            >
              {t.continueSetup}
            </Button>
          ) : null}
        </>
      }
    />
  )
}
