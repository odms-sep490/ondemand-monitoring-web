import { normalizeVietnamese } from './v10VoiceIntelligence'
import examples from './mimiIntentExamples.json'

type Intent = 'map_review' | 'clarify_navigation' | 'clarify_phone' | 'delegate'

function features(text: string): Set<string> {
  const words = normalizeVietnamese(text).split(' ').filter(Boolean)
  return new Set(words.flatMap((word, index) =>
    index === 0 ? [word] : [word, `${words[index - 1]} ${word}`],
  ))
}

const prototypes = examples.map((example) => ({
  ...example,
  features: features(example.text),
}))

/** Local baseline. An uncertain match leaves the existing router in control. */
export function detectMimiContextIntent(text: string, step: number, field: string | null): Intent {
  const context = step === 2 ? 'map' : field
  const input = features(text)
  if (input.size === 0) return 'delegate'

  const scores = new Map<string, number>()
  for (const prototype of prototypes) {
    if (step !== prototype.step || context !== prototype.field) continue
    const shared = [...input].filter((token) => prototype.features.has(token)).length
    const score = shared / Math.sqrt(input.size * prototype.features.size)
    scores.set(prototype.label, Math.max(score, scores.get(prototype.label) ?? 0))
  }

  const [best, second] = [...scores].sort((a, b) => b[1] - a[1])
  if (!best || best[1] < 0.57 || best[1] - (second?.[1] ?? 0) < 0.16) return 'delegate'
  if (best[0] === 'map_review' || best[0] === 'clarify_navigation' || best[0] === 'clarify_phone') {
    return best[0]
  }
  return 'delegate'
}
