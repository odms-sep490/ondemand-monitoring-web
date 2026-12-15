import { useEffect, useMemo, useState, type FormEvent } from 'react'

import { ApiError } from '../../../../../shared/api/httpClient'
import { Button } from '../../../../../shared/components/ui'
import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { formatVnd } from '../../../../../shared/lib/formatVnd'
import { useI18n } from '../../../../../shared/i18n'
import { circleCoverageArea, coverageAreaMetrics } from '../../../../customer/lib/createOrder/coverageGeometry'
import {
  customerAddedChecklistPricingApi,
  type CustomerAddedChecklistPricingSettings,
  type CustomerAddedChecklistPricingUpdate,
  type CustomerAddedMediaTier,
} from '../../../api/customerAddedChecklistPricingApi'
import { customerAddedChecklistPricingMessages } from './CustomerAddedChecklistPricingTab.messages'
import './customerAddedChecklistPricing.css'

type TierDraft = {
  fromQuantity: string
  throughQuantity: string
  blockSize: string
  pricePerBlock: string
}

type Draft = {
  basePrice: string
  includedAreaHa: string
  extraAreaPricePerHa: string
  includedImages: string
  includedVideos: string
  extraImageTiers: TierDraft[]
  extraVideoTiers: TierDraft[]
}

type TierKey = 'extraImageTiers' | 'extraVideoTiers'

export function CustomerAddedChecklistPricingTab() {
  const { t } = useI18n(customerAddedChecklistPricingMessages)
  const query = useApiQuery(
    (signal) => customerAddedChecklistPricingApi.get(signal),
    [],
  )
  const [baseline, setBaseline] = useState<CustomerAddedChecklistPricingSettings | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [sampleRadiusM, setSampleRadiusM] = useState('300')
  const [sampleImages, setSampleImages] = useState('8')
  const [sampleVideos, setSampleVideos] = useState('2')
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!query.data) return
    setBaseline(query.data)
    setDraft(toDraft(query.data))
    setSampleImages(String(query.data.includedImages))
    setSampleVideos(String(query.data.includedVideos))
  }, [query.data])

  const validation = useMemo(() => (draft ? validateDraft(draft) : null), [draft])
  const validationMessage = validation?.errorKey
    ? validation.errorKey === 'base'
      ? t.invalidBase
      : validation.errorKey === 'area'
        ? t.invalidArea
        : validation.errorKey === 'areaRate'
          ? t.invalidAreaRate
          : validation.errorKey === 'allowance'
            ? t.invalidAllowance
            : validation.errorKey === 'imageTiers'
              ? t.invalidTiers(t.image)
              : t.invalidTiers(t.video)
    : null
  const isDirty = Boolean(
    baseline && draft && JSON.stringify(draft) !== JSON.stringify(toDraft(baseline)),
  )
  const previewRadiusM = parseRadiusMeters(sampleRadiusM)
  const previewAreaMilliHa = previewRadiusM == null ? null : circleAreaMilliHa(previewRadiusM)
  const preview = draft ? calculatePreview(draft, previewAreaMilliHa, sampleImages, sampleVideos) : null

  function patchDraft(changes: Partial<Draft>) {
    setDraft((current) => (current ? { ...current, ...changes } : current))
    setSaved(false)
    setError(null)
  }

  function patchTier(key: TierKey, index: number, changes: Partial<TierDraft>) {
    if (!draft) return
    patchDraft({
      [key]: draft[key].map((tier, rowIndex) =>
        rowIndex === index ? { ...tier, ...changes } : tier,
      ),
    })
  }

  function addTier(key: TierKey) {
    if (!draft) return
    const rows = draft[key]
    const last = rows.at(-1)
    const through = last ? wholeNumber(last.throughQuantity) : null
    if (through == null || through >= 500) return
    patchDraft({
      [key]: [
        ...rows,
        {
          fromQuantity: String(through + 1),
          throughQuantity: '',
          blockSize: '1',
          pricePerBlock: '0',
        },
      ],
    })
  }

  function removeTier(key: TierKey, index: number) {
    if (!draft || draft[key].length <= 1) return
    patchDraft({ [key]: draft[key].filter((_, rowIndex) => rowIndex !== index) })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!baseline || !draft || !validation?.payload || !isDirty) return
    setSaving(true)
    setSaved(false)
    setError(null)
    try {
      const updated = await customerAddedChecklistPricingApi.update({
        ...validation.payload,
        expectedPolicyVersion: baseline.policyVersion,
      })
      setBaseline(updated)
      setDraft(toDraft(updated))
      setSaved(true)
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'STALE_PRICING_POLICY') {
        setError(t.stale)
        query.reload()
      } else {
        setError(t.saveError)
      }
    } finally {
      setSaving(false)
    }
  }

  if (query.loading && !draft) {
    return <div className="adm-customer-pricing-state">{t.loading}</div>
  }

  if ((query.error || !baseline || !draft) && !query.loading) {
    return (
      <div className="adm-customer-pricing-state" role="alert">
        <p>{error ?? t.loadError}</p>
        <Button onClick={query.reload}>{t.retry}</Button>
      </div>
    )
  }

  if (!baseline || !draft || !validation) return null

  return (
    <div className="adm-customer-pricing">
      <form onSubmit={save} noValidate>
        <header className="adm-customer-pricing__header">
          <div>
            <h2>{t.title}</h2>
            <p>{t.description}</p>
          </div>
        </header>

        <div className="adm-customer-pricing__layout">
          <div className="adm-customer-pricing__main">
            <section className="adm-customer-pricing__section" aria-labelledby="custom-base-heading">
              <div className="adm-customer-pricing__section-heading">
                <span className="adm-customer-pricing__step">01</span>
                <div>
                  <h3 id="custom-base-heading">{t.baseSection}</h3>
                  <p>{t.savingNote}</p>
                </div>
              </div>
              <div className="adm-customer-pricing__fields adm-customer-pricing__fields--three">
                <label>
                  <span>{t.basePrice}</span>
                  <input
                    aria-label={t.basePrice}
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={draft.basePrice}
                    onChange={(event) => patchDraft({ basePrice: event.target.value })}
                  />
                </label>
                <label>
                  <span>{t.includedArea}</span>
                  <input
                    aria-label={t.includedArea}
                    type="number"
                    min="0"
                    max="100000"
                    step="1"
                    inputMode="numeric"
                    value={draft.includedAreaHa}
                    onChange={(event) => patchDraft({ includedAreaHa: event.target.value })}
                  />
                </label>
                <label>
                  <span>{t.extraAreaRate}</span>
                  <input
                    aria-label={t.extraAreaRate}
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={draft.extraAreaPricePerHa}
                    onChange={(event) => patchDraft({ extraAreaPricePerHa: event.target.value })}
                  />
                </label>
              </div>
              <div className="adm-customer-pricing__formula">
                <span>{t.includedArea}</span>
                <strong>{draft.includedAreaHa || '0'} ha</strong>
                <span>+</span>
                <strong>{formatVnd(parseAmount(draft.extraAreaPricePerHa) ?? 0)}/ha</strong>
                <span>× phần diện tích vượt</span>
              </div>
            </section>

            <section className="adm-customer-pricing__section" aria-labelledby="custom-media-heading">
              <div className="adm-customer-pricing__section-heading">
                <span className="adm-customer-pricing__step">02</span>
                <div>
                  <h3 id="custom-media-heading">{t.mediaSection}</h3>
                  <p>{t.tierHint}</p>
                </div>
              </div>
              <div className="adm-customer-pricing__fields adm-customer-pricing__fields--two">
                <label>
                  <span>{t.includedImages}</span>
                  <input
                    aria-label={t.includedImages}
                    type="number"
                    min="0"
                    max="500"
                    step="1"
                    inputMode="numeric"
                    value={draft.includedImages}
                    onChange={(event) => patchDraft({ includedImages: event.target.value })}
                  />
                </label>
                <label>
                  <span>{t.includedVideos}</span>
                  <input
                    aria-label={t.includedVideos}
                    type="number"
                    min="0"
                    max="500"
                    step="1"
                    inputMode="numeric"
                    value={draft.includedVideos}
                    onChange={(event) => patchDraft({ includedVideos: event.target.value })}
                  />
                </label>
              </div>

              <TierEditor
                title={t.imageTiers}
                unit={t.image}
                rows={draft.extraImageTiers}
                labels={t}
                onChange={(index, changes) => patchTier('extraImageTiers', index, changes)}
                onAdd={() => addTier('extraImageTiers')}
                onRemove={(index) => removeTier('extraImageTiers', index)}
              />
              <TierEditor
                title={t.videoTiers}
                unit={t.video}
                rows={draft.extraVideoTiers}
                labels={t}
                onChange={(index, changes) => patchTier('extraVideoTiers', index, changes)}
                onAdd={() => addTier('extraVideoTiers')}
                onRemove={(index) => removeTier('extraVideoTiers', index)}
              />
            </section>

          </div>

          <aside className="adm-customer-pricing__preview" aria-labelledby="custom-preview-heading">
            <div className="adm-customer-pricing__preview-heading">
              <span aria-hidden="true">↗</span>
              <div>
                <h3 id="custom-preview-heading">{t.previewSection}</h3>
                <p>{t.previewHint}</p>
              </div>
            </div>
            <label>
              <span>{t.previewRadius}</span>
              <input
                type="number"
                min="1"
                max="17841"
                step="1"
                value={sampleRadiusM}
                aria-invalid={previewAreaMilliHa == null}
                onChange={(event) => setSampleRadiusM(event.target.value)}
              />
            </label>
            {previewAreaMilliHa == null ? (
              <p className="adm-customer-pricing__error" role="alert">{t.invalidPreviewRadius}</p>
            ) : (
              <p className="adm-customer-pricing__preview-precision">
                {t.previewAreaSummary(
                  formatEstimatedAreaHa(previewRadiusM!),
                  formatAreaMilliHa(previewAreaMilliHa),
                )}
              </p>
            )}
            <div className="adm-customer-pricing__fields adm-customer-pricing__fields--two">
              <label>
                <span>{t.previewImages}</span>
                <input type="number" min="0" max="500" step="1" value={sampleImages} onChange={(event) => setSampleImages(event.target.value)} />
              </label>
              <label>
                <span>{t.previewVideos}</span>
                <input type="number" min="0" max="500" step="1" value={sampleVideos} onChange={(event) => setSampleVideos(event.target.value)} />
              </label>
            </div>
            <p className="adm-customer-pricing__preview-breakdown">
              {t.previewBreakdown(
                previewAreaMilliHa == null ? '—' : formatAreaMilliHa(previewAreaMilliHa),
                sampleImages || '0',
                sampleVideos || '0',
              )}
            </p>
            <div className="adm-customer-pricing__preview-total">
              <span>{t.previewTotal}</span>
              <strong>{preview == null ? '—' : formatVnd(preview)}</strong>
            </div>
          </aside>
        </div>

        <div className="adm-customer-pricing__footer">
          <div className="adm-customer-pricing__footer-status" aria-live="polite">
            {error ? <p className="adm-customer-pricing__error" role="alert">{error}</p> : null}
            {saved ? <p className="adm-customer-pricing__success" role="status">{t.saved}</p> : null}
            {!error && !saved && isDirty && validationMessage ? (
              <p className="adm-customer-pricing__error" role="alert">{validationMessage}</p>
            ) : null}
            {!error && !saved && isDirty && !validationMessage ? (
              <p className="adm-customer-pricing__unsaved">{t.unsaved}</p>
            ) : null}
          </div>
          <Button
            type="submit"
            variant="primary"
            loading={saving}
            disabled={!isDirty || !validation.valid}
          >
            {t.save}
          </Button>
        </div>
      </form>
    </div>
  )
}

type TierEditorProps = {
  title: string
  unit: string
  rows: TierDraft[]
  labels: (typeof customerAddedChecklistPricingMessages)['vi']
  onChange: (index: number, changes: Partial<TierDraft>) => void
  onAdd: () => void
  onRemove: (index: number) => void
}

function TierEditor({ title, unit, rows, labels, onChange, onAdd, onRemove }: TierEditorProps) {
  const last = rows.at(-1)
  const canAdd = last != null && wholeNumber(last.throughQuantity) != null && Number(last.throughQuantity) < 500
  return (
    <section className="adm-customer-pricing__tier-section" aria-label={title}>
      <div className="adm-customer-pricing__tier-heading">
        <h4>{title}</h4>
        <Button type="button" size="sm" variant="secondary" onClick={onAdd} disabled={!canAdd}>
          {labels.addTier}
        </Button>
      </div>
      <div className="adm-customer-pricing__tiers">
        {rows.map((row, index) => (
          <article className="adm-customer-pricing__tier" key={`${index}-${row.fromQuantity}`}>
            <div className="adm-customer-pricing__tier-title">
              <strong>{labels.tierRange(Number(row.fromQuantity) || 1, wholeNumber(row.throughQuantity))}</strong>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={rows.length <= 1}
                aria-label={`${labels.removeTier} ${index + 1}`}
                onClick={() => onRemove(index)}
              >
                {labels.removeTier}
              </Button>
            </div>
            <div className="adm-customer-pricing__tier-fields">
              <label>
                <span>{labels.fromQuantity}</span>
                <input
                  aria-label={`${title} ${index + 1} ${labels.fromQuantity}`}
                  type="number"
                  min="1"
                  max="500"
                  step="1"
                  value={row.fromQuantity}
                  onChange={(event) => onChange(index, { fromQuantity: event.target.value })}
                />
              </label>
              <label>
                <span>{labels.throughQuantity}</span>
                <input
                  aria-label={`${title} ${index + 1} ${labels.throughQuantity}`}
                  type="number"
                  min={row.fromQuantity || 1}
                  max="500"
                  step="1"
                  placeholder={labels.unlimited}
                  value={row.throughQuantity}
                  onChange={(event) => onChange(index, { throughQuantity: event.target.value })}
                />
              </label>
              <label>
                <span>{labels.blockSize}</span>
                <input
                  aria-label={`${title} ${index + 1} ${labels.blockSize}`}
                  type="number"
                  min="1"
                  max="500"
                  step="1"
                  value={row.blockSize}
                  onChange={(event) => onChange(index, { blockSize: event.target.value })}
                />
              </label>
              <label>
                <span>{labels.pricePerBlock}</span>
                <div className="adm-customer-pricing__money-input">
                  <input
                    aria-label={`${title} ${index + 1} ${labels.pricePerBlock}`}
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={row.pricePerBlock}
                    onChange={(event) => onChange(index, { pricePerBlock: event.target.value })}
                  />
                  <span>VNĐ/{unit}</span>
                </div>
              </label>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}

function toDraft(settings: CustomerAddedChecklistPricingSettings): Draft {
  return {
    basePrice: String(settings.basePrice),
    includedAreaHa: String(settings.includedAreaHa),
    extraAreaPricePerHa: String(settings.extraAreaPricePerHa),
    includedImages: String(settings.includedImages),
    includedVideos: String(settings.includedVideos),
    extraImageTiers: settings.extraImageTiers.map(tierToDraft),
    extraVideoTiers: settings.extraVideoTiers.map(tierToDraft),
  }
}

function tierToDraft(tier: CustomerAddedMediaTier): TierDraft {
  return {
    fromQuantity: String(tier.fromQuantity),
    throughQuantity: tier.throughQuantity == null ? '' : String(tier.throughQuantity),
    blockSize: String(tier.blockSize),
    pricePerBlock: String(tier.pricePerBlock),
  }
}

function validateDraft(draft: Draft): {
  valid: boolean
  errorKey: 'base' | 'area' | 'areaRate' | 'allowance' | 'imageTiers' | 'videoTiers' | null
  payload: Omit<CustomerAddedChecklistPricingUpdate, 'expectedPolicyVersion'> | null
} {
  const basePrice = parseAmount(draft.basePrice)
  if (basePrice == null) return { valid: false, errorKey: 'base', payload: null }
  const includedAreaHa = wholeNumber(draft.includedAreaHa)
  if (includedAreaHa == null || includedAreaHa > 100_000)
    return { valid: false, errorKey: 'area', payload: null }
  const extraAreaPricePerHa = parseAmount(draft.extraAreaPricePerHa)
  if (extraAreaPricePerHa == null)
    return { valid: false, errorKey: 'areaRate', payload: null }
  const includedImages = wholeNumber(draft.includedImages)
  const includedVideos = wholeNumber(draft.includedVideos)
  if (
    includedImages == null || includedImages > 500
    || includedVideos == null || includedVideos > 500
  ) return { valid: false, errorKey: 'allowance', payload: null }
  const extraImageTiers = parseTiers(draft.extraImageTiers)
  if (extraImageTiers == null)
    return { valid: false, errorKey: 'imageTiers', payload: null }
  const extraVideoTiers = parseTiers(draft.extraVideoTiers)
  if (extraVideoTiers == null)
    return { valid: false, errorKey: 'videoTiers', payload: null }

  return {
    valid: true,
    errorKey: null,
    payload: {
      basePrice,
      includedAreaHa,
      extraAreaPricePerHa,
      includedImages,
      includedVideos,
      extraImageTiers,
      extraVideoTiers,
    },
  }
}

function parseTiers(rows: TierDraft[]): CustomerAddedMediaTier[] | null {
  if (rows.length === 0) return null
  let nextQuantity = 1
  const parsed: CustomerAddedMediaTier[] = []
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index]
    const fromQuantity = wholeNumber(row.fromQuantity)
    const throughQuantity = row.throughQuantity.trim() === '' ? null : wholeNumber(row.throughQuantity)
    const blockSize = wholeNumber(row.blockSize)
    const pricePerBlock = parseAmount(row.pricePerBlock)
    const last = index === rows.length - 1
    if (
      fromQuantity == null || fromQuantity !== nextQuantity || fromQuantity > 500
      || blockSize == null || blockSize < 1 || blockSize > 500
      || pricePerBlock == null
      || (throughQuantity != null && (throughQuantity < fromQuantity || throughQuantity > 500 || last))
      || (throughQuantity == null && !last)
      || (last && throughQuantity != null)
    ) return null
    parsed.push({ fromQuantity, throughQuantity, blockSize, pricePerBlock })
    if (throughQuantity != null) nextQuantity = throughQuantity + 1
  }
  return parsed
}

function calculatePreview(
  draft: Draft,
  areaMilliHa: number | null,
  imagesText: string,
  videosText: string,
): number | null {
  const basePrice = parseAmount(draft.basePrice)
  const includedAreaHa = wholeNumber(draft.includedAreaHa)
  const extraAreaPricePerHa = parseAmount(draft.extraAreaPricePerHa)
  const includedImages = wholeNumber(draft.includedImages)
  const includedVideos = wholeNumber(draft.includedVideos)
  const images = wholeNumber(imagesText)
  const videos = wholeNumber(videosText)
  if (
    basePrice == null || includedAreaHa == null || extraAreaPricePerHa == null
    || includedImages == null || includedVideos == null
    || areaMilliHa == null
    || images == null || videos == null
  ) return null

  const excessAreaMilliHa = Math.max(0, areaMilliHa - includedAreaHa * 1_000)
  const extraAreaAmount = BigInt(excessAreaMilliHa) * BigInt(extraAreaPricePerHa)
  const areaPrice = BigInt(basePrice) + (extraAreaAmount + 500n) / 1_000n
  const extraImages = Math.max(0, images - includedImages)
  const extraVideos = Math.max(0, videos - includedVideos)
  const imageTiers = parseTiers(draft.extraImageTiers)
  const videoTiers = parseTiers(draft.extraVideoTiers)
  const imagePrice = extraImages === 0 ? 0 : imageTiers ? mediaPrice(extraImages, imageTiers) : null
  const videoPrice = extraVideos === 0 ? 0 : videoTiers ? mediaPrice(extraVideos, videoTiers) : null
  if (imagePrice == null || videoPrice == null) return null
  const subtotal = areaPrice + BigInt(imagePrice) + BigInt(videoPrice)
  const roundedTotal = ((subtotal + 500n) / 1_000n) * 1_000n
  return roundedTotal <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(roundedTotal) : null
}

function parseRadiusMeters(text: string): number | null {
  const match = /^(\d+)$/.exec(text.trim())
  if (!match) return null
  const radiusM = Number(match[1])
  return Number.isSafeInteger(radiusM) && radiusM >= 1 && radiusM <= 17_841
    ? radiusM
    : null
}

function circleAreaMilliHa(radiusM: number): number | null {
  const geometry = circleCoverageArea([106.6912, 10.6402], radiusM, 64)
  const areaM2 = coverageAreaMetrics(geometry)?.areaM2
  if (areaM2 == null || !Number.isFinite(areaM2) || areaM2 <= 0) return null
  const areaMilliHa = Math.floor((areaM2 / 10_000) * 1_000 + 0.5)
  return areaMilliHa <= 100_000_000 ? areaMilliHa : null
}

function formatEstimatedAreaHa(radiusM: number): string {
  return (((Math.PI * radiusM * radiusM) / 10_000).toFixed(1)).replace('.', ',')
}

function formatAreaMilliHa(areaMilliHa: number): string {
  const wholeHa = Math.floor(areaMilliHa / 1_000)
  const fractionalMilliHa = String(areaMilliHa % 1_000).padStart(3, '0').replace(/0+$/, '')
  return fractionalMilliHa ? `${wholeHa}.${fractionalMilliHa}` : String(wholeHa)
}

function mediaPrice(quantity: number, tiers: CustomerAddedMediaTier[]): number | null {
  let covered = 0
  let total = 0
  for (const tier of tiers) {
    if (covered >= quantity) break
    const upper = tier.throughQuantity == null ? quantity : Math.min(tier.throughQuantity, quantity)
    const segment = upper - (tier.fromQuantity - 1)
    if (segment <= 0) continue
    total += Math.ceil(segment / tier.blockSize) * tier.pricePerBlock
    covered = upper
  }
  return covered >= quantity && Number.isSafeInteger(total) ? total : null
}

function parseAmount(value: string): number | null {
  const amount = Number(value)
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : null
}

function wholeNumber(value: string): number | null {
  if (value.trim() === '') return null
  const number = Number(value)
  return Number.isInteger(number) ? number : null
}
