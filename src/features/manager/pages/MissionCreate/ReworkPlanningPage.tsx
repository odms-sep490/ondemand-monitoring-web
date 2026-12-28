import { Button } from 'antd'
import { useI18n } from '../../../../shared/i18n'
import { PageHeader } from '../../components/common/PageHeader'
import { managerHref } from '../../routes'
import { OrderMissionPlanningSection } from '../OrderReview/components/OrderMissionPlanningSection'
import { missionCreatePageMessages } from './MissionCreatePage.messages'
import '../../manager.css'
import '../OrderReview/orderReview.scss'
import '../../components/layout/mgrLayout.css'

/** Reuses the current Order planning workspace, scoped to one revision case. */
export function ReworkPlanningPage({
  orderId,
  caseId,
}: {
  orderId: string
  caseId: string
}) {
  const { t } = useI18n(missionCreatePageMessages)
  return (
    <div className="odm-or odm-or-review-page mgr-view mgr-or">
      <PageHeader
        title={t.reworkWorkspaceTitle}
        description={t.reworkDescription}
        actions={
          <Button href={managerHref({ screen: 'orderResults', orderId })}>
            {t.backToResults}
          </Button>
        }
      />
      <OrderMissionPlanningSection
        orderId={orderId}
        reworkCaseId={caseId}
      />
    </div>
  )
}
