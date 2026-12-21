import { useMemo, useState } from 'react'

import { useI18n } from '../../../../../../shared/i18n'
import { formatVnd } from '../../../../../../shared/lib/formatVnd'
import type {
  DifficultyLevelView,
  ItemPricingParams,
  ObservationTypeView,
} from '../../../../api/itemPricingApi'
import { DEFAULT_DIFFICULTY_CODE } from './constants'
import { computeExample, EXAMPLE_SCENARIO, type ExampleLineKind } from './itemPricingExample'
import { itemPricingMessages } from './ItemPricingTab.messages'

const UNIT_KEY: Record<
  ExampleLineKind,
  'times' | 'steps' | 'item' | 'meter' | 'factor' | 'photo' | 'clip' | 'block'
> = {
  deploy: 'times',
  area: 'steps',
  itemBase: 'item',
  height: 'meter',
  difficulty: 'factor',
  photos: 'photo',
  clips: 'clip',
  clipDuration: 'block',
}

type Props = {
  /** Parsed current form values, or null while the form has errors. */
  params: ItemPricingParams | null
  types: ObservationTypeView[]
  levels: DifficultyLevelView[]
}

export function PriceExample({ params, types, levels }: Props) {
  const { t, locale } = useI18n(itemPricingMessages)
  const activeTypes = types.filter((type) => type.active)
  const activeLevels = levels.filter((level) => level.active)
  const [typeId, setTypeId] = useState('')
  const [levelId, setLevelId] = useState('')

  const type = activeTypes.find((item) => item.id === typeId) ?? activeTypes[0]
  const level =
    activeLevels.find((item) => item.id === levelId) ??
    activeLevels.find((item) => item.code === DEFAULT_DIFFICULTY_CODE) ??
    activeLevels[0]

  const result = useMemo(
    () =>
      params && type && level
        ? computeExample({
            params,
            basePrice: type.basePrice,
            coefficient: level.coefficient,
          })
        : null,
    [params, type, level],
  )

  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 })
  const subtitle = t.example.subtitle(
    number.format(EXAMPLE_SCENARIO.areaHa),
    number.format(EXAMPLE_SCENARIO.heightM),
    EXAMPLE_SCENARIO.photoCount,
    EXAMPLE_SCENARIO.clipSeconds.join(' + '),
  )

  return (
    <aside className="adm-ip-example" aria-labelledby="ip-example-title">
      <h4 id="ip-example-title">{t.example.title}</h4>
      <p className="adm-ip-muted">{subtitle}</p>
      <div className="adm-ip-example-pickers">
        <label>
          <span>{t.example.type}</span>
          <select
            value={type?.id ?? ''}
            onChange={(event) => setTypeId(event.target.value)}
            disabled={activeTypes.length === 0}
          >
            {activeTypes.map((item) => (
              <option key={item.id} value={item.id}>
                {locale === 'vi-VN' ? item.nameVi : item.nameEn}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>{t.example.level}</span>
          <select
            value={level?.id ?? ''}
            onChange={(event) => setLevelId(event.target.value)}
            disabled={activeLevels.length === 0}
          >
            {activeLevels.map((item) => (
              <option key={item.id} value={item.id}>
                {locale === 'vi-VN' ? item.nameVi : item.nameEn} ×
                {number.format(item.coefficient)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!type ? <p className="adm-ip-muted">{t.example.noType}</p> : null}
      {!level ? <p className="adm-ip-muted">{t.example.noLevel}</p> : null}
      {type && level && !params ? (
        <p className="adm-ip-muted" role="status">
          {t.example.invalid}
        </p>
      ) : null}
      {result ? (
        <table className="adm-ip-example-table">
          <tbody>
            {result.lines.map((line) => (
              <tr key={line.kind}>
                <th scope="row">
                  {t.example.lines[line.kind]}
                  <small>
                    {number.format(line.quantity)} {t.example.units[UNIT_KEY[line.kind]]} ×{' '}
                    {formatVnd(line.unitPrice)}
                  </small>
                </th>
                <td className="odm-mono">{formatVnd(line.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{t.example.total}</th>
              <td className="odm-mono" data-testid="ip-example-total">
                {formatVnd(result.total)}
              </td>
            </tr>
          </tfoot>
        </table>
      ) : null}
    </aside>
  )
}
