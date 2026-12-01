---
id: error-recovery
name: Error Recovery Skill
version: "16.0"
priority: 97
intents: ["UNKNOWN","REJECT"]
tools: ["get_form_state","get_active_field","get_missing_fields"]
---

# Error Recovery Skill

## Purpose
Recover gracefully from low-confidence transcripts, out-of-domain utterances, cross-field guard blocks, ambiguous references, or invalid tool arguments without mutating the form or stalling the user.

## Input Schema
```json
{
  "errorCode": "LOW_CONFIDENCE|AMBIGUOUS_REFERENCE|CROSS_FIELD_BLOCKED|INVALID_ARGS|OUT_OF_DOMAIN",
  "activeField": "string",
  "allowedOptions": [{"id": "string", "label": "string", "index": "number"}]
}
```

## Output Schema
```json
{
  "recoveryReply": "string",
  "preservedFormState": "boolean",
  "clarificationOptions": ["string"]
}
```

## Trigger Conditions
- Triggered whenever `clarificationRequired === true`, `crossFieldGuardV16` blocks an action, or `intent === 'UNKNOWN'`.

## Execution Rules
- Never guess and mutate the form when uncertain.
- Explain briefly what MiMi understood and present at most 3 concrete choices (or the active field's options) so the user can answer in one short phrase.
- Always preserve `FormState` intact (`preservedFormState: true`).

## Positive Examples
- Ambiguous "Cái thứ hai" when no option list was shown -> "Bạn muốn chọn mục thứ hai ở phần nào — dịch vụ giám sát hay mục đích chuyến bay ạ?"

## Negative Examples
- Silently picking the first service card when transcript is garbled.

## Failure Handling
- Always return a helpful Vietnamese fallback prompt; never throw unhandled exceptions into the UI.

## Related Tools
- `get_form_state`, `get_active_field`, `get_missing_fields`

## Validation Rules
- `preservedFormState === true` on every recovery path.

## Regression Tests
- `mimiV16.test.ts::recovers safely from ambiguous ordinal and out-of-domain input without mutating form`
