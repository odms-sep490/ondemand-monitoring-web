---
id: correction-and-backtracking
name: Correction and Backtracking Skill
version: "16.0"
priority: 96
intents: ["CORRECTION","CHANGE_SELECTION","KEEP_SELECTION","PREVIOUS_STEP"]
tools: ["get_form_state","go_previous_step","clear_field","select_flight_purpose","select_service","fill_description"]
---

# Correction and Backtracking Skill

## Purpose
Handle user corrections ("không phải, ý tôi là...", "đổi lại mục đích bay", "giữ nguyên cái cũ", "quay lại bước trước") cleanly without corrupting unrelated fields, and log opt-in correction records for offline evaluation.

## Input Schema
```json
{
  "utterance": "string",
  "recentCorrections": ["object"],
  "lastSuccessfulAction": "object|null",
  "consentToLogCorrections": "boolean"
}
```

## Output Schema
```json
{
  "correctionApplied": "boolean",
  "revertedOrUpdatedField": "string|null",
  "queuedReviewRecord": "object|null"
}
```

## Trigger Conditions
- User negates or corrects MiMi's previous action, asks to re-select a specific field, or asks to keep the previous selection.

## Execution Rules
- `KEEP_SELECTION` ("Đừng đổi công trình nữa", "Giữ nguyên") MUST leave form state completely unchanged.
- `CORRECTION` scopes strictly to the field named by the user or `lastSuccessfulAction.targetField`.
- Log correction records to `correctionPipelineV16` ONLY when `consentToLogCorrections === true`, stripping PII and never auto-mutating production models from a single correction.

## Positive Examples
- "Đừng đổi công trình nữa." -> `KEEP_SELECTION`, zero mutation, reassures user current selection is preserved.
- "Quay lại mục đích bay." -> sets `activeField = 'flightPurpose'` and asks which purpose they want, without changing `serviceId`.

## Negative Examples
- "Không cần quay lại mục đích bay." -> negated navigation, MUST NOT backtrack or mutate anything.

## Failure Handling
- If user says "sai rồi" without specifying what to change, ask which field they want to fix.

## Related Tools
- `get_form_state`, `go_previous_step`, `clear_field`, `select_flight_purpose`, `select_service`, `fill_description`

## Validation Rules
- Never store raw audio or PII in correction logs without explicit user consent.

## Regression Tests
- `mimiV16.test.ts::handles "Quay lại mục đích bay." vs "Không cần quay lại mục đích bay."`
- `mimiV16.test.ts::records opt-in correction without mutating production weights`
