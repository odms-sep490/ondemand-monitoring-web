---
id: tool-routing
name: Tool Routing Skill
version: "16.0"
priority: 99
intents: ["*"]
tools: ["get_current_page","get_current_step","get_form_state","get_visible_fields","get_missing_fields","get_active_field","get_available_services","get_flight_purposes","select_service","select_flight_purpose","fill_description","append_description","clear_field","resolve_option_by_index","resolve_option_by_name","validate_current_step","find_next_missing_field","go_next_step","go_previous_step","update_field","review_request","confirm_submission"]
---

# Tool Routing Skill

## Purpose
Produce a structured, schema-validated routing decision containing original/normalized transcript, intent, targetField, extractedValue, currentStep, activeField, candidateActions, confidence, clarificationRequired, forbiddenTools, and expectedStateChange.

## Input Schema
```json
{
  "intentResult": "IntentDetectionResult",
  "activeContext": "ActiveFieldContext",
  "formState": "FormState"
}
```

## Output Schema
```json
{
  "originalTranscript": "string",
  "normalizedTranscript": "string",
  "intent": "MimiV16Intent",
  "targetField": "string|null",
  "extractedValue": "unknown",
  "currentStep": "1|2|3|4|5|6",
  "activeField": "string",
  "candidateActions": [{"tool": "ToolName", "args": "object", "score": "number"}],
  "forbiddenTools": ["ToolName"],
  "confidence": "number",
  "clarificationRequired": "boolean",
  "expectedStateChange": "Record<string, unknown>"
}
```

## Trigger Conditions
- Runs on every turn immediately after intent & entity extraction.

## Execution Rules
- Every tool call must pass typed argument validation in `toolRegistryV16.ts`.
- Enforce `forbiddenTools` derived from `targetField` and `intent` (e.g. `targetField === 'flightPurpose'` => `forbiddenTools` includes `select_service`, `fill_description`, `confirm_submission`).
- For `CONTEXT_STATEMENT`, route strictly to read-only inspection tools (`get_form_state`, `get_missing_fields`, `find_next_missing_field`).
- For `SELECT_FLIGHT_PURPOSE` without a specific value ("Chọn mục đích bay."), route to `get_flight_purposes` and ask the user which option they want.

## Positive Examples
- "Chọn mục đích bay." -> `tool: "get_flight_purposes"`, `forbiddenTools: ["select_service"]`, `clarificationRequired: true`
- "Tôi mới chọn một mục đích bay." -> `tool: "get_form_state"` + `find_next_missing_field`, `forbiddenTools: ["select_service", "select_flight_purpose"]`

## Negative Examples
- NEVER route `SELECT_FLIGHT_PURPOSE` to `select_service`.
- NEVER route `CONFIRM` to `confirm_submission` unless `currentStep === 6` and all required steps are valid.

## Failure Handling
- If a candidate tool is in `forbiddenTools`, block execution, record a cross-field guard violation, and fall back to safe clarification.

## Related Tools
- All 22 tools in `toolRegistryV16.ts`.

## Validation Rules
- `selectedTool` must not appear in `forbiddenTools`.
- `expectedStateChange` keys must be a subset of allowed keys for `selectedTool`.

## Regression Tests
- `mimiV16.test.ts::blocks forbidden select_service when targetField is flightPurpose`
- `mimiV16.test.ts::routes "Chọn mục đích bay." to get_flight_purposes without mutation`
