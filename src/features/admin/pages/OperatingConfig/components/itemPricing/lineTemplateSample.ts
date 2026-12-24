import type {
  DifficultyLevelView,
  ItemPricingParams,
  ObservationTypeView,
} from '../../../../api/itemPricingApi'
import { computeExample, EXAMPLE_SCENARIO } from './itemPricingExample'
import type { LineCode } from './lineTemplates'

export type SampleInput = {
  params: ItemPricingParams
  type: ObservationTypeView | undefined
  level: DifficultyLevelView | undefined
  clipDescriptions: readonly string[]
}

export type SampleLine = {
  quantity: number
  unitPrice: number
  amount: number
  vi: Record<string, string>
  en: Record<string, string>
  /** False when the current numbers would not put this line on a quote. */
  applies: boolean
}

/** Same text forms as the backend: plain numbers and `6.000 đ` money. */
const num = (value: number) => String(Math.round(value * 1e9) / 1e9)
const money = (value: number) =>
  `${String(Math.ceil(value)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} đ`

const ceilRatio = (a: number, b: number) =>
  Math.ceil(Math.round((a / b) * 1e9) / 1e9)

/**
 * One example price line per template code, from the price example scenario.
 * The extra-media codes add the scenario's media a second time, and the area
 * expansion doubles its area.
 */
export function sampleLine(code: LineCode, input: SampleInput): SampleLine {
  const { params, type, level } = input
  const { areaHa, heightM, clipSeconds } = EXAMPLE_SCENARIO
  const photoCount = Math.max(EXAMPLE_SCENARIO.photoCount, params.photoMin)
  const basePrice = type?.basePrice ?? 0
  const coefficient = level?.coefficient ?? 1
  const lines = computeExample({ params, basePrice, coefficient }).lines
  const heightAmount = lines.find((l) => l.kind === 'height')?.amount ?? 0
  const count = clipSeconds.length
  const seconds = clipSeconds.reduce<number>((sum, s) => sum + s, 0)
  const blocksOf = (total: number) => ceilRatio(total, params.clipBlockSeconds)
  const areaSteps = (ha: number) =>
    ha <= params.areaFreeHa
      ? 0
      : ceilRatio(ha - params.areaFreeHa, params.areaStepHa)

  const names = {
    vi: { typeName: type?.nameVi ?? '—', difficultyName: level?.nameVi ?? '—' },
    en: { typeName: type?.nameEn ?? '—', difficultyName: level?.nameEn ?? '—' },
  }
  const clips = (totalSeconds: number) => ({
    clipCount: String(count),
    clipSeconds: clipSeconds.join(', '),
    clipDescriptions: input.clipDescriptions
      .map((text, index) => `${index + 1}) ${text}`)
      .join('; '),
    totalSeconds: String(totalSeconds),
  })

  const line = (
    quantity: number,
    unitPrice: number,
    vars: Record<string, string> = {},
    applies = true,
  ): SampleLine => {
    const amount = Math.ceil(Math.round(quantity * unitPrice * 1e6) / 1e6)
    const all = {
      ...vars,
      quantity: num(quantity),
      unitPrice: money(unitPrice),
      amount: money(amount),
    }
    return {
      quantity,
      unitPrice,
      amount,
      applies,
      vi: { ...names.vi, ...all },
      en: { ...names.en, ...all },
    }
  }

  switch (code) {
    case 'DEPLOY':
    case 'DEPLOY_EXTRA':
      return line(1, params.deployFee)
    case 'AREA_SURCHARGE': {
      const steps = areaSteps(areaHa)
      return line(steps, params.areaStepPrice, {
        areaHa: num(areaHa),
        freeHa: num(params.areaFreeHa),
        stepHa: num(params.areaStepHa),
        exceedHa: num(Math.max(areaHa - params.areaFreeHa, 0)),
        steps: num(steps),
      })
    }
    case 'ITEM_BASE':
      return line(1, basePrice)
    case 'HEIGHT_SURCHARGE': {
      const over = Math.max(heightM - params.heightFreeM, 0)
      return line(
        over,
        params.heightPricePerM,
        {
          heightM: num(heightM),
          freeHeightM: num(params.heightFreeM),
          exceedM: num(over),
        },
        over > 0,
      )
    }
    case 'DIFFICULTY_SURCHARGE': {
      const extra = Math.max(coefficient - 1, 0)
      return line(
        extra,
        basePrice + heightAmount,
        { coefficient: num(coefficient), extraCoefficient: num(extra) },
        extra > 0,
      )
    }
    case 'PHOTOS':
    case 'PHOTOS_EXTRA':
      return line(photoCount, params.photoPrice, {
        photoCount: String(photoCount),
        photoMin: String(params.photoMin),
      })
    case 'CLIPS':
      return line(count, params.clipPrice, clips(seconds))
    case 'CLIPS_EXTRA':
      return line(count, params.clipPrice, clips(seconds * 2))
    case 'CLIP_DURATION': {
      const blocks = blocksOf(seconds)
      return line(blocks, params.clipBlockPrice, {
        ...clips(seconds),
        blocks: String(blocks),
        blockSeconds: String(params.clipBlockSeconds),
      })
    }
    case 'CLIP_DURATION_EXTRA': {
      const blocks = blocksOf(seconds * 2) - blocksOf(seconds)
      return line(blocks, params.clipBlockPrice, {
        ...clips(seconds * 2),
        previousTotalSeconds: String(seconds),
        addedSeconds: String(seconds),
        blocks: String(blocks),
        blockSeconds: String(params.clipBlockSeconds),
      })
    }
    case 'AREA_EXPANSION': {
      const steps = areaSteps(areaHa * 2) - areaSteps(areaHa)
      return line(steps, params.areaStepPrice, {
        previousAreaHa: num(areaHa),
        newAreaHa: num(areaHa * 2),
        freeHa: num(params.areaFreeHa),
        stepHa: num(params.areaStepHa),
        steps: num(steps),
      })
    }
  }
}
