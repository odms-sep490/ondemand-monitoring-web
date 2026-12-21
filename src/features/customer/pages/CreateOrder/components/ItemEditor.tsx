import {
  AimOutlined,
  CheckCircleFilled,
  DeleteOutlined,
  DownOutlined,
  PlusOutlined,
  UpOutlined,
  WarningFilled,
} from '@ant-design/icons'
import { Button } from 'antd'
import { useMemo, useState } from 'react'

import { useI18n } from '../../../../../shared/i18n'
import type { ItemPricingCatalog } from '../../../api/itemPricingApi'
import {
  createItemDraft,
  formatQuantity,
  formatVnd,
  isPinInsideArea,
  validateItem,
  type ItemIssue,
} from '../../../lib/createOrder/itemPricing'
import {
  formatAreaM2,
  coverageAreaMetrics,
} from '../../../lib/createOrder/coverageGeometry'
import type {
  CoverageAreaGeometry,
  GeoPosition,
  MonitoringItemDraft,
} from '../../../lib/createOrder/types'
import { ItemPinMap } from './ItemPinMap'
import { itemQuoteStepMessages } from './ItemQuoteStep.messages'
import './ItemQuoteStep.css'

type Props = {
  area: CoverageAreaGeometry | null
  items: MonitoringItemDraft[]
  onChange: (items: MonitoringItemDraft[]) => void
  catalog: ItemPricingCatalog | null
  catalogLoading: boolean
  catalogError: boolean
  onReloadCatalog: () => void
  /** Show every validation problem (after a blocked "continue"). */
  showIssues: boolean
  disabled?: boolean
  onEditArea: () => void
}

/** Left column: area summary, map with item pins and one editable card per item. */
export function ItemEditor(p: Props) {
  const { t, lang } = useI18n(itemQuoteStepMessages)
  const [placingId, setPlacingId] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [pickError, setPickError] = useState(false)
  const catalog = p.catalog
  const metrics = coverageAreaMetrics(p.area)
  const placingItem = p.items.find((item) => item.id === placingId)

  const issuesById = useMemo(
    () =>
      Object.fromEntries(
        p.items.map((item) => [item.id, validateItem(item, p.area, p.catalog)]),
      ) as Record<string, ItemIssue[]>,
    [p.items, p.area, p.catalog],
  )

  function patch(id: string, change: Partial<MonitoringItemDraft>) {
    p.onChange(p.items.map((item) => (item.id === id ? { ...item, ...change } : item)))
  }

  function addItem() {
    const draft = createItemDraft(p.items.length + 1, p.catalog, t.itemDefaultName)
    p.onChange([...p.items, draft])
    setSelectedId(draft.id)
    setPlacingId(draft.id)
    setPickError(false)
  }

  function removeItem(id: string) {
    p.onChange(p.items.filter((item) => item.id !== id))
    if (placingId === id) setPlacingId(null)
    if (selectedId === id) setSelectedId(null)
  }

  function pick(position: GeoPosition) {
    if (!placingId) return
    if (!isPinInsideArea(position, p.area)) {
      setPickError(true)
      return
    }
    setPickError(false)
    patch(placingId, { pin: position })
    setPlacingId(null)
  }

  function startPlacing(id: string) {
    setPlacingId(id)
    setSelectedId(id)
    setPickError(false)
    setCollapsed((c) => ({ ...c, [id]: false }))
  }

  return (
    <div className="iq-editor" aria-label={t.editorLabel}>
      <section className="iq-card iq-area">
        <div className="iq-area__info">
          <h2>{t.areaTitle}</h2>
          {metrics ? (
            <p className="iq-area__value">
              {t.areaValue}: <strong>{formatAreaM2(metrics.areaM2)}</strong>
              <span> ({formatQuantity(metrics.areaM2 / 10_000)} {t.areaUnit})</span>
            </p>
          ) : (
            <p className="iq-area__missing" role="alert">{t.areaMissing}</p>
          )}
        </div>
        <Button onClick={p.onEditArea}>{t.areaChange}</Button>
      </section>

      <section className="iq-card iq-mapcard">
        {placingItem && (
          <div className={`iq-banner${pickError ? ' is-error' : ''}`} role={pickError ? 'alert' : 'status'}>
            <AimOutlined aria-hidden="true" />
            <span>{pickError ? t.pinOutsideToast : t.placingBanner(placingItem.name)}</span>
            <Button size="small" onClick={() => { setPlacingId(null); setPickError(false) }}>
              {t.cancelPlacing}
            </Button>
          </div>
        )}
        <ItemPinMap
          area={p.area}
          label={t.mapLabel}
          selectedId={selectedId}
          placing={Boolean(placingId)}
          items={p.items.map((item, index) => ({
            id: item.id,
            label: item.name.trim() || t.itemFallback(index + 1),
            pin: item.pin,
            invalid: Boolean(item.pin) && !isPinInsideArea(item.pin, p.area),
          }))}
          onPick={pick}
          onSelect={(id) => { setSelectedId(id); setCollapsed((c) => ({ ...c, [id]: false })) }}
        />
      </section>

      <section className="iq-items">
        <div className="iq-items__head">
          <div>
            <h2>{t.itemsTitle}</h2>
            <p>{t.itemsHint}</p>
          </div>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={addItem}
            disabled={p.disabled || !p.area || !p.catalog}
          >
            {t.addItem}
          </Button>
        </div>

        {p.catalogLoading && !p.catalog && <p className="iq-state" role="status">{t.catalogLoading}</p>}
        {p.catalogError && (
          <div className="iq-state is-error" role="alert">
            <span>{t.catalogError}</span>
            <Button size="small" onClick={p.onReloadCatalog}>{t.retry}</Button>
          </div>
        )}
        {!p.items.length && !p.catalogLoading && !p.catalogError && (
          <p className="iq-empty">{t.emptyItems}</p>
        )}

        {catalog &&
          p.items.map((item, index) => {
            const issues = issuesById[item.id] ?? []
            const open = !collapsed[item.id]
            const visible = p.showIssues ? issues : issues.filter((i) => i === 'pinOutside')
            return (
              <article
                key={item.id}
                className={`iq-item${selectedId === item.id ? ' is-selected' : ''}${issues.length ? ' has-issues' : ''}`}
              >
                <header className="iq-item__head">
                  <span className="iq-item-index">{index + 1}</span>
                  <input
                    className="co-input iq-item__name"
                    aria-label={`${t.fieldName} ${index + 1}`}
                    value={item.name}
                    maxLength={200}
                    onChange={(e) => patch(item.id, { name: e.target.value })}
                    onFocus={() => setSelectedId(item.id)}
                  />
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
                    onClick={() => removeItem(item.id)}
                    disabled={p.disabled}
                  />
                </header>

                {open && (
                  <div className="iq-item__body">
                    <FieldError show={visible.includes('name')} text={t.issues.name} />
                    <fieldset className="iq-field">
                      <legend>{t.fieldType}</legend>
                      <p className="iq-hint">{t.fieldTypeHint}</p>
                      <div className="iq-types" role="radiogroup" aria-label={t.fieldType}>
                        {catalog.observationTypes.map((type) => {
                          const selected = type.code === item.observationTypeCode
                          return (
                            <button
                              key={type.code}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              className={`iq-type${selected ? ' is-selected' : ''}`}
                              onClick={() => patch(item.id, { observationTypeCode: type.code })}
                            >
                              <span className="iq-type__name">{lang === 'vi' ? type.nameVi : type.nameEn}</span>
                              {type.description && <span className="iq-type__desc">{type.description}</span>}
                              <span className="iq-type__price">
                                {t.basePrice}: <strong>{formatVnd(type.basePrice)}</strong>
                              </span>
                            </button>
                          )
                        })}
                      </div>
                      <FieldError show={visible.includes('type')} text={t.issues.type} />
                    </fieldset>

                    <div className="iq-grid">
                      <label className="iq-field">
                        <span>{t.fieldHeight}</span>
                        <input
                          className="co-input"
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step="any"
                          value={item.heightM ?? ''}
                          onChange={(e) =>
                            patch(item.id, { heightM: e.target.value === '' ? null : Number(e.target.value) })
                          }
                        />
                        <small className="iq-hint">{t.fieldHeightHint(formatQuantity(catalog.parameters.heightMaxM))}</small>
                        <FieldError show={visible.includes('height')} text={t.issues.height} />
                        <FieldError show={visible.includes('heightMax')} text={t.issues.heightMax} />
                      </label>
                      <label className="iq-field">
                        <span>{t.fieldPhotos}</span>
                        <input
                          className="co-input"
                          type="number"
                          inputMode="numeric"
                          min={catalog.parameters.photoMin}
                          step={1}
                          value={item.photoCount}
                          onChange={(e) => patch(item.id, { photoCount: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
                        />
                        <small className="iq-hint">{t.fieldPhotosHint(formatQuantity(catalog.parameters.photoMin))}</small>
                        <FieldError show={visible.includes('photoMin')} text={t.issues.photoMin} />
                      </label>
                    </div>

                    <label className="iq-field">
                      <span>{t.fieldDescription}</span>
                      <textarea
                        className="co-input"
                        rows={3}
                        maxLength={2000}
                        placeholder={t.fieldDescriptionPlaceholder}
                        value={item.monitoringDescription}
                        onChange={(e) => patch(item.id, { monitoringDescription: e.target.value })}
                      />
                      <FieldError show={visible.includes('description')} text={t.issues.description} />
                    </label>

                    <label className="iq-field">
                      <span>{t.fieldReference}</span>
                      <input
                        className="co-input"
                        type="url"
                        maxLength={1000}
                        placeholder={t.fieldReferencePlaceholder}
                        value={item.referenceImageUrl}
                        onChange={(e) => patch(item.id, { referenceImageUrl: e.target.value })}
                      />
                    </label>

                    <fieldset className="iq-field">
                      <legend>{t.fieldClips}</legend>
                      {item.clipSeconds.length === 0 && <p className="iq-hint">{t.noClips}</p>}
                      {item.clipSeconds.map((seconds, clipIndex) => (
                        <div className="iq-clip" key={clipIndex}>
                          <label>
                            <span>{t.clipItem(clipIndex + 1)}</span>
                            <input
                              className="co-input"
                              type="number"
                              inputMode="numeric"
                              min={1}
                              step={1}
                              value={Number.isFinite(seconds) ? seconds : ''}
                              onChange={(e) =>
                                patch(item.id, {
                                  clipSeconds: item.clipSeconds.map((value, i) =>
                                    i === clipIndex ? Math.floor(Number(e.target.value) || 0) : value,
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
                              patch(item.id, { clipSeconds: item.clipSeconds.filter((_, i) => i !== clipIndex) })
                            }
                          />
                        </div>
                      ))}
                      <FieldError show={visible.includes('clip')} text={t.issues.clip} />
                      <Button
                        size="small"
                        icon={<PlusOutlined />}
                        onClick={() =>
                          patch(item.id, {
                            clipSeconds: [...item.clipSeconds, catalog.parameters.clipBlockSeconds],
                          })
                        }
                      >
                        {t.addClip}
                      </Button>
                    </fieldset>

                    <div className="iq-pinrow">
                      <Button icon={<AimOutlined />} onClick={() => startPlacing(item.id)} disabled={!p.area}>
                        {item.pin ? t.movePin : t.placePin}
                      </Button>
                      {item.pin && (
                        <span className="iq-hint">
                          {t.pinSet(item.pin[1].toFixed(6), item.pin[0].toFixed(6))}
                        </span>
                      )}
                      <FieldError show={visible.includes('geometry')} text={t.issues.geometry} />
                      <FieldError show={visible.includes('pinOutside')} text={t.issues.pinOutside} />
                    </div>
                  </div>
                )}
              </article>
            )
          })}
      </section>
    </div>
  )
}

function FieldError({ show, text }: { show: boolean; text: string }) {
  if (!show) return null
  return (
    <span className="iq-error" role="alert">
      {text}
    </span>
  )
}
