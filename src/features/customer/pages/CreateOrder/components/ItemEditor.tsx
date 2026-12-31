import {
  AimOutlined,
  BorderOutlined,
  CheckCircleFilled,
  DeleteOutlined,
  DownOutlined,
  EnvironmentOutlined,
  PlusOutlined,
  UpOutlined,
  WarningFilled,
} from '@ant-design/icons'
import { Button } from 'antd'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'

import { useI18n } from '../../../../../shared/i18n'
import type { ItemPricingCatalog } from '../../../api/itemPricingApi'
import {
  formatQuantity,
  formatVnd,
  isPinInsideArea,
  ITEM_LIMITS,
  validateItem,
  type ItemIssue,
} from '../../../lib/createOrder/itemPricing'
import { pricingConfigMessages } from '../../../lib/createOrder/pricingConfig'
import { isValidCoverageArea } from '../../../lib/createOrder/coverageGeometry'
import {
  footprintAreaM2,
  footprintVertices,
  formatFootprintArea,
} from '../../../lib/createOrder/footprint'
import type {
  CoverageAreaGeometry,
  GeoPosition,
  MonitoringItemDraft,
} from '../../../lib/createOrder/types'
import { PHOTO_DESCRIPTION_MAX, photoDescriptionsOf, resizePhotoDescriptions } from '../../../lib/createOrder/photos'
import { ClipDescriptionInput } from './ClipDescriptionInput'
import { useGuide } from './guidance'
import { guidanceMessages } from './guidance.messages'
import { itemQuoteStepMessages } from './ItemQuoteStep.messages'
import './ItemQuoteStep.css'

type Props = {
  area: CoverageAreaGeometry | null
  items: MonitoringItemDraft[]
  catalog: ItemPricingCatalog | null
  catalogLoading: boolean
  catalogError: boolean
  catalogNotConfigured?: boolean
  onReloadCatalog: () => void
  /** Show every validation problem (after a blocked "continue"). */
  showIssues: boolean
  disabled?: boolean
  selectedId: string | null
  onSelect: (id: string) => void
  onPatch: (id: string, change: Partial<MonitoringItemDraft>) => void
  onRemove: (id: string) => void
  onAddItem: () => void
  onStartPin: (id: string) => void
  onStartFootprint: (id: string) => void
  /** Server-measured footprint areas (m²) from the live quotation; the local measurement is the fallback. */
  footprintAreaM2ById: Record<string, number | null>
  /** Catalog base prices do not apply when the order's locked price list is used. */
  hidePrices?: boolean
}

/** Item list under the map: one editable card per item; selecting a card highlights the item on the map. */
export function ItemEditor(p: Props) {
  const { t, lang } = useI18n(itemQuoteStepMessages)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const catalog = p.catalog
  const { t: g } = useI18n(guidanceMessages)
  const { guide, toast } = useGuide()
  const { t: pricing } = useI18n(pricingConfigMessages)

  /** Runs a map-related action, or says what has to happen first. */
  function whenReady(action: () => void) {
    if (p.disabled) guide(g.submitting)
    else if (!isValidCoverageArea(p.area)) guide(g.needArea, '[data-guide="mode-area"]')
    else action()
  }

  function addItem() {
    whenReady(() => {
      if (p.catalogNotConfigured) guide(pricing.notConfigured)
      else if (!p.catalog) guide(p.catalogError ? g.catalogError : g.catalogLoading, '.iq-state button')
      else if (p.items.length >= ITEM_LIMITS.maxItems) guide(g.maxItems)
      else p.onAddItem()
    })
  }

  const issuesById = useMemo(
    () =>
      Object.fromEntries(
        p.items.map((item) => [item.id, validateItem(item, p.area, p.catalog)]),
      ) as Record<string, ItemIssue[]>,
    [p.items, p.area, p.catalog],
  )

  return (
    <section className="iq-items" id="co-items" aria-label={t.itemsTitle}>
      <div className="iq-items__head">
        <div>
          <h2>{t.itemsTitle}</h2>
          <p>{t.itemsHint}</p>
        </div>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          data-guide="add-item"
          onClick={addItem}
        >
          {t.addItem}
        </Button>
      </div>
      {p.items.length >= ITEM_LIMITS.maxItems && <p className="iq-hint" role="status">{t.maxItemsReached}</p>}

      {p.catalogLoading && !p.catalog && <p className="iq-state" role="status">{t.catalogLoading}</p>}
      {p.catalogError && (
        <div className="iq-state is-error" role="alert">
          <span>{t.catalogError}</span>
          <Button size="small" onClick={p.onReloadCatalog}>{t.retry}</Button>
        </div>
      )}
      {p.catalogNotConfigured && (
        <div className="iq-state is-error" role="alert">
          <strong>{pricing.notConfigured}</strong>
          <Button size="small" onClick={p.onReloadCatalog}>{t.retry}</Button>
        </div>
      )}
      {!p.items.length && !p.catalogLoading && !p.catalogError && !p.catalogNotConfigured && (
        <p className="iq-empty">{p.area ? t.emptyItems : t.areaMissing}</p>
      )}

      {catalog &&
        p.items.map((item, index) => {
          const issues = issuesById[item.id] ?? []
          const open = !collapsed[item.id]
          const visible = p.showIssues
            ? issues
            : issues.filter((i) => ALWAYS_VISIBLE.includes(i))
          const areaM2 = p.footprintAreaM2ById[item.id] ?? footprintAreaM2(item.footprint)
          const geometry = item.pin && item.footprint ? t.geometryBoth : item.footprint ? t.geometryArea : item.pin ? t.geometryPoint : t.geometryNone
          return (
            <article
              key={item.id}
              data-item-id={item.id}
              className={`iq-item${p.selectedId === item.id ? ' is-selected' : ''}${issues.length ? ' has-issues' : ''}`}
              onFocusCapture={() => p.onSelect(item.id)}
              onClick={() => p.onSelect(item.id)}
            >
              <header className="iq-item__head">
                <span className="iq-item-index">{index + 1}</span>
                <input
                  className="co-input iq-item__name"
                  aria-label={`${t.fieldName} ${index + 1}`}
                  value={item.name}
                  aria-invalid={issues.includes('nameTooLong') || undefined}
                  onChange={(e) => p.onPatch(item.id, { name: e.target.value })}
                />
                <span className={`iq-geometry${item.pin || item.footprint ? '' : ' is-empty'}`}>
                  <EnvironmentOutlined aria-hidden="true" />
                  {geometry}
                  {item.footprint && areaM2 !== null && <strong>{formatFootprintArea(areaM2)}</strong>}
                </span>
                <span className={`iq-item__status${issues.length ? '' : ' is-ok'}`}>
                  {issues.length ? <WarningFilled aria-hidden="true" /> : <CheckCircleFilled aria-hidden="true" />}
                  {issues.length ? t.itemSummaryIncomplete : ''}
                </span>
                <Button
                  type="text"
                  aria-label={open ? t.collapse : t.expand}
                  aria-expanded={open}
                  icon={open ? <UpOutlined /> : <DownOutlined />}
                  onClick={() => setCollapsed((c) => ({ ...c, [item.id]: open }))}
                />
                <Button
                  type="text"
                  danger
                  aria-label={`${t.deleteItem} ${index + 1}`}
                  icon={<DeleteOutlined />}
                  onClick={() => (p.disabled ? guide(g.submitting) : p.onRemove(item.id))}
                />
              </header>

                {open && (
                  <div className="iq-item__body">
                    <FieldError show={visible.includes('name')} text={t.issues.name} />
                    <FieldError show={visible.includes('nameTooLong')} text={t.issues.nameTooLong} />
                    <fieldset className="iq-field">
                      <legend>{t.fieldType}</legend>
                      <p className="iq-hint">{t.fieldTypeHint}</p>
                      <ObservationTypeRadios
                        label={t.fieldType}
                        types={catalog.observationTypes}
                        value={item.observationTypeCode}
                        lang={lang}
                        basePriceLabel={p.hidePrices ? null : t.basePrice}
                        onChange={(code) => p.onPatch(item.id, { observationTypeCode: code })}
                      />
                      <FieldError show={visible.includes('type')} text={t.issues.type} />
                    </fieldset>

                    <div className="iq-grid">
                      <div className="iq-field">
                        <span>{t.fieldHeight}</span>
                        <input
                          className="co-input"
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step="any"
                          aria-label={t.fieldHeight}
                          disabled={Boolean(item.noHeight)}
                          value={item.noHeight ? '' : (item.heightM ?? '')}
                          onChange={(e) =>
                            p.onPatch(item.id, { heightM: e.target.value === '' ? null : Number(e.target.value) })
                          }
                        />
                        <span className="iq-check">
                          <input
                            id={`no-height-${item.id}`}
                            type="checkbox"
                            checked={Boolean(item.noHeight)}
                            onChange={(e) => p.onPatch(item.id, { noHeight: e.target.checked, heightM: e.target.checked ? null : item.heightM })}
                          />
                          <label htmlFor={`no-height-${item.id}`}>{t.noHeight}</label>
                        </span>
                        <small className="iq-hint">
                          {item.noHeight ? t.noHeightHint : t.fieldHeightHint(formatQuantity(catalog.parameters.heightMaxM))}
                        </small>
                        <FieldError show={visible.includes('height')} text={t.issues.height} />
                        <FieldError show={visible.includes('heightMax')} text={t.issues.heightMax} />
                      </div>
                      <label className="iq-field">
                        <span>{t.fieldPhotos}</span>
                        <input
                          className="co-input"
                          type="number"
                          inputMode="numeric"
                          min={catalog.parameters.photoMin}
                          max={ITEM_LIMITS.photoMax}
                          step={1}
                          value={item.photoCount}
                          onChange={(e) => {
                            const photoCount = Math.max(0, Math.floor(Number(e.target.value) || 0))
                            p.onPatch(item.id, {
                              photoCount,
                              photoDescriptions: resizePhotoDescriptions(photoDescriptionsOf(item), photoCount),
                            })
                          }}
                        />
                        <small className="iq-hint">{t.fieldPhotosHint(formatQuantity(catalog.parameters.photoMin))}</small>
                        <FieldError show={visible.includes('photoMin')} text={t.issues.photoMin} />
                        <FieldError show={visible.includes('photoMax')} text={t.issues.photoMax} />
                      </label>
                    </div>

                    {item.photoCount > 0 && (
                      <fieldset className="iq-field iq-photo-list">
                        <legend>{t.photoListLabel}</legend>
                        {photoDescriptionsOf(item).map((text, photoIndex) => (
                          <label className="iq-photo" key={photoIndex}>
                            <span>{t.photoItem(photoIndex + 1)}</span>
                            <input
                              className="co-input"
                              maxLength={PHOTO_DESCRIPTION_MAX}
                              placeholder={t.photoPlaceholder}
                              aria-invalid={(visible.includes('photoDescription') && !text.trim()) || undefined}
                              value={text}
                              onChange={(e) =>
                                p.onPatch(item.id, {
                                  photoDescriptions: photoDescriptionsOf(item).map((value, i) =>
                                    i === photoIndex ? e.target.value : value,
                                  ),
                                })
                              }
                            />
                          </label>
                        ))}
                        <FieldError show={visible.includes('photoDescription')} text={t.issues.photoDescription} />
                        <FieldError show={visible.includes('photoDescriptionTooLong')} text={t.issues.photoDescriptionTooLong} />
                      </fieldset>
                    )}

                    <label className="iq-field">
                      <span>{t.fieldDescription}</span>
                      <textarea
                        className="co-input"
                        rows={3}
                        aria-invalid={issues.includes('descriptionTooLong') || undefined}
                        placeholder={t.fieldDescriptionPlaceholder}
                        value={item.monitoringDescription}
                        onChange={(e) => p.onPatch(item.id, { monitoringDescription: e.target.value })}
                      />
                      <FieldError show={visible.includes('description')} text={t.issues.description} />
                      <FieldError show={visible.includes('descriptionTooLong')} text={t.issues.descriptionTooLong} />
                    </label>

                    <label className="iq-field">
                      <span>{t.fieldReference}</span>
                      <input
                        className="co-input"
                        type="url"
                        maxLength={1000}
                        placeholder={t.fieldReferencePlaceholder}
                        value={item.referenceImageUrl}
                        onChange={(e) => p.onPatch(item.id, { referenceImageUrl: e.target.value })}
                      />
                    </label>

                    <fieldset className="iq-field">
                      <legend>{t.fieldClips}</legend>
                      {item.clips.length === 0 && <p className="iq-hint">{t.noClips}</p>}
                      {item.clips.map(({ seconds, description }, clipIndex) => (
                        <div className="iq-clip" key={clipIndex}>
                          <label>
                            <span>{t.clipItem(clipIndex + 1)}</span>
                            <input
                              className="co-input"
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={ITEM_LIMITS.clipSecondsMax}
                              step={1}
                              value={Number.isFinite(seconds) ? seconds : ''}
                              onChange={(e) =>
                                p.onPatch(item.id, {
                                  clips: item.clips.map((clip, i) =>
                                    i === clipIndex ? { ...clip, seconds: Math.floor(Number(e.target.value) || 0) } : clip,
                                  ),
                                })
                              }
                            />
                            <em>{t.clipSecondsLabel}</em>
                          </label>
                          <Button
                            type="text"
                            danger
                            aria-label={`${t.removeClip} ${clipIndex + 1}`}
                            icon={<DeleteOutlined />}
                            onClick={() =>
                              p.onPatch(item.id, { clips: item.clips.filter((_, i) => i !== clipIndex) })
                            }
                          />
                          <ClipDescriptionInput
                            number={clipIndex + 1}
                            value={description}
                            onChange={(text) =>
                              p.onPatch(item.id, {
                                clips: item.clips.map((clip, i) => (i === clipIndex ? { ...clip, description: text } : clip)),
                              })
                            }
                          />
                        </div>
                      ))}
                      <FieldError show={visible.includes('clip')} text={t.issues.clip} />
                      <FieldError show={visible.includes('clipMax')} text={t.issues.clipMax} />
                      <FieldError show={visible.includes('clipCount')} text={t.issues.clipCount} />
                      <FieldError show={visible.includes('clipDescriptionTooLong')} text={t.issues.clipDescriptionTooLong} />
                      <FieldError show={visible.includes('clipDescription')} text={t.issues.clipDescription} />
                      <Button
                        size="small"
                        icon={<PlusOutlined />}
                        onClick={() =>
                          item.clips.length >= ITEM_LIMITS.clipsMax
                            ? guide(g.maxClips)
                            : p.onPatch(item.id, {
                                clips: [...item.clips, { seconds: catalog.parameters.clipBlockSeconds, description: '' }],
                              })
                        }
                      >
                        {t.addClip}
                      </Button>
                    </fieldset>

                    <ItemCoordinates
                      item={item}
                      area={p.area}
                      submitting={Boolean(p.disabled)}
                      onApply={(position) => p.onPatch(item.id, { pin: position })}
                      onBlocked={whenReady}
                    />

                    <div className="iq-pinrow">
                      <Button icon={<AimOutlined />} onClick={() => whenReady(() => p.onStartPin(item.id))}>
                        {item.pin ? t.movePin : t.placePin}
                      </Button>
                      {item.pin && !item.footprint && (
                        <Button type="text" onClick={() => p.onPatch(item.id, { pin: null })}>
                          {t.removePin}
                        </Button>
                      )}
                      <Button icon={<BorderOutlined />} onClick={() => whenReady(() => p.onStartFootprint(item.id))}>
                        {item.footprint ? t.redrawFootprint : t.drawFootprint}
                      </Button>
                      {item.footprint && (
                        <Button type="text" onClick={() => p.onPatch(item.id, { footprint: null })}>
                          {t.removeFootprint}
                        </Button>
                      )}
                      {item.pin && (
                        <span className="iq-hint">{t.pinAt(item.pin[1].toFixed(6), item.pin[0].toFixed(6))}</span>
                      )}
                      <FieldError show={visible.includes('geometry')} text={t.issues.geometry} />
                      <FieldError show={visible.includes('pinOutside')} text={t.issues.pinOutside} />
                      <FieldError show={visible.includes('footprintInvalid')} text={t.issues.footprintInvalid} />
                      <FieldError show={visible.includes('footprintOutside')} text={t.issues.footprintOutside} />
                    </div>
                  </div>
                )}
            </article>
          )
        })}
      {toast}
    </section>
  )
}

type TypeOption = ItemPricingCatalog['observationTypes'][number]

/** Single-select card group with the radio keyboard model: one tab stop, arrows move and select. */
function ObservationTypeRadios({
  label,
  types,
  value,
  lang,
  basePriceLabel,
  onChange,
}: {
  label: string
  types: TypeOption[]
  value: string
  lang: 'vi' | 'en'
  basePriceLabel: string | null
  onChange: (code: string) => void
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const selectedIndex = types.findIndex((type) => type.code === value)
  const stop = selectedIndex >= 0 ? selectedIndex : 0

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (types.length === 0) return
    const current = refs.current.findIndex((node) => node === document.activeElement)
    const from = current >= 0 ? current : stop
    let target: number | null = null
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') target = (from + 1) % types.length
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') target = (from - 1 + types.length) % types.length
    else if (event.key === 'Home') target = 0
    else if (event.key === 'End') target = types.length - 1
    if (target === null) return
    event.preventDefault()
    onChange(types[target].code)
    refs.current[target]?.focus()
  }

  return (
    <div className="iq-types" role="radiogroup" aria-label={label} onKeyDown={onKeyDown}>
      {types.map((type, index) => {
        const selected = type.code === value
        return (
          <button
            key={type.code}
            ref={(node) => {
              refs.current[index] = node
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={index === stop ? 0 : -1}
            className={`iq-type${selected ? ' is-selected' : ''}`}
            onClick={() => onChange(type.code)}
          >
            <span className="iq-type__name">{lang === 'vi' ? type.nameVi : type.nameEn}</span>
            {type.description && <span className="iq-type__desc">{type.description}</span>}
            {basePriceLabel !== null && (
              <span className="iq-type__price">
                {basePriceLabel}: <strong>{formatVnd(type.basePrice)}</strong>
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** An item's coordinates: its pin, or the first corner of its outline. */
function itemCoordinates(item: MonitoringItemDraft): GeoPosition | null {
  return item.pin ?? footprintVertices(item.footprint)[0] ?? null
}

/** Latitude / longitude of one item, filled from the map and editable by keyboard (must be inside the area). */
function ItemCoordinates({
  item,
  area,
  submitting,
  onApply,
  onBlocked,
}: {
  item: MonitoringItemDraft
  area: CoverageAreaGeometry | null
  submitting: boolean
  onApply: (position: GeoPosition) => void
  onBlocked: (action: () => void) => void
}) {
  const { t } = useI18n(itemQuoteStepMessages)
  const position = itemCoordinates(item)
  const shownLat = position ? position[1].toFixed(6) : ''
  const shownLng = position ? position[0].toFixed(6) : ''
  const [lat, setLat] = useState(shownLat)
  const [lng, setLng] = useState(shownLng)
  const [error, setError] = useState<string | null>(null)
  const id = useRef(`item-coords-${Math.random().toString(36).slice(2, 8)}`).current

  // Follows the map: a new or moved pin, or an outline drawn again.
  useEffect(() => {
    setLat(shownLat)
    setLng(shownLng)
    setError(null)
  }, [shownLat, shownLng])

  function apply() {
    // Unchanged text keeps the full precision of the point clicked on the map.
    if (position && lat === shownLat && lng === shownLng) {
      setError(null)
      return
    }
    const latitude = lat.trim() === '' ? NaN : Number(lat.replace(',', '.'))
    const longitude = lng.trim() === '' ? NaN : Number(lng.replace(',', '.'))
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      setError(t.coordinatesInvalid)
      return
    }
    const next: GeoPosition = [longitude, latitude]
    if (!isPinInsideArea(next, area)) {
      setError(t.issues.pinOutside)
      return
    }
    setError(null)
    onApply(next)
  }

  function field(key: 'lat' | 'lng', label: string, value: string, setValue: (value: string) => void) {
    return (
      <label htmlFor={`${id}-${key}`}>
        <span>{label}</span>
        <input
          id={`${id}-${key}`}
          className="co-input"
          inputMode="decimal"
          value={value}
          readOnly={submitting}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            onBlocked(apply)
          }}
        />
      </label>
    )
  }

  return (
    <div className="iq-coords">
      <div
        className="iq-coords__fields"
        role="group"
        aria-label={t.coordinatesTitle}
        onBlur={(event) => {
          if (event.currentTarget.contains(event.relatedTarget)) return
          if (lat.trim() && lng.trim() && !submitting) apply()
        }}
      >
        {field('lat', t.latitude, lat, setLat)}
        {field('lng', t.longitude, lng, setLng)}
        <Button size="small" onClick={() => onBlocked(apply)}>
          {t.applyCoordinates}
        </Button>
      </div>
      {error && (
        <span id={`${id}-error`} className="iq-error" role="alert">
          {error}
        </span>
      )}
    </div>
  )
}

/** Problems that are shown as soon as they occur, not only after a blocked "continue". */
const ALWAYS_VISIBLE: ItemIssue[] = [
  'pinOutside',
  'footprintOutside',
  'footprintInvalid',
  'nameTooLong',
  'photoMax',
  'clipMax',
  'clipCount',
  'clipDescriptionTooLong',
  'photoDescriptionTooLong',
  'descriptionTooLong',
]

function FieldError({ show, text }: { show: boolean; text: string }) {
  if (!show) return null
  return (
    <span className="iq-error" role="alert">
      {text}
    </span>
  )
}
