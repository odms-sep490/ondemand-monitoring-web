import { Button } from 'antd'
import { PageHeader } from '../../components/common/PageHeader'
import { managerHref } from '../../routes'
import { useI18n } from '../../../../shared/i18n'
import { missionCreatePageMessages } from './MissionCreatePage.messages'
import { OrderMissionPlanningSection } from '../OrderReview/components/OrderMissionPlanningSection'
import '../../manager.css'
import '../OrderReview/orderReview.scss'
import '../../components/layout/mgrLayout.css'
export function InternalCorrectionPlanningPage({
  orderId,
  sourceMissionId,
  correctionId,
}: {
  orderId: string
  sourceMissionId: string
  correctionId: string
}) {
  const { t } = useI18n(missionCreatePageMessages)
  return (
    <div className="odm-or odm-or-review-page mgr-view mgr-or">
      <PageHeader
        title={t.internalTitle}
        description={t.internalDescription}
        actions={
          <Button
            href={managerHref({
              screen: 'missionDetail',
              missionId: sourceMissionId,
            })}
          >
            {t.backToSource}
          </Button>
        }
      />
      <OrderMissionPlanningSection
        orderId={orderId}
        inspectionContext={{ sourceMissionId, correctionId }}
      />
    </div>
  )
}
