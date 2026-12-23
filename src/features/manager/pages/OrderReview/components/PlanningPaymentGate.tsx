import type { ExecutionPlan } from '../../../types/planning'
import type { MissionResponse } from '../../../types/missions'
import type { OrderDetail } from '../../../types/orders'
import type { Invoice } from '../../../../finance/types'
import { Button } from '../../../../../shared/components/ui'
import { useI18n } from '../../../../../shared/i18n'
import { planningPaymentGateMessages } from './PlanningPaymentGate.messages'

/** Deposit screen, before the mission planning workspace. */
export function PlanningPaymentGate({
  checkingPayment,
  depositPaid = false,
  checkPayment,
  data,
}: {
  checkingPayment: boolean
  depositPaid?: boolean
  checkPayment: () => Promise<void>
  data: {
    plan: ExecutionPlan
    missions: MissionResponse[]
    order: OrderDetail
    invoice: Invoice | null
  }
}) {
  const { t, locale } = useI18n(planningPaymentGateMessages)
  return (
    <>
      <div className="mgr-banner mgr-plan-gate" role="status">
        <div className="mgr-plan-gate-text">
          <strong>
            {depositPaid ? t.paid(
              data.invoice!.paidAmount.toLocaleString(locale),
              data.invoice!.depositAmount.toLocaleString(locale),
            ) : !data.invoice
              ? t.waitingCustomer
                : t.waiting}
          </strong>
          {depositPaid ? null : !data.invoice ? (
            <span>{t.customerNote}</span>
          ) : (
            <>
              <span>{t.unlockNote}</span>
            </>
          )}
          {data.invoice ? (
            <>
              <progress
                className="mgr-plan-progress"
                max={Math.max(data.invoice.depositAmount, 1)}
                value={Math.min(
                  data.invoice.paidAmount,
                  Math.max(data.invoice.depositAmount, 1),
                )}
                aria-label={t.waiting}
              />
              <span>
                {t.paid(
                  data.invoice.paidAmount.toLocaleString(locale),
                  data.invoice.depositAmount.toLocaleString(locale),
                )}
              </span>
            </>
          ) : null}
        </div>
        {!depositPaid && <Button
          type="button"
          disabled={checkingPayment}
          onClick={() => void checkPayment()}
        >
          {checkingPayment
            ? t.checking
            : !data.invoice
              ? t.refreshStatus
              : t.checkPayment}
        </Button>}
      </div>
    </>
  )
}
