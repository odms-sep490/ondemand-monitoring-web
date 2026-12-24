import { defineMessages } from '../../../shared/i18n'

export const customerFinanceSectionsMessages = defineMessages({
  vi: {
    awaitingDepositContractBody:
      'Nhiệm vụ chỉ được lập kế hoạch sau khi đủ cọc và hợp đồng được xác nhận.',
    contractVerificationPending: 'Đã nhận cọc · Chờ xác minh hợp đồng',
    contractVerificationPendingBody:
      'Bạn không cần thanh toán lại. Nhiệm vụ chỉ được triển khai sau khi hợp đồng được xác nhận.',
    estimated: 'Chi phí dự kiến',
    additional: 'Dịch vụ bổ sung',
    orderTotal: 'Tổng đơn hàng',
    legalRejectedTitle: 'Đơn hàng không thể thực hiện',
    legalCheckingTitle: 'Đang xác minh điều kiện khu vực bay',
    legalRejectedBody: 'Đơn hàng không thể thực hiện do điều kiện khu vực bay.',
    legalCheckingBody:
      'Chúng tôi đang xác minh các điều kiện cần thiết trước khi đơn hàng có thể tiếp tục.',
    permitTitle: 'Đang xác minh giấy phép bay',
    permitBody:
      'Bạn vẫn có thể tiếp tục. Chúng tôi sẽ cập nhật khi giấy phép được xác nhận.',
    accept: 'Chấp nhận báo giá',
    quoteExpiresIn: (remaining: string) => `Báo giá hết hạn sau ${remaining}`,
    quoteExpiresLabel: 'Báo giá hết hạn sau',
    dayUnit: 'Ngày',
    hourUnit: 'Giờ',
    minuteUnit: 'Phút',
    secondUnit: 'Giây',
    clockLabel: 'Đồng hồ hiển thị giờ hiện tại',
    quoteExpired: 'Báo giá đã hết hạn',
    quoteAccepted: 'Đã chấp nhận báo giá',
    orderCancelled: 'Đơn hàng đã hủy',
    cancelledQuoteBody: 'Báo giá được lưu để đối chiếu. Đơn hàng này không tiếp tục ký hợp đồng hoặc thanh toán.',
    noPaymentDue: 'Không còn khoản phải thanh toán',
    acceptedAt: (value: string) => value,
    noQuoteDeadline: 'Báo giá chưa có thời hạn chấp nhận',
    depositCountdownLabel: 'Còn lại để đặt cọc',
    depositExpired: 'Đã hết hạn đặt cọc',
    depositDeadlineInvalid: 'Chưa có thời hạn đặt cọc hợp lệ.',
    quoteDeadlineAt: (value: string) => `Hạn chấp nhận: ${value}`,
    depositDeadlineAt: (value: string) => `Hạn cọc: ${value}`,
    orderCancelledQuoteTimeout: 'Đơn hàng đã bị hủy do báo giá hết hạn.',
    orderCancelledPaymentTimeout: 'Đơn hàng đã bị hủy do quá hạn thanh toán.',
    invoice: (number: string) => `Hóa đơn ${number}`,
    total: 'Tổng đơn hàng',
    paid: 'Đã thanh toán',
    paidIncludesDeposit: (amount: string) => `Trong đó tiền cọc: ${amount}`,
    depositAwaitingPayment: (amount: string, percent: string | null) =>
      `Tiền cọc${percent ? ` ${percent}` : ''} cần thanh toán: ${amount}`,
    remaining: 'Còn phải thanh toán',
    awaitingDeposit: 'Chờ xác nhận cọc',
    awaitingDepositBody:
      'Quản lý có thể bắt đầu chuẩn bị nhiệm vụ sau khi xác nhận khoản cọc.',
    missionPreparation: 'Đang chuẩn bị nhiệm vụ',
    missionPreparationBody:
      'Các khoản thanh toán theo nhiệm vụ sẽ xuất hiện riêng sau khi từng nhiệm vụ được bàn giao.',
    missionPaymentsReady: 'Đã có khoản thanh toán nhiệm vụ',
    missionPaymentsReadyBody:
      'Vui lòng thanh toán các nhiệm vụ đã bàn giao ở mục "Thanh toán theo nhiệm vụ" bên dưới.',
    missionPaymentsHandedOverPaid: 'Các nhiệm vụ đã bàn giao đều đã thanh toán',
    missionPaymentsHandedOverPaidBody:
      'Các nhiệm vụ tiếp theo sẽ xuất hiện riêng bên dưới sau khi được bàn giao.',
    paymentCompleted: 'Đã hoàn tất thanh toán',
    awaitingResourceConfirmation:
      'Đang chờ nhân sự được phân công xác nhận tài nguyên.',
    payDeposit: 'Thanh toán đặt cọc',
    payMission: (amount: string) => `Thanh toán ${amount}`,
    missionDeadlineLabel: 'Thời hạn thanh toán nhiệm vụ',
    missionDeadlineAt: (value: string) => `Hạn thanh toán: ${value}`,
    missionExpired: 'Quá hạn thanh toán nhiệm vụ',
    missionItemTitle: (missionCode?: string | null) =>
      missionCode
        ? `Thanh toán nhiệm vụ ${missionCode}`
        : 'Thanh toán phần còn lại',
    missionItemNote:
      'Hoàn tất thanh toán để mở tải toàn bộ ảnh/video gốc đã bàn giao.',
    currentPaymentDueEyebrow: 'Khoản cần thanh toán hiện tại',
    depositItemTitle: (percent: number) => `Tiền đặt cọc đơn hàng (${percent}%)`,
    depositItemOrderTotal: 'Tổng giá trị đơn hàng',
    depositItemRemainingAfter: 'Phần còn lại sau khi đặt cọc',
    depositItemMilestoneNote:
      'Phần còn lại được thanh toán theo từng nhiệm vụ sau khi bàn giao kết quả.',
    paymentCompletedBody: (amount: string) =>
      `Đơn hàng đã thanh toán đủ ${amount}. Không còn khoản phí cần thanh toán.`,
    contentFallback: 'Nội dung',
    perOrder: 'Theo đơn hàng',
    itemHeading: (index: number) => `Hạng mục #${index}`,
    priceDetails: 'Chi tiết giá',
    serviceColumn: 'Dịch vụ',
    priceColumn: 'Thành tiền',
    actionsLabel: 'Thời hạn và thao tác',
    summaryLabel: 'Tổng kết chi phí',
    invoiceStatusLabel: 'Hóa đơn',
    depositStatusLabel: 'Cọc',
    adjustment: 'Điều chỉnh đã được phê duyệt',
    invoiceStatus: {
      ISSUED: 'Chờ thanh toán',
      PARTIALLY_PAID: 'Đã thanh toán một phần',
      PAID: 'Đã thanh toán',
      OVERDUE: 'Quá hạn',
      CANCELLED: 'Đã hủy',
      REFUNDED: 'Đã hoàn tiền',
    } as Record<string, string>,
    depositPaymentStatus: {
      WAITING_DEPOSIT: 'Chưa thanh toán',
      DEPOSIT_PAID: 'Đã nhận',
    } as Record<string, string>,
  },
  en: {
    awaitingDepositContractBody:
      'Mission planning requires both sufficient deposit and contract confirmation.',
    contractVerificationPending:
      'Deposit received · Contract verification pending',
    contractVerificationPendingBody:
      'No repeat payment is needed. Execution unlocks after the contract is confirmed.',
    estimated: 'Estimated cost',
    additional: 'Additional services',
    orderTotal: 'Order total',
    legalRejectedTitle: 'This order cannot be carried out',
    legalCheckingTitle: 'Verifying flight area conditions',
    legalRejectedBody:
      'This order cannot be carried out because of the flight area conditions.',
    legalCheckingBody:
      'We are verifying the required conditions before the order can continue.',
    permitTitle: 'Verifying the flight permit',
    permitBody:
      'You can still continue. We will update you once the permit is confirmed.',
    accept: 'Accept quote',
    quoteExpiresIn: (remaining: string) => `Quotation expires in ${remaining}`,
    quoteExpiresLabel: 'Quotation expires in',
    dayUnit: 'Days',
    hourUnit: 'Hours',
    minuteUnit: 'Minutes',
    secondUnit: 'Seconds',
    clockLabel: 'Clock shows the current local time',
    quoteExpired: 'Quotation expired',
    quoteAccepted: 'Quote accepted',
    orderCancelled: 'Order cancelled',
    cancelledQuoteBody: 'The quote is retained for reference. Contract signing and payment are closed for this order.',
    noPaymentDue: 'No payment due',
    acceptedAt: (value: string) => value,
    noQuoteDeadline: 'No quote acceptance deadline is available',
    depositCountdownLabel: 'Time left to pay deposit',
    depositExpired: 'Deposit deadline passed',
    depositDeadlineInvalid: 'No valid deposit deadline is available.',
    quoteDeadlineAt: (value: string) => `Accept by: ${value}`,
    depositDeadlineAt: (value: string) => `Due: ${value}`,
    orderCancelledQuoteTimeout:
      'Order cancelled because the quotation expired.',
    orderCancelledPaymentTimeout: 'Order cancelled due to payment timeout.',
    invoice: (number: string) => `Invoice ${number}`,
    total: 'Order total',
    paid: 'Paid',
    paidIncludesDeposit: (amount: string) =>
      `Includes deposit: ${amount}`,
    depositAwaitingPayment: (amount: string, percent: string | null) =>
      `${percent ? `${percent} deposit` : 'Deposit'} due: ${amount}`,
    remaining: 'Still due',
    awaitingDeposit: 'Deposit pending',
    awaitingDepositBody:
      'The Manager can begin mission preparation once the deposit is confirmed.',
    missionPreparation: 'Mission preparation in progress',
    missionPreparationBody:
      'Mission payment items will appear separately after each Mission is handed over.',
    missionPaymentsReady: 'Mission payment available',
    missionPaymentsReadyBody:
      'Pay the handed-over missions in the "Mission payments" section below to unlock originals.',
    missionPaymentsHandedOverPaid: 'Handed-over missions paid',
    missionPaymentsHandedOverPaidBody:
      'Any remaining missions will appear separately below after handover.',
    paymentCompleted: 'Payment completed',
    awaitingResourceConfirmation:
      'Your missions are awaiting confirmation from the assigned staff.',
    payDeposit: 'Pay deposit',
    payMission: (amount: string) => `Pay ${amount}`,
    missionDeadlineLabel: 'Mission payment deadline',
    missionDeadlineAt: (value: string) => `Pay by: ${value}`,
    missionExpired: 'Mission payment expired',
    missionItemTitle: (missionCode?: string | null) =>
      missionCode ? `Mission payment ${missionCode}` : 'Remaining balance',
    missionItemNote:
      'Complete payment to unlock original photo and video downloads.',
    currentPaymentDueEyebrow: 'Current payment due',
    depositItemTitle: (percent: number) => `Order deposit (${percent}%)`,
    depositItemOrderTotal: 'Total order value',
    depositItemRemainingAfter: 'Remaining balance after deposit',
    depositItemMilestoneNote:
      'The remaining balance is paid per mission after each handover.',
    paymentCompletedBody: (amount: string) =>
      `This order has been paid in full (${amount}). No further payment is due.`,
    contentFallback: 'Content',
    perOrder: 'Per order',
    itemHeading: (index: number) => `Item #${index}`,
    priceDetails: 'Price details',
    serviceColumn: 'Service',
    priceColumn: 'Amount',
    actionsLabel: 'Deadline and actions',
    summaryLabel: 'Cost summary',
    invoiceStatusLabel: 'Invoice',
    depositStatusLabel: 'Deposit',
    depositPaymentStatus: {
      WAITING_DEPOSIT: 'Not paid',
      DEPOSIT_PAID: 'Received',
    } as Record<string, string>,
    adjustment: 'Approved adjustment',
    invoiceStatus: {
      ISSUED: 'Awaiting payment',
      PARTIALLY_PAID: 'Partially paid',
      PAID: 'Paid',
      OVERDUE: 'Overdue',
      CANCELLED: 'Cancelled',
      REFUNDED: 'Refunded',
    } as Record<string, string>,
  },
})
