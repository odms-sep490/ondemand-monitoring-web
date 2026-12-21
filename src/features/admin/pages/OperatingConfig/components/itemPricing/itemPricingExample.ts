import type { ItemPricingParams } from '../../../../api/itemPricingApi'

/** Demonstration scenario (quantities only, never prices). */
export const EXAMPLE_SCENARIO = {
  areaHa: 0.8,
  heightM: 45,
  photoCount: 10,
  clipSeconds: [20, 40],
} as const

export type ExampleLineKind =
  | 'deploy'
  | 'area'
  | 'itemBase'
  | 'height'
  | 'difficulty'
  | 'photos'
  | 'clips'
  | 'clipDuration'

export type ExampleLine = {
  kind: ExampleLineKind
  quantity: number
  unitPrice: number
  amount: number
}

export type ExampleResult = {
  lines: ExampleLine[]
  total: number
}

export type ExampleInput = {
  params: ItemPricingParams
  basePrice: number
  coefficient: number
  areaHa?: number
  heightM?: number
  photoCount?: number
  clipSeconds?: readonly number[]
}

/** Rounds a ratio up while ignoring binary floating point noise. */
function ceilRatio(numerator: number, denominator: number): number {
  const ratio = numerator / denominator
  return Math.ceil(Math.round(ratio * 1e9) / 1e9)
}

const ceilMoney = (value: number) => Math.ceil(Math.round(value * 1e6) / 1e6)

/**
 * Client-side mirror of the backend item pricing formula. Every amount comes
 * from `params`, `basePrice` and `coefficient`; nothing is hardcoded.
 */
export function computeExample(input: ExampleInput): ExampleResult {
  const { params, basePrice, coefficient } = input
  const areaHa = input.areaHa ?? EXAMPLE_SCENARIO.areaHa
  const heightM = input.heightM ?? EXAMPLE_SCENARIO.heightM
  const photoCount = Math.max(
    input.photoCount ?? EXAMPLE_SCENARIO.photoCount,
    params.photoMin,
  )
  const clips = input.clipSeconds ?? EXAMPLE_SCENARIO.clipSeconds
  const lines: ExampleLine[] = []

  lines.push({
    kind: 'deploy',
    quantity: 1,
    unitPrice: params.deployFee,
    amount: params.deployFee,
  })

  const areaBlocks =
    areaHa <= params.areaFreeHa
      ? 0
      : ceilRatio(areaHa - params.areaFreeHa, params.areaStepHa)
  lines.push({
    kind: 'area',
    quantity: areaBlocks,
    unitPrice: params.areaStepPrice,
    amount: ceilMoney(areaBlocks * params.areaStepPrice),
  })

  lines.push({
    kind: 'itemBase',
    quantity: 1,
    unitPrice: basePrice,
    amount: basePrice,
  })

  const over = heightM - params.heightFreeM
  let heightAmount = 0
  if (over > 0) {
    heightAmount = ceilMoney(over * params.heightPricePerM)
    lines.push({
      kind: 'height',
      quantity: over,
      unitPrice: params.heightPricePerM,
      amount: heightAmount,
    })
  }

  if (coefficient > 1) {
    const basis = basePrice + heightAmount
    lines.push({
      kind: 'difficulty',
      quantity: coefficient - 1,
      unitPrice: basis,
      amount: ceilMoney(basis * (coefficient - 1)),
    })
  }

  lines.push({
    kind: 'photos',
    quantity: photoCount,
    unitPrice: params.photoPrice,
    amount: ceilMoney(photoCount * params.photoPrice),
  })

  if (clips.length > 0) {
    lines.push({
      kind: 'clips',
      quantity: clips.length,
      unitPrice: params.clipPrice,
      amount: ceilMoney(clips.length * params.clipPrice),
    })
    const totalSeconds = clips.reduce((sum, s) => sum + s, 0)
    const blocks = ceilRatio(totalSeconds, params.clipBlockSeconds)
    lines.push({
      kind: 'clipDuration',
      quantity: blocks,
      unitPrice: params.clipBlockPrice,
      amount: ceilMoney(blocks * params.clipBlockPrice),
    })
  }

  return { lines, total: lines.reduce((sum, l) => sum + l.amount, 0) }
}
