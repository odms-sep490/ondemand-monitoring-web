import {
  AimOutlined,
  ArrowDownOutlined,
  ArrowLeftOutlined,
  ArrowRightOutlined,
  ArrowUpOutlined,
  BorderOutlined,
  CheckOutlined,
  DeleteOutlined,
  EnvironmentOutlined,
  PlusOutlined,
  SearchOutlined,
  UndoOutlined,
} from '@ant-design/icons'
import { Button } from 'antd'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

import { CoverageMetricInfo } from '../../../../../shared/components/coverage/CoverageMetricInfo'
import { useI18n } from '../../../../../shared/i18n'
import type { ItemPricingCatalog } from '../../../api/itemPricingApi'
import { FormField } from '../../../components/common/ui'
import {
  footprintAreaM2,
  footprintFromVertices,
  formatFootprintArea,
  isFootprintInsideArea,
  isValidFootprint,
} from '../../../lib/createOrder/footprint'
import { formatLengthM } from '../../../lib/createOrder/coverageGeometry'
import {
  areaToHectares,
  createItemDraft,
  formatQuantity,
  isPinInsideArea,
  ITEM_LIMITS,
} from '../../../lib/createOrder/itemPricing'
import type {
  CoverageAreaShape,
  FormErrors,
  FormState,
  GeoPosition,
  MonitoringItemDraft,
  UpdateField,
} from '../../../lib/createOrder/types'
import {
  useLocationEditor,
  type AreaEditor,
} from '../hooks/useLocationEditor'
import type { ItemQuoteState } from '../hooks/useItemQuote'
import { ItemEditor } from './ItemEditor'
import { useGuide } from './guidance'
import { guidanceMessages } from './guidance.messages'
import { itemQuoteStepMessages } from './ItemQuoteStep.messages'
import { MonitoringAreaMap, type MapInteractionMode, type MapSuggestionLayer } from './MonitoringAreaMap'
import { AreaSuggestionsPanel } from './AreaSuggestionsPanel'
import { useAreaSuggestions } from '../hooks/useAreaSuggestions'
import { itemFromSuggestion } from '../../../lib/createOrder/areaSuggestions'
import type { AreaSuggestion } from '../../../api/itemPricingApi'
import { QuotationPanel } from './QuotationPanel'
import './ItemQuoteStep.css'
import './MonitoringSetupStep.css'

type Props = {
  form: FormState
  errors: FormErrors
  update: UpdateField
  items: MonitoringItemDraft[]
  onItemsChange: (items: MonitoringItemDraft[]) => void
  catalog: ItemPricingCatalog | null
  catalogLoading: boolean
  catalogError: boolean
  /** No price list exists yet. */
  catalogNotConfigured?: boolean
  onReloadCatalog: () => void
  quote: ItemQuoteState
  /** Show every item problem (after a blocked "continue"). */
  showIssues: boolean
  /** Live reason the customer cannot continue (item invalid, price list failed, quotation recalculating). */
  blockedMessage?: string | null
  blockedAction?: { label: string; onClick: () => void } | null
  disabled?: boolean
  /** Only pin / outline new items inside a fixed area: no location search, area tools or live quotation. */
  itemsOnly?: boolean
  /** With `itemsOnly`: the area itself may be redrawn too (area expansion). */
  areaEditing?: boolean
  /** Outline shown under the drawing, e.g. the area being expanded. */
  referenceArea?: FormState['coverageArea']
}

type Notice = { kind: 'error' | 'info'; text: string } | null

function isPolygonShape(shape: CoverageAreaShape) {
  return shape === 'POLYGON' || shape === 'FREEHAND'
}

/**
 * Step 2: location, the map with its mode toolbar (draw area / pin / outline item), the item
 * cards and the live quotation on one screen.
 */
export function MonitoringSetupStep(p: Props) {
  const { t } = useI18n(itemQuoteStepMessages)
  const { t: g } = useI18n(guidanceMessages)
  const { guide, toast } = useGuide()
  const editor = useLocationEditor(p.form, p.update)
  const { interactionMode: mode, setInteractionMode } = editor
  const area = p.form.coverageArea
  const canEditArea = !p.itemsOnly || Boolean(p.areaEditing)
  useEffect(() => {
    if (p.itemsOnly) setInteractionMode(p.areaEditing ? 'area' : 'pin')
  }, [p.itemsOnly, p.areaEditing, setInteractionMode])
  const areaReady = editor.areaValid && Boolean(area)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [targetPinId, setTargetPinId] = useState<string | null>(null)
  const [targetFootprintId, setTargetFootprintId] = useState<string | null>(null)
  const [draft, setDraft] = useState<GeoPosition[]>([])
  const [notice, setNotice] = useState<Notice>(null)
  const modeRefs = useRef<Array<HTMLButtonElement | null>>([])
  const [toolbarFocus, setToolbarFocus] = useState<number | null>(null)
  /** Item whose coordinates follow the outline being drawn, so a discarded outline can be undone. */
  const draftOrigin = useRef<{ id: string; created: boolean; previousPin: GeoPosition | null } | null>(null)

  const itemName = (id: string | null) =>
    p.items.find((item) => item.id === id)?.name.trim() ||
    t.itemFallback(Math.max(1, p.items.findIndex((item) => item.id === id) + 1))

  function patchItem(id: string, change: Partial<MonitoringItemDraft>) {
    p.onItemsChange(p.items.map((item) => (item.id === id ? { ...item, ...change } : item)))
  }

  function addItem(change: Partial<MonitoringItemDraft> = {}, base = p.items) {
    const created = {
      ...createItemDraft(base.length + 1, p.catalog, t.itemDefaultName),
      ...change,
    }
    p.onItemsChange([...base, created])
    setSelectedId(created.id)
    return created
  }

  /** Puts the coordinates back as they were before the unfinished outline; returns the resulting list. */
  function revertDraft(keepId?: string) {
    const origin = draftOrigin.current
    draftOrigin.current = null
    const item = origin && p.items.find((entry) => entry.id === origin.id)
    if (!origin || !item || origin.id === keepId) return p.items
    let next = p.items
    if (!origin.created) {
      next = p.items.map((entry) => (entry.id === origin.id ? { ...entry, pin: origin.previousPin } : entry))
    } else if (!item.observationTypeCode && item.heightM === null && !item.monitoringDescription && !item.footprint) {
      // Only an untouched item made by the first corner is removed again.
      next = p.items.filter((entry) => entry.id !== origin.id)
      if (selectedId === origin.id) setSelectedId(null)
    }
    if (next !== p.items) p.onItemsChange(next)
    return next
  }

  function resetDrawing() {
    revertDraft()
    setDraft([])
    setTargetPinId(null)
    setTargetFootprintId(null)
    setNotice(null)
  }

  function chooseMode(next: MapInteractionMode) {
    if ((next === 'pin' || next === 'footprint') && !areaReady) {
      guide(t.modeNeedArea, '[data-guide="mode-area"]')
      return
    }
    if (next !== mode) resetDrawing()
    editor.setAddVertexMode(false)
    setInteractionMode(next)
  }

  function pickPin(position: GeoPosition) {
    if (!isPinInsideArea(position, area)) {
      setNotice({ kind: 'error', text: t.issues.pinOutside })
      return
    }
    setNotice(null)
    if (targetPinId && p.items.some((item) => item.id === targetPinId)) {
      patchItem(targetPinId, { pin: position })
      setSelectedId(targetPinId)
      setTargetPinId(null)
      return
    }
    addItem({ pin: position })
  }

  function addDraftVertex(position: GeoPosition) {
    if (!isPinInsideArea(position, area)) {
      setNotice({ kind: 'error', text: t.vertexOutside })
      return
    }
    setNotice(null)
    // The first corner is the item's coordinates, before the outline is finished.
    if (draft.length === 0) {
      const existing = p.items.find((item) => item.id === targetFootprintId)
      if (existing) {
        draftOrigin.current = { id: existing.id, created: false, previousPin: existing.pin }
        patchItem(existing.id, { pin: position })
        setSelectedId(existing.id)
      } else {
        if (p.items.length >= ITEM_LIMITS.maxItems) {
          guide(g.maxItems)
          return
        }
        const created = addItem({ pin: position })
        draftOrigin.current = { id: created.id, created: true, previousPin: null }
        setTargetFootprintId(created.id)
      }
    }
    setDraft((current) => [...current, position])
  }

  function undoVertex() {
    if (draft.length === 0) {
      guide(g.noVertex)
      return
    }
    if (draft.length === 1) {
      const createdId = draftOrigin.current?.created ? draftOrigin.current.id : null
      revertDraft()
      if (createdId) setTargetFootprintId(null)
    }
    setDraft((current) => current.slice(0, -1))
  }

  function closeDraft() {
    const footprint = footprintFromVertices(draft)
    if (!footprint || !isValidFootprint(footprint)) {
      setNotice({ kind: 'error', text: t.footprintInvalid })
      return
    }
    if (!isFootprintInsideArea(footprint, area)) {
      setNotice({ kind: 'error', text: t.footprintOutsideNow })
      return
    }
    if (targetFootprintId && p.items.some((item) => item.id === targetFootprintId)) {
      patchItem(targetFootprintId, { footprint })
      setSelectedId(targetFootprintId)
    } else {
      addItem({ pin: draft[0], footprint })
    }
    draftOrigin.current = null
    setDraft([])
    setTargetFootprintId(null)
    setNotice(null)
  }

  function startPin(id: string) {
    revertDraft(id)
    setDraft([])
    setTargetFootprintId(null)
    setTargetPinId(id)
    setSelectedId(id)
    setNotice(null)
    setInteractionMode('pin')
  }

  function startFootprint(id: string) {
    revertDraft(id)
    setDraft([])
    setTargetPinId(null)
    setTargetFootprintId(id)
    setSelectedId(id)
    setNotice(null)
    setInteractionMode('footprint')
  }

  function removeItem(id: string) {
    if (draftOrigin.current?.id === id) draftOrigin.current = null
    p.onItemsChange(p.items.filter((item) => item.id !== id))
    if (selectedId === id) setSelectedId(null)
    if (targetPinId === id) setTargetPinId(null)
    if (targetFootprintId === id) {
      setTargetFootprintId(null)
      setDraft([])
    }
  }

  function addEmptyItem() {
    const created = addItem({}, revertDraft())
    setDraft([])
    setTargetFootprintId(null)
    setTargetPinId(created.id)
    setNotice(null)
    setInteractionMode('pin')
  }

  // Named OpenStreetMap objects inside the area, offered as ready-made items.
  const suggestions = useAreaSuggestions(area, areaReady)
  const takenKeys = useMemo(
    () => new Set(p.items.map((item) => item.osmKey).filter((key): key is string => Boolean(key))),
    [p.items],
  )
  const suggestionItems = suggestions.state.kind === 'ready' ? suggestions.state.result.items : []

  function addSuggestion(suggestion: AreaSuggestion) {
    if (p.disabled || takenKeys.has(suggestion.key)) return
    const created = itemFromSuggestion(suggestion, p.items.length + 1, p.catalog, t.itemDefaultName)
    p.onItemsChange([...p.items, created])
    setSelectedId(created.id)
    setNotice(null)
  }

  const suggestionLayer: MapSuggestionLayer | undefined = suggestionItems.length
    ? {
        items: suggestionItems.map((s) => ({
          key: s.key,
          name: s.name,
          footprint: s.footprint,
          pin: s.pinLatitude != null && s.pinLongitude != null ? [s.pinLongitude, s.pinLatitude] : null,
          taken: takenKeys.has(s.key),
        })),
        permanentLabels: suggestionItems.length <= 25,
        onPick: (key) => {
          const suggestion = suggestionItems.find((s) => s.key === key)
          if (suggestion) addSuggestion(suggestion)
        },
      }
    : undefined

  const itemLayer = useMemo(
    () => ({
      items: p.items.map((item, index) => {
        const measured =
          p.quote.footprintAreaM2ById[item.id] ?? footprintAreaM2(item.footprint)
        return {
          id: item.id,
          index: index + 1,
          label: item.name.trim() || t.itemFallback(index + 1),
          pin: item.pin,
          footprint: item.footprint,
          pinInvalid: Boolean(item.pin) && !isPinInsideArea(item.pin, area),
          footprintInvalid:
            Boolean(item.footprint) &&
            (!isValidFootprint(item.footprint) ||
              !isFootprintInsideArea(item.footprint, area)),
          areaLabel: formatFootprintArea(measured),
        }
      }),
      selectedId,
      draftVertices: draft,
      draftAreaLabel: formatFootprintArea(footprintAreaM2(footprintFromVertices(draft))),
      onPickPin: pickPin,
      onDraftVertex: addDraftVertex,
      onCloseDraft: closeDraft,
      onSelectItem: (id: string) => {
        setSelectedId(id)
        document
          .querySelector<HTMLElement>(`[data-item-id="${id}"]`)
          ?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
      },
    }),
    // The handlers close over the current items/area/draft; rebuild when any of them changes.
    [p.items, p.quote.footprintAreaM2ById, area, selectedId, draft, targetPinId, targetFootprintId, p.catalog, t],
  )

  const hectares = areaToHectares(area)
  const hint =
    mode === 'location'
      ? t.hintLocation
      : mode === 'pin'
        ? targetPinId
          ? t.hintPinTarget(itemName(targetPinId))
          : t.hintPin
        : mode === 'footprint'
          ? targetFootprintId
            ? t.hintFootprintTarget(itemName(targetFootprintId))
            : t.hintFootprint
          : ''

  const modes: Array<{ id: MapInteractionMode; label: string; needsArea: boolean; icon: ReactNode }> = [
    { id: 'location', label: t.modeLocation, needsArea: false, icon: <EnvironmentOutlined aria-hidden="true" /> },
    { id: 'area', label: t.modeArea, needsArea: false, icon: <BorderOutlined aria-hidden="true" /> },
    { id: 'pin', label: t.modePin, needsArea: true, icon: <AimOutlined aria-hidden="true" /> },
    { id: 'footprint', label: t.modeFootprint, needsArea: true, icon: <BorderOutlined aria-hidden="true" /> },
  ].filter((entry) => !p.itemsOnly || entry.needsArea || (entry.id === 'area' && canEditArea)) as Array<{ id: MapInteractionMode; label: string; needsArea: boolean; icon: ReactNode }>

  // Roving tabindex: one tab stop for the whole toolbar, arrow keys / Home / End move between the tools.
  const activeModeIndex = Math.max(0, modes.findIndex((entry) => entry.id === mode))
  const toolbarStop = toolbarFocus ?? activeModeIndex
  function onToolbarKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const last = modes.length - 1
    let target: number | null = null
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') target = toolbarStop >= last ? 0 : toolbarStop + 1
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') target = toolbarStop <= 0 ? last : toolbarStop - 1
    else if (event.key === 'Home') target = 0
    else if (event.key === 'End') target = last
    if (target === null) return
    event.preventDefault()
    setToolbarFocus(target)
    modeRefs.current[target]?.focus()
  }

  return (
    <div className="ms-step" aria-label={t.stepLabel}>
      {!p.itemsOnly && (
      <section className="ms-card">
        <LocationSearch editor={editor} form={p.form} errors={p.errors} update={p.update} />
      </section>
      )}

      <div className={`ms-layout${p.itemsOnly ? ' is-items-only' : ''}`}>
        <div className="ms-main">
          <section className="ms-card ms-mapcard" aria-label={t.toolbarLabel}>
            <div className="ms-toolbar" role="toolbar" aria-label={t.toolbarLabel} onKeyDown={onToolbarKeyDown}>
              {modes.map((entry, index) => {
                const disabled = entry.needsArea && !areaReady
                return (
                  <button
                    key={entry.id}
                    ref={(node) => {
                      modeRefs.current[index] = node
                    }}
                    type="button"
                    className={`ms-mode${mode === entry.id ? ' is-active' : ''}${disabled ? ' is-locked' : ''}`}
                    data-guide={`mode-${entry.id}`}
                    aria-pressed={mode === entry.id}
                    // Stays clickable: pressing it early says what to do first.
                    aria-describedby={disabled ? 'ms-mode-help' : undefined}
                    tabIndex={index === toolbarStop ? 0 : -1}
                    onFocus={() => setToolbarFocus(index)}
                    onClick={() => chooseMode(entry.id)}
                  >
                    {entry.icon}
                    <span>{entry.label}</span>
                  </button>
                )
              })}
              <span className="ms-area-live" role="status" aria-live="polite">
                <strong>{t.areaLive}:</strong>{' '}
                {hectares !== null && editor.metrics
                  ? t.areaLiveValue(formatQuantity(hectares), formatFootprintArea(editor.metrics.areaM2))
                  : t.noAreaYet}
              </span>
            </div>

            {!areaReady && (
              <p
                id="ms-mode-help"
                className={`ms-hint${mode === 'pin' || mode === 'footprint' ? ' is-error' : ''}`}
                role={mode === 'pin' || mode === 'footprint' ? 'alert' : undefined}
              >
                {t.modeNeedArea}
              </p>
            )}
            {hint && areaReady && mode !== 'area' && (
              <p className={`ms-banner${notice?.kind === 'error' ? ' is-error' : ''}`} role={notice ? 'alert' : 'status'}>
                {notice ? notice.text : hint}
              </p>
            )}
            {notice && (!hint || mode === 'area') && (
              <p className="ms-banner is-error" role="alert">{notice.text}</p>
            )}

            {mode === 'footprint' && areaReady && (
              <div className="ms-draw-actions">
                <span className="ms-draft-area" aria-live="polite">
                  {draft.length >= 3
                    ? t.draftArea(formatFootprintArea(footprintAreaM2(footprintFromVertices(draft))))
                    : draft.length > 0
                      ? `${draft.length}/3`
                      : ''}
                </span>
                <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => (draft.length < 3 ? guide(g.needThreePoints(draft.length)) : closeDraft())}>
                  {t.finishFootprint}
                </Button>
                <Button size="small" icon={<UndoOutlined />} onClick={undoVertex}>
                  {t.undoVertex}
                </Button>
                <Button size="small" onClick={() => (draft.length === 0 && !targetFootprintId ? guide(g.nothingToCancel) : resetDrawing())}>
                  {t.cancelDraw}
                </Button>
              </div>
            )}
            {mode === 'pin' && targetPinId && (
              <div className="ms-draw-actions">
                <Button size="small" onClick={() => { setTargetPinId(null); setNotice(null) }}>
                  {t.cancelTarget}
                </Button>
              </div>
            )}

            {mode === 'area' && <AreaTools editor={editor} form={p.form} errors={p.errors} />}

            <MonitoringAreaMap
              latitude={p.form.latitude}
              longitude={p.form.longitude}
              locationSelected={
                editor.validCoordinates &&
                ((p.form.locationStatus === 'resolving' && p.form.locationSource !== 'search') ||
                  (p.form.locationStatus === 'confirmed' && Boolean(p.form.locationConfirmedAt)))
              }
              areaShape={p.form.coverageAreaShape}
              area={area}
              circleCenter={editor.circleCenter}
              radiusM={p.form.radiusM}
              interactionMode={mode}
              addVertexMode={editor.addVertexMode}
              selectedVertex={editor.selectedVertex}
              label={editor.t.mapLabel}
              streetLabel={editor.t.street}
              satelliteLabel={editor.t.satellite}
              tileErrorLabel={editor.t.tileError}
              tileLoadingLabel={editor.t.tileLoading}
              attributionLabel={editor.t.attributionLabel}
              undoLabel={editor.t.undo}
              redoLabel={editor.t.redo}
              deleteAreaLabel={editor.t.deleteArea}
              canUndo={editor.history.current.undo.length > 0}
              canRedo={editor.history.current.redo.length > 0}
              canDeleteArea={canEditArea && Boolean(area)}
              referenceArea={p.referenceArea}
              onPickLocation={(lat, lng) => {
                setInteractionMode('location')
                void editor.reverseGeocode(lat, lng)
              }}
              onAreaChange={(next, nextCenter) =>
                canEditArea && editor.commitArea({
                  ...editor.snapshot(),
                  area: next,
                  center: nextCenter === undefined ? p.form.coverageAreaCenter : nextCenter,
                })
              }
              onSelectVertex={(index) => editor.setSelectedVertex(index)}
              onAddVertex={editor.insertVertex}
              onUnavailableTool={(tool) => {
                if (tool === 'undo') guide(g.noUndo)
                else if (tool === 'redo') guide(g.noRedo)
                else guide(canEditArea ? g.noAreaToDelete : g.areaLocked)
              }}
              onUndo={editor.undoArea}
              onRedo={editor.redoArea}
              onDeleteArea={() => {
                if (canEditArea) editor.commitArea({ ...editor.snapshot(), area: null, center: null })
              }}
              itemLayer={itemLayer}
              suggestionLayer={suggestionLayer}
            />
          </section>

          <AreaSuggestionsPanel
            state={suggestions.state}
            retry={suggestions.retry}
            takenKeys={takenKeys}
            disabled={p.disabled}
            onPick={addSuggestion}
          />

          {p.showIssues && p.blockedMessage && (
            <div className="ms-banner is-error" role="alert" id="co-items-blocked">
              <span>{p.blockedMessage}</span>
              {p.blockedAction && (
                <Button size="small" onClick={p.blockedAction.onClick}>
                  {p.blockedAction.label}
                </Button>
              )}
            </div>
          )}

          <ItemEditor
            area={area}
            items={p.items}
            catalog={p.catalog}
            catalogLoading={p.catalogLoading}
            catalogError={p.catalogError}
            catalogNotConfigured={p.catalogNotConfigured}
            onReloadCatalog={p.onReloadCatalog}
            showIssues={p.showIssues}
            disabled={p.disabled}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onPatch={patchItem}
            onRemove={removeItem}
            onAddItem={addEmptyItem}
            onStartPin={startPin}
            onStartFootprint={startFootprint}
            footprintAreaM2ById={p.quote.footprintAreaM2ById}
            hidePrices={p.itemsOnly}
          />
        </div>

        {!p.itemsOnly && (
          <aside className="ms-aside">
            <QuotationPanel quote={p.quote} items={p.items} catalog={p.catalog} hasArea={Boolean(area)} />
          </aside>
        )}
      </div>
      {toast}
    </div>
  )
}

type EditorProps = { editor: AreaEditor; form: FormState; errors: FormErrors }

/** Address search + chosen location, kept compact above the map. */
function LocationSearch({
  editor,
  form,
  errors,
  update,
}: EditorProps & { update: UpdateField }) {
  const { t } = editor
  const { t: g } = useI18n(guidanceMessages)
  const { guide, toast } = useGuide()
  const displayedError = errors.address
  return (
    <div className="ms-location">
      <FormField id="co-address" label={t.addressLabel} required error={displayedError}>
        <div className="co-area-search-control">
          <input
            id="co-address"
            className="co-input"
            type="search"
            autoComplete="off"
            value={form.address}
            aria-required="true"
            aria-invalid={Boolean(displayedError)}
            aria-describedby={displayedError ? 'co-address-error' : undefined}
            onChange={(event) => {
              update('address', event.target.value)
              update('normalizedAddress', '')
              update('locationConfirmedAt', '')
              update('locationStatus', event.target.value.trim() ? 'stale' : 'unconfirmed')
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void editor.locateAddress()
              }
            }}
            placeholder={t.locationPlaceholder}
          />
          <Button
            type="primary"
            icon={<SearchOutlined />}
            loading={editor.locatingAddress}
            aria-label={t.search}
            onClick={() =>
              form.address.trim() ? void editor.locateAddress() : guide(g.needAddress, '#co-address')
            }
          >
            {t.search}
          </Button>
          <Button icon={<AimOutlined />} loading={editor.locatingDevice} onClick={editor.chooseDeviceLocation}>
            {t.locateDevice}
          </Button>
        </div>
      </FormField>
      {editor.addressLookupError && (
        <p className="co-area-inline-status is-info" role="status">{editor.addressLookupError}</p>
      )}
      <div className="co-area-selected-location">
        <EnvironmentOutlined aria-hidden="true" />
        <div>
          <strong>{editor.locationSelected ? t.selectedLocation : t.locationEmpty}</strong>
          <span>
            {editor.selectedLocationLabel ||
              (form.locationStatus === 'resolving' ? t.resolving : t.locationNeedsConfirm)}
          </span>
        </div>
        {editor.locationSelected && (
          <button
            type="button"
            className="co-area-icon-button"
            aria-label={t.locationEmpty}
            title={t.locationEmpty}
            onClick={editor.clearLocation}
          >
            ×
          </button>
        )}
      </div>
      <details className="co-area-coordinates" open={Boolean(errors.latitude || errors.longitude)}>
        <summary>{t.advancedCoordinates}</summary>
        <div className="co-area-coordinate-fields">
          <FormField id="co-lat" label={t.latitudeLabel} error={errors.latitude}>
            <input
              id="co-lat"
              className="co-input"
              type="number"
              min={-90}
              max={90}
              step="any"
              inputMode="decimal"
              value={form.latitude}
              aria-invalid={Boolean(errors.latitude)}
              onChange={(event) => {
                update('latitude', event.target.value)
                update('locationConfirmedAt', '')
                update('locationStatus', 'stale')
              }}
            />
          </FormField>
          <FormField id="co-lng" label={t.longitudeLabel} error={errors.longitude}>
            <input
              id="co-lng"
              className="co-input"
              type="number"
              min={-180}
              max={180}
              step="any"
              inputMode="decimal"
              value={form.longitude}
              aria-invalid={Boolean(errors.longitude)}
              onChange={(event) => {
                update('longitude', event.target.value)
                update('locationConfirmedAt', '')
                update('locationStatus', 'stale')
              }}
            />
          </FormField>
          <Button
            onClick={() =>
              editor.validCoordinates ? editor.confirmManualCoordinates() : guide(g.needCoordinates, '#co-lat')
            }
          >
            {t.confirmCoordinates}
          </Button>
        </div>
      </details>
      {toast}
    </div>
  )
}

/** Shape picker and vertex tools of the "draw monitoring area" mode. */
function AreaTools({ editor, form, errors }: EditorProps) {
  const { t } = editor
  const { t: g } = useI18n(guidanceMessages)
  const { guide, toast } = useGuide()
  const shapeOptions: Array<{ value: Exclude<CoverageAreaShape, ''>; label: string }> = [
    { value: 'FREEHAND', label: t.freehand },
    { value: 'POLYGON', label: t.polygon },
    { value: 'RECTANGLE', label: t.rectangle },
    { value: 'CIRCLE', label: t.circle },
  ]
  const shape = form.coverageAreaShape
  return (
    <div className="ms-areatools">
      <div className="co-area-shape-options" role="group" aria-label={t.areaTitle}>
        {shapeOptions.map((option) => (
          <button
            type="button"
            key={option.value}
            aria-pressed={shape === option.value}
            className={`co-area-shape-option${shape === option.value ? ' is-active' : ''}`}
            onClick={() =>
              editor.locationSelected ? editor.selectShape(option.value) : guide(g.needLocation, '#co-address')
            }
          >
            <span className={`co-area-shape-icon is-${option.value.toLowerCase()}`} aria-hidden="true" />
            {option.label}
          </button>
        ))}
      </div>
      {!editor.locationSelected ? (
        <p className="co-area-empty-state">{t.areaWaitingLocation}</p>
      ) : !shape ? (
        <p className="co-area-empty-state">{t.areaEmpty}</p>
      ) : (
        <>
          {shape === 'CIRCLE' && (
            <div className="co-area-radius-control">
              <label htmlFor="co-radius-range">
                <span>{t.circleRadius}</span>
                <strong>{form.radiusM.toLocaleString()} m</strong>
              </label>
              <input
                id="co-radius-range"
                type="range"
                min={100}
                max={1500}
                step={50}
                value={form.radiusM}
                disabled={!editor.circleCenter}
                aria-valuetext={`${form.radiusM} m`}
                onChange={(event) => editor.changeRadius(Number(event.target.value))}
              />
              {!editor.circleCenter && <p className="co-area-empty-state">{t.circleCenterHint}</p>}
            </div>
          )}
          {isPolygonShape(shape) && (
            <p className="co-area-shape-hint">
              {editor.areaValid ? t.vertexHint : editor.hasClosedArea ? t.areaError : t.drawHint}
            </p>
          )}
          {shape === 'RECTANGLE' && (
            <p className={`co-area-shape-hint${editor.hasClosedArea && !editor.areaValid ? ' is-error' : ''}`}>
              {editor.hasClosedArea && !editor.areaValid ? t.areaError : t.rectangleHint}
            </p>
          )}
          {editor.metrics && (
            <dl className="ms-metrics">
              <div>
                <dt>
                  {t.area}
                  <CoverageMetricInfo metric="area" />
                </dt>
                <dd>{formatFootprintArea(editor.metrics.areaM2)}</dd>
              </div>
              <div>
                <dt>
                  {t.perimeter}
                  <CoverageMetricInfo metric="perimeter" />
                </dt>
                <dd>{formatLengthM(editor.metrics.perimeterM)}</dd>
              </div>
              {isPolygonShape(shape) && (
                <div>
                  <dt>{t.vertices}</dt>
                  <dd>{editor.metrics.vertexCount}</dd>
                </div>
              )}
            </dl>
          )}
          <div className="co-area-edit-actions">
            {isPolygonShape(shape) && editor.areaValid && (
              <Button
                icon={<PlusOutlined />}
                type={editor.addVertexMode ? 'primary' : 'default'}
                aria-pressed={editor.addVertexMode}
                onClick={() => editor.setAddVertexMode((active) => !active)}
              >
                {t.addVertex}
              </Button>
            )}
            {isPolygonShape(shape) && editor.selectedVertex != null && (
              <Button danger icon={<DeleteOutlined />} onClick={editor.removeSelectedVertex}>
                {t.removeVertex}
              </Button>
            )}
            {editor.selectedVertex != null && form.coverageArea && (
              <div className="co-area-nudge-actions" role="group" aria-label={t.moveSelectedPoint}>
                <span>{t.moveSelectedPoint}</span>
                <Button icon={<ArrowUpOutlined />} aria-label={`${t.moveSelectedPoint}: ${t.north}`} title={t.north} onClick={() => editor.moveSelectedPoint('north')} />
                <Button icon={<ArrowRightOutlined />} aria-label={`${t.moveSelectedPoint}: ${t.east}`} title={t.east} onClick={() => editor.moveSelectedPoint('east')} />
                <Button icon={<ArrowDownOutlined />} aria-label={`${t.moveSelectedPoint}: ${t.south}`} title={t.south} onClick={() => editor.moveSelectedPoint('south')} />
                <Button icon={<ArrowLeftOutlined />} aria-label={`${t.moveSelectedPoint}: ${t.west}`} title={t.west} onClick={() => editor.moveSelectedPoint('west')} />
              </div>
            )}
          </div>
        </>
      )}
      {editor.locationOutsideArea && (
        <p className="co-area-inline-status is-error" role="alert">{t.locationOutsideArea}</p>
      )}
      {errors.coverageArea && !editor.locationOutsideArea && (
        <p className="co-area-inline-status is-error" role="alert">
          {errors.coverageArea === 'INVALID_COVERAGE_AREA' ? t.areaError : errors.coverageArea}
        </p>
      )}
      {toast}
    </div>
  )
}
