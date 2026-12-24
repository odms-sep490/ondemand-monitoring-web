import { resizePhotoDescriptions } from '../customer/lib/createOrder/photos'
import { Button } from 'antd'
import { useMemo, useState } from 'react'

import { useI18n } from '../../shared/i18n'
import type { ItemPricingCatalog } from '../customer/api/itemPricingApi'
import { toClips } from '../customer/lib/createOrder/clips'
import { createDefaultForm } from '../customer/lib/createOrder/draftStorage'
import { areaToHectares, formatQuantity } from '../customer/lib/createOrder/itemPricing'
import { pricingConfigMessages } from '../customer/lib/createOrder/pricingConfig'
import type { CoverageAreaGeometry, FormState, UpdateField } from '../customer/lib/createOrder/types'
import { ClipDescriptionInput } from '../customer/pages/CreateOrder/components/ClipDescriptionInput'
import { MonitoringSetupStep } from '../customer/pages/CreateOrder/components/MonitoringSetupStep'
import type { ItemQuoteState } from '../customer/pages/CreateOrder/hooks/useItemQuote'
import '../customer/pages/CreateOrder/CreateOrder.css'
import '../customer/pages/CreateOrder/CreateOrder.refinement.css'
import type { MonitoringItemInfo } from '../manager/types/itemPricing'
import {
  DEFAULT_DIFFICULTY,
  expansionIssue,
  type Difficulty,
  type ExtraWork,
  type Increment,
} from './extraWork'
import { supplementaryMessages } from './supplementary.messages'

/** No live price here: the server prices supplementary work with the order's locked price list. */
const NO_QUOTE: ItemQuoteState = {
  status: 'idle',
  breakdown: null,
  areaHa: null,
  itemIds: [],
  footprintAreaM2ById: {},
  error: undefined,
  retry: () => {},
}

function areaForm(area: CoverageAreaGeometry): FormState {
  const ring = area.coordinates[0].slice(0, -1)
  const mean = (axis: 0 | 1) => String(ring.reduce((sum, point) => sum + point[axis], 0) / ring.length)
  return {
    ...createDefaultForm(),
    longitude: mean(0),
    latitude: mean(1),
    locationStatus: 'confirmed',
    locationSource: 'restored',
    locationConfirmedAt: new Date().toISOString(),
    coverageArea: area,
    coverageAreaShape: 'POLYGON',
  }
}

export function ExtraWorkFields({
  work,
  onChange,
  orderItems,
  area,
  catalog,
  catalogLoading,
  catalogError,
  catalogNotConfigured,
  onReloadCatalog,
  withDifficulty = false,
  disabled,
}: {
  work: ExtraWork
  onChange: (work: ExtraWork) => void
  orderItems: MonitoringItemInfo[]
  area: CoverageAreaGeometry | null
  catalog: ItemPricingCatalog | null
  catalogLoading: boolean
  catalogError: boolean
  catalogNotConfigured?: boolean
  onReloadCatalog: () => void
  /** Staff set the difficulty of new items. */
  withDifficulty?: boolean
  disabled?: boolean
}) {
  const { t, lang } = useI18n(supplementaryMessages)
  const { t: pricing } = useI18n(pricingConfigMessages)
  const [showMap, setShowMap] = useState(work.items.length > 0)
  const initial = useMemo(() => (area ? areaForm(area) : null), [area])
  const [edited, setEdited] = useState<FormState | null>(null)
  const expansion = work.expansion ?? null
  const base = edited ?? initial
  // While expanding, the area being drawn lives in `work`; the rest of the map form stays local.
  const form = base && expansion ? { ...base, coverageArea: expansion.polygon } : base
  const update: UpdateField = (field, value) => {
    if (expansion && field === 'coverageArea') {
      onChange({ ...work, expansion: { polygon: value as CoverageAreaGeometry | null } })
    } else setEdited((current) => ({ ...(current ?? initial!), [field]: value }))
  }
  const toggleExpansion = (on: boolean) => {
    setEdited(null)
    if (on) setShowMap(true)
    onChange({ ...work, expansion: on ? { polygon: area } : null })
  }
  const oldHa = areaToHectares(area)
  const newHa = expansion ? areaToHectares(expansion.polygon) : null
  const issue = expansion && area ? expansionIssue(area, expansion.polygon) : null
  const itemName = (name: string | null | undefined, index: number) => name?.trim() || t.itemFallback(index)

  const setIncrement = (id: string, value: Increment) =>
    onChange({ ...work, increments: { ...work.increments, [id]: value } })
  const setDifficulty = (id: string, value: Difficulty) =>
    onChange({ ...work, difficulty: { ...work.difficulty, [id]: value } })

  return (
    <div className="sup-stack">
      {catalogNotConfigured && !showMap && !expansion && (
        <p className="od-notice is-warning" role="alert">{pricing.notConfigured}</p>
      )}
      {orderItems.length > 0 && (
        <fieldset className="sup-form" disabled={disabled}>
          <legend>{t.incrementsTitle}</legend>
          {orderItems.map((item) => {
            const name = itemName(item.name, item.index)
            const value = work.increments[item.id] ?? { photos: 0, clips: [] }
            return (
              <div key={item.id} className="sup-increment">
                <strong>{name}</strong>
                <span className="sup-muted">{t.currentQuantity(item.photoCount, toClips(item.clips, item.clipSeconds).length)}</span>
                <label className="sup-field">
                  <span>{t.photosFor(name)}</span>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    step={1}
                    value={value.photos}
                    onChange={(e) =>
                      setIncrement(item.id, {
                        ...value,
                        photos: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                        photoDescriptions: resizePhotoDescriptions(
                          value.photoDescriptions ?? [],
                          Math.max(0, Math.floor(Number(e.target.value) || 0)),
                        ),
                      })
                    }
                  />
                </label>
                {resizePhotoDescriptions(value.photoDescriptions ?? [], value.photos).map((text, photoIndex) => (
                  <label key={`photo-${photoIndex}`} className="sup-field">
                    <span>{t.photoDescription(name, photoIndex + 1)}</span>
                    <input
                      maxLength={500}
                      placeholder={t.photoDescriptionPlaceholder}
                      value={text}
                      onChange={(e) =>
                        setIncrement(item.id, {
                          ...value,
                          photoDescriptions: resizePhotoDescriptions(value.photoDescriptions ?? [], value.photos).map(
                            (old, i) => (i === photoIndex ? e.target.value : old),
                          ),
                        })
                      }
                    />
                  </label>
                ))}
                {value.clips.map(({ seconds, description }, index) => (
                  <div key={index} className="sup-clip">
                    <input
                      type="number"
                      min={1}
                      max={3600}
                      aria-label={t.clipSeconds(name, index + 1)}
                      value={seconds || ''}
                      onChange={(e) =>
                        setIncrement(item.id, {
                          ...value,
                          clips: value.clips.map((old, i) => (i === index ? { ...old, seconds: Number(e.target.value) } : old)),
                        })
                      }
                    />
                    <Button
                      size="small"
                      aria-label={t.removeClip(name, index + 1)}
                      onClick={() => setIncrement(item.id, { ...value, clips: value.clips.filter((_, i) => i !== index) })}
                    >
                      ×
                    </Button>
                    <ClipDescriptionInput
                      number={index + 1}
                      owner={name}
                      value={description}
                      onChange={(text) =>
                        setIncrement(item.id, {
                          ...value,
                          clips: value.clips.map((old, i) => (i === index ? { ...old, description: text } : old)),
                        })
                      }
                    />
                  </div>
                ))}
                <div>
                  <Button
                    size="small"
                    aria-label={t.addClip(name)}
                    disabled={disabled || !catalog || value.clips.length >= 20}
                    onClick={() =>
                      setIncrement(item.id, {
                        ...value,
                        clips: [...value.clips, { seconds: catalog!.parameters.clipBlockSeconds, description: '' }],
                      })
                    }
                  >
                    {t.addClipShort}
                  </Button>
                </div>
              </div>
            )
          })}
        </fieldset>
      )}

      {area && form && (
        <section className="sup-stack" aria-label={t.newItemsTitle}>
          <strong>{t.newItemsTitle}</strong>
          <p className="sup-muted">{t.newItemsHint}</p>
          <label className="sup-toggle">
            <input
              type="checkbox"
              checked={Boolean(expansion)}
              disabled={disabled}
              onChange={(e) => toggleExpansion(e.target.checked)}
            />
            <span>{t.expandArea}</span>
          </label>
          {expansion && (
            <>
              <p className="sup-muted">{t.expandHint}</p>
              {oldHa !== null && (
                <p role="status">
                  <strong>{t.areaChange(formatQuantity(oldHa), newHa === null ? '—' : formatQuantity(newHa))}</strong>
                </p>
              )}
              {issue && <p className="od-notice is-warning" role="alert">{t.expansionIssue[issue]}</p>}
            </>
          )}
          {showMap || expansion ? (
            <MonitoringSetupStep
              key={expansion ? 'expand' : 'items'}
              itemsOnly
              areaEditing={Boolean(expansion)}
              referenceArea={expansion ? area : null}
              form={form}
              errors={{}}
              update={update}
              items={work.items}
              onItemsChange={(items) => onChange({ ...work, items })}
              catalog={catalog}
              catalogLoading={catalogLoading}
              catalogError={catalogError}
              catalogNotConfigured={catalogNotConfigured}
              onReloadCatalog={onReloadCatalog}
              quote={NO_QUOTE}
              showIssues={work.items.length > 0}
              disabled={disabled}
            />
          ) : (
            <div>
              <Button disabled={disabled} onClick={() => setShowMap(true)}>{t.addNewItems}</Button>
            </div>
          )}
        </section>
      )}

      {withDifficulty &&
        work.items.map((item, index) => {
          const name = itemName(item.name, index + 1)
          const value = work.difficulty[item.id] ?? { code: DEFAULT_DIFFICULTY, reason: '' }
          return (
            <div key={item.id} className="sup-form">
              <label className="sup-field">
                <span>{t.difficulty(name)}</span>
                <select
                  value={value.code}
                  disabled={disabled}
                  onChange={(e) => setDifficulty(item.id, { ...value, code: e.target.value })}
                >
                  {(catalog?.difficultyLevels ?? []).map((level) => (
                    <option key={level.code} value={level.code}>
                      {lang === 'vi' ? level.nameVi : level.nameEn}
                    </option>
                  ))}
                </select>
              </label>
              {value.code !== DEFAULT_DIFFICULTY && (
                <label className="sup-field">
                  <span>{t.difficultyReason(name)}</span>
                  <input
                    maxLength={500}
                    value={value.reason}
                    disabled={disabled}
                    aria-invalid={!value.reason.trim() || undefined}
                    onChange={(e) => setDifficulty(item.id, { ...value, reason: e.target.value })}
                  />
                </label>
              )}
            </div>
          )
        })}
    </div>
  )
}
