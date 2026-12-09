export type OperatingPolicy = {
  id: string
  key: string
  value: string
  unit: string
  description: string
  effectiveFrom: string
  effectiveTo: string | null
}

export type DispatchWeight = {
  key: string
  label: string
  value: number
  group: 'DRONE' | 'OPERATOR'
}

export type UpdatePolicyPayload = {
  value: string
}

export type UpdateWeightsPayload = {
  group: 'DRONE' | 'OPERATOR'
  weights: Array<{ key: string; value: number }>
}

export type OrderExpirationSettings = {
  quotationAcceptanceTimeoutHours: number
  depositPaymentTimeoutHours: number
  missionPaymentTimeoutHours: number
  updatedBy: string
  updatedAt: string | null
}

export type OrderExpirationSettingAudit = {
  id: string
  settingName:
    | 'quotationAcceptanceTimeoutHours'
    | 'depositPaymentTimeoutHours'
    | 'missionPaymentTimeoutHours'
  previousValue: number
  newValue: number
  actor: string
  changedAt: string
}

export type UpdateOrderExpirationSettingsPayload = Pick<
  OrderExpirationSettings,
  | 'quotationAcceptanceTimeoutHours'
  | 'depositPaymentTimeoutHours'
  | 'missionPaymentTimeoutHours'
>
