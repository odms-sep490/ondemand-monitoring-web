import { defineMessages } from '../../../../../shared/i18n'

export const planningPaymentGateMessages = defineMessages({
  vi: {
    waitingCustomer: 'Chờ khách hàng chấp nhận báo giá',
    customerNote:
      'Khách hàng có thể đặt cọc ngay khi chấp nhận báo giá.',
    refreshStatus: 'Cập nhật trạng thái',
    waiting: 'Đang chờ khách hàng thanh toán đặt cọc',
    checking: 'Đang kiểm tra…',
    checkPayment: 'Kiểm tra thanh toán',
    unlockNote:
      'Tạo nhiệm vụ và chốt kế hoạch sẽ được mở sau khi hệ thống xác nhận khoản đặt cọc.',
    paid: (paid: string, deposit: string) =>
      `Đã thanh toán ${paid} / ${deposit} ₫ tiền đặt cọc`,
    notAccepted:
      'Khách hàng chưa chấp nhận báo giá hoặc chưa phát hành hóa đơn.',
  },
  en: {
    waitingCustomer: 'Awaiting quote acceptance',
    customerNote:
      'The customer can pay the deposit after accepting the quote.',
    refreshStatus: 'Refresh status',
    waiting: 'Waiting for the customer to pay the deposit',
    checking: 'Checking…',
    checkPayment: 'Check payment',
    unlockNote:
      'Creating Missions and finalizing the plan unlock once the system confirms the deposit.',
    paid: (paid: string, deposit: string) =>
      `Paid ${paid} / ${deposit} VND deposit`,
    notAccepted:
      'The customer has not accepted the quote or the invoice has not been issued yet.',
  },
})
