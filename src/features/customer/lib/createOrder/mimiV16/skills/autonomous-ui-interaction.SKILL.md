---
id: autonomous-ui-interaction
name: Autonomous UI Interaction Skill
version: "16.0"
priority: 94
intents: ["SELECT_SERVICE","SELECT_FLIGHT_PURPOSE","SET_DESCRIPTION","APPEND_DESCRIPTION","CLEAR_DESCRIPTION","NEXT_STEP","PREVIOUS_STEP","CONFIRM"]
tools: ["select_service","select_flight_purpose","fill_description","append_description","clear_field","go_next_step","go_previous_step","update_field","confirm_submission"]
---

# Autonomous UI Interaction Skill

## Purpose
Map validated MiMi tool calls onto real React `FormState` setters and step handlers in `OrderConversation.tsx` / `CreateOrderPage.tsx`, and verify the resulting state diff immediately after every mutation.

## Input Schema
```json
{
  "toolCall": {"name": "ToolName", "args": "object"},
  "beforeForm": "FormState",
  "expectedStateChange": "Record<string, unknown>"
}
```

## Output Schema
```json
{
  "afterForm": "FormState",
  "actualDiff": "Record<string, {before: unknown, after: unknown}>",
  "verified": "boolean",
  "unexpectedFields": ["string"]
}
```

## Trigger Conditions
- Activated whenever a mutation tool passes `crossFieldGuardV16`.

## Execution Rules
- Never return a fake "success" reply without applying the change to `FormState` and re-reading `afterForm`.
- Compute `actualDiff` between `beforeForm` and `afterForm`; if any field outside the tool's allowed scope changed, roll back to `beforeForm` and report an error.
- Record undo/redo history snapshot on every verified mutation.

## Positive Examples
- `select_flight_purpose({ purpose: "CONSTRUCTION_MONITORING" })` -> verifies `afterForm.flightPurpose === "CONSTRUCTION_MONITORING"` and `afterForm.serviceId === beforeForm.serviceId`.

## Negative Examples
- Returning "Đã chọn mục đích" when `afterForm.flightPurpose` is still empty.
- Mutating `serviceId` during a `select_flight_purpose` call.

## Failure Handling
- If post-call state verification fails, revert `FormState` to `beforeForm` and invoke `error-recovery`.

## Related Tools
- `select_service`, `select_flight_purpose`, `fill_description`, `append_description`, `clear_field`, `go_next_step`, `go_previous_step`, `update_field`, `confirm_submission`

## Validation Rules
- `unexpectedFields.length === 0`
- `verified === true` before speaking confirmation.

## Regression Tests
- `mimiV16.test.ts::verifies form state after every mutation and rolls back unexpected cross-field diffs`
