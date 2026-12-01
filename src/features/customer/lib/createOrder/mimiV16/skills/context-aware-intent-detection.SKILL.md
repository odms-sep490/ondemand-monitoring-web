---
id: context-aware-intent-detection
name: Context-aware Intent Detection Skill
version: "16.0"
priority: 98
intents: ["SELECT_SERVICE","SELECT_FLIGHT_PURPOSE","LIST_FLIGHT_PURPOSES","SET_DESCRIPTION","APPEND_DESCRIPTION","CLEAR_DESCRIPTION","NEXT_STEP","PREVIOUS_STEP","CHANGE_SELECTION","KEEP_SELECTION","SKIP_OPTIONAL_FIELD","CONFIRM","REJECT","ASK_INFORMATION","CONTEXT_STATEMENT","CORRECTION","UNKNOWN"]
tools: ["get_active_field", "get_form_state", "get_missing_fields"]
---

# Context-aware Intent Detection Skill

## Purpose
Classify user utterances into the 17+ canonical MiMi V16 intents using hybrid exact + semantic + context + negation + question + status-statement analysis with calibrated confidence.

## Input Schema
```json
{
  "normalizedTranscript": "string",
  "activeField": "string",
  "currentStep": "1|2|3|4|5|6",
  "lastQuestion": "string",
  "allowedOptions": ["string"]
}
```

## Output Schema
```json
{
  "intent": "MimiV16Intent",
  "secondaryIntents": ["MimiV16Intent"],
  "targetField": "string|null",
  "confidence": "number (0..1)",
  "clarificationRequired": "boolean",
  "isNegated": "boolean",
  "isQuestion": "boolean",
  "isStatusStatement": "boolean"
}
```

## Trigger Conditions
- Runs on every turn after `vietnamese-voice-recognition`.

## Execution Rules
- Detect status statements FIRST ("Tôi mới chọn...", "Tôi đã chọn...", "Vừa chọn xong...") -> classify as `CONTEXT_STATEMENT`, NEVER as a mutation command.
- Detect negation FIRST ("không chọn...", "đừng đổi...", "không muốn chọn...") -> classify as `REJECT` or `KEEP_SELECTION`, NEVER select the negated option.
- Detect questions ("là sao?", "giá bao nhiêu?", "có những mục đích nào?") -> classify as `ASK_INFORMATION` or `LIST_FLIGHT_PURPOSES`, NEVER mutate.
- When confidence < 0.68 or top-2 candidates are within 0.08 margin, set `clarificationRequired = true`.
- Never force a conversational remark into a UI action.

## Positive Examples
- "Tôi mới chọn một mục đích bay." -> `CONTEXT_STATEMENT`, `targetField: "flightPurpose"`, `forbidMutation: true`
- "Tôi không muốn chọn công trình." -> `REJECT`, `negated: true`, `forbidMutation: true`
- "Chọn mục đích bay." -> `SELECT_FLIGHT_PURPOSE`, `value: null`, `clarificationRequired: true`

## Negative Examples
- NEVER classify "Tôi mới chọn một mục đích bay." as `SELECT_SERVICE`.
- NEVER classify "Chọn công trình là sao?" as `SELECT_SERVICE`.

## Failure Handling
- On ambiguity or low confidence, return `clarificationRequired: true` with concise candidate choices.

## Related Tools
- `get_active_field`
- `get_form_state`
- `get_missing_fields`

## Validation Rules
- `confidence` must be in `[0, 1]`.
- `isStatusStatement || isQuestion || isNegated` must prevent unintended mutations.

## Regression Tests
- `mimiV16.test.ts::classifies "Tôi mới chọn một mục đích bay." as CONTEXT_STATEMENT`
- `mimiV16.test.ts::hard negative suite distinguishes question, negation, statement, and selection`
