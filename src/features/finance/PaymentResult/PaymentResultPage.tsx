import { useCallback, useEffect, useState } from 'react'
import { CreditCardOutlined, GlobalOutlined } from '@ant-design/icons'
import { PortalUserMenu } from '../../../shared/components/portal/PortalUserMenu'
import { financeApi } from '../api'
import { supplementaryApi } from '../../supplementary/api'
import type { Payment } from '../types'
import '../finance.css'
import './payment-result.css'
import { PaymentResultCard } from './components/PaymentResultCard'

export function PaymentResultPage({
  cancelled = false,
}: {
  cancelled?: boolean
}) {
  const transactionReference = readReturnParameter('transactionReference') ?? readReturnParameter('vnp_TxnRef')
  const [payment, setPayment] = useState<Payment | null>(null)
  const [checking, setChecking] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const check = useCallback(async () => {
    if (!transactionReference) {
      setChecking(false)
      setError('Không tìm thấy mã thanh toán trong URL trả về.')
      return
    }
    setChecking(true)
    setError(null)
    try {
      // The refresh endpoint performs a signed server-to-server QueryDR call.
      // Browser return parameters are never used as proof of payment.
      const current =
        await financeApi.refreshPaymentByReference(transactionReference)
      setPayment(current)
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Không thể kiểm tra thanh toán.',
      )
    }
    setChecking(false)
  }, [transactionReference])

  useEffect(() => {
    void check()
  }, [check])

  // The server's answer wins; the return URL only fills in what it leaves out.
  const orderId = payment?.orderId ?? readReturnParameter('orderId')
  const paymentType = payment?.type ?? readReturnParameter('paymentType')
  const quoteId = payment?.supplementaryQuoteId ?? readReturnParameter('supplementaryQuoteId')
  const quoteTarget = paymentType === 'SUPPLEMENTARY' && orderId && quoteId ? { orderId, quoteId } : null

  async function retryPayment() {
    if (!payment) return
    setChecking(true)
    setError(null)
    try {
      if (quoteTarget) {
        const result = await supplementaryApi.pay(quoteTarget.orderId, quoteTarget.quoteId)
        if (!result.payment?.paymentUrl) {
          throw new Error('Không thể tạo liên kết thanh toán mới. Vui lòng thử lại sau.')
        }
        window.location.assign(result.payment.paymentUrl)
        return
      }
      const next =
        payment.type === 'MISSION_PAYMENT'
          ? payment.missionPaymentMilestoneId
            ? await financeApi.createMissionPayment(
                payment.missionPaymentMilestoneId,
              )
            : null
          : payment.type === 'DEPOSIT'
            ? await financeApi.createDeposit(payment.invoiceId)
            : null
      if (payment.type !== 'DEPOSIT' && payment.type !== 'MISSION_PAYMENT') {
        throw new Error(
          'This legacy payment cannot be retried. Contact the Manager for help.',
        )
      }
      if (!next)
        throw new Error('Không tìm thấy khoản thanh toán Mission để thử lại.')
      if (!next.paymentUrl) {
        throw new Error(
          'Không thể tạo liên kết thanh toán mới. Vui lòng thử lại sau.',
        )
      }
      window.location.assign(next.paymentUrl)
    } catch (cause) {
      setChecking(false)
      setError(
        cause instanceof Error
          ? cause.message
          : 'Không thể tạo lại thanh toán.',
      )
    }
  }

  const success = payment?.status === 'SUCCESS'
  return (
    <div className="payment-result-page">
      <header className="payment-result-header">
        <a className="payment-result-brand" href="#portal/customer/orders">
          <img src="/images/logo-new.png" alt="" />
          <span>
            OnDemand
            <br />
            Monitor
          </span>
        </a>
        <div className="payment-result-header__context">
          <CreditCardOutlined aria-hidden="true" />
          <span>Thanh toán</span>
        </div>
        <div
          className="payment-result-header__tools"
          aria-label="Ngôn ngữ và tài khoản"
        >
          <span className="payment-result-language">
            <GlobalOutlined aria-hidden="true" /> VI
          </span>
          <PortalUserMenu fallbackName="Seed Admin" />
        </div>
      </header>
      <main className="payment-result-main">
        <PaymentResultCard
          success={success}
          cancelled={cancelled}
          checking={checking}
          payment={payment}
          error={error}
          check={check}
          retryPayment={retryPayment}
          orderId={orderId}
          canPayQuote={Boolean(quoteTarget)}
        />
      </main>
      <footer className="payment-result-footer">
        <span />
        <p>
          OnDemand Monitor <b>•</b> Reliable Monitoring. Better Operations.
        </p>
        <span />
      </footer>
    </div>
  )
}

function readReturnParameter(name: string) {
  const query = window.location.hash.split('?')[1] ?? ''
  const value = new URLSearchParams(query).get(name)
  // Return parameters are untrusted: only plain ids reach links and requests.
  return value && /^[A-Za-z0-9_-]{1,100}$/.test(value) ? value : null
}
