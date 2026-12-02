---
id: semantic-matching
name: Semantic Matching Skill
version: "16.0"
priority: 90
intents: ["SELECT_SERVICE","SELECT_FLIGHT_PURPOSE","SET_DESCRIPTION","APPEND_DESCRIPTION","ASK_INFORMATION"]
tools: ["resolve_option_by_name", "get_flight_purposes", "get_available_services"]
---

# Semantic Matching Skill

## Purpose
Match natural Vietnamese paraphrases, regional expressions, and imperfect STT phrases against canonical intents and field options using hybrid character n-gram cosine similarity, token Jaccard overlap, and edit-distance scoring.

## Input Schema
```json
{
  "query": "string",
  "candidates": [{"id": "string", "label": "string", "synonyms": ["string"]}]
}
```

## Output Schema
```json
{
  "bestMatch": {"id": "string", "score": "number"} ,
  "runnerUp": {"id": "string", "score": "number"},
  "ambiguous": "boolean"
}
```

## Trigger Conditions
- Invoked when exact matching does not produce a definitive match.

## Execution Rules
- Combine diacritic-preserved and diacritic-stripped n-gram similarity with synonym expansion from `synonyms.json`.
- Require minimum score >= 0.62 to accept a semantic option match.
- Mark `ambiguous = true` if `bestMatch.score - runnerUp.score < 0.08`.
- Never execute a mutation solely from semantic similarity without passing intent and cross-field checks.

## Positive Examples
- "bay xem ruộng lúa" -> semantically matches `AGRICULTURE` (Nông nghiệp) when `targetField === 'flightPurpose'`.
- "điền cái ô bên phải là quay mái xưởng" -> matches `SET_DESCRIPTION` with `targetField === 'description'`.

## Negative Examples
- "bay giám sát" alone is too generic -> must NOT auto-select `AREA_MONITORING` service.

## Failure Handling
- When `ambiguous === true`, present top 2-3 candidates and ask user to choose.

## Related Tools
- `resolve_option_by_name`
- `get_flight_purposes`
- `get_available_services`

## Validation Rules
- `0 <= score <= 1`
- Ambiguity margin threshold = `0.08`.

## Regression Tests
- `mimiV16.test.ts::matches natural Vietnamese synonyms with ambiguity guard`
