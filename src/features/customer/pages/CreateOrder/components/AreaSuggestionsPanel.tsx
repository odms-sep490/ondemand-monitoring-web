import { Button } from 'antd'
import { useMemo, useState } from 'react'

import { useI18n } from '../../../../../shared/i18n'
import type { AreaSuggestion } from '../../../api/itemPricingApi'
import { matchesSuggestion } from '../../../lib/createOrder/areaSuggestions'
import type { AreaSuggestionState } from '../hooks/useAreaSuggestions'
import { areaSuggestionsMessages } from './AreaSuggestionsPanel.messages'

const VISIBLE = 8

type Props = {
  state: AreaSuggestionState
  retry: () => void
  takenKeys: ReadonlySet<string>
  disabled?: boolean
  onPick: (suggestion: AreaSuggestion) => void
}

function formatArea(m2: number | null, lang: 'vi' | 'en') {
  if (m2 == null) return null
  const number = new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: m2 < 10_000 ? 0 : 2 })
  return m2 < 10_000 ? `${number.format(m2)} m²` : `${number.format(m2 / 10_000)} ha`
}

/** Named OSM objects inside the area: search and add one as an item in one click. */
export function AreaSuggestionsPanel({ state, retry, takenKeys, disabled, onPick }: Props) {
  const { t, lang } = useI18n(areaSuggestionsMessages)
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState(false)
  const items = state.kind === 'ready' ? state.result.items : []
  const filtered = useMemo(() => items.filter((s) => matchesSuggestion(s, query, lang)), [items, query, lang])

  if (state.kind === 'idle') return null
  if (state.kind === 'ready' && state.result.status === 'DISABLED') return null

  const shown = expanded ? filtered : filtered.slice(0, VISIBLE)
  return (
    <section className="ms-suggestions" aria-label={t.title(items.length)}>
      <header className="ms-suggestions-head">
        <h4>{t.title(items.length)}</h4>
        <small>{t.source}</small>
      </header>
      {state.kind === 'loading' && <p className="ms-suggestions-note" role="status">{t.loading}</p>}
      {(state.kind === 'error' || (state.kind === 'ready' && state.result.status === 'UNAVAILABLE')) && (
        <p className="ms-suggestions-note" role="status">
          {t.unavailable}{' '}
          <Button size="small" onClick={retry}>{t.retry}</Button>
        </p>
      )}
      {state.kind === 'ready' && state.result.status === 'AREA_TOO_LARGE' && (
        <p className="ms-suggestions-note" role="status">{t.tooLarge}</p>
      )}
      {state.kind === 'ready' && state.result.status === 'OK' && items.length === 0 && (
        <p className="ms-suggestions-note" role="status">{t.empty}</p>
      )}
      {items.length > 0 && (
        <>
          <p className="ms-suggestions-hint">{t.hint}</p>
          {items.length > VISIBLE && (
            <input
              type="search"
              className="co-input ms-suggestions-search"
              placeholder={t.search}
              aria-label={t.searchLabel}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          )}
          {filtered.length === 0 ? (
            <p className="ms-suggestions-note">{t.noMatch}</p>
          ) : (
            <ul className="ms-suggestions-list">
              {shown.map((suggestion) => {
                const taken = takenKeys.has(suggestion.key)
                const area = formatArea(suggestion.areaM2, lang)
                return (
                  <li key={suggestion.key} className={taken ? 'is-taken' : undefined}>
                    <span className="ms-suggestion-name">{suggestion.name}</span>
                    <span className="ms-suggestion-meta">
                      {lang === 'en' ? suggestion.categoryLabelEn : suggestion.categoryLabelVi}
                      {area ? ` · ${area}` : ''}
                    </span>
                    <Button
                      size="small"
                      type={taken ? 'default' : 'primary'}
                      ghost={!taken}
                      disabled={taken || disabled}
                      aria-label={taken ? undefined : t.addAria(suggestion.name)}
                      onClick={() => onPick(suggestion)}
                    >
                      {taken ? t.added : t.add}
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
          {filtered.length > VISIBLE && (
            <Button type="link" size="small" onClick={() => setExpanded((v) => !v)}>
              {expanded ? t.less : t.more(filtered.length - VISIBLE)}
            </Button>
          )}
        </>
      )}
    </section>
  )
}
