---
id: multi-step-workflow
name: Multi-step Workflow Skill
version: "16.0"
priority: 93
intents: ["NEXT_STEP","PREVIOUS_STEP","CONFIRM"]
tools: ["get_current_step","validate_current_step","go_next_step","go_previous_step","review_request","confirm_submission"]
---

# Multi-step Workflow Skill

## Purpose
Manage progression across the 6-step CreateOrder workflow (`workflow-map.json`), validate step prerequisites before advancing, and enforce explicit user confirmation before final order submission.

## Input Schema
```json
{
  "currentStep": "1|2|3|4|5|6",
  "formState": "FormState",
  "autoAdvanceEnabled": "boolean"
}
```

## Output Schema
```json
{
  "stepValid": "boolean",
  "missingInStep": ["string"],
  "nextStep": "1|2|3|4|5|6",
  "readyToSubmit": "boolean"
}
```

## Trigger Conditions
- User says "Tiếp tục", "Quay lại", "Xem lại", "Gửi yêu cầu", or completes the last required field of a step.

## Execution Rules
- Always run `validate_current_step` before `go_next_step`.
- If current step has missing required fields, do NOT advance; report the exact missing field and ask for it.
- At Step 6 (`review_and_submit`), NEVER call `confirm_submission` without an explicit confirmation turn (`CONFIRM`) after `review_request` has been presented.

## Positive Examples
- Step 1 complete -> `go_next_step` transitions cleanly to Step 2 (`location_and_area`).
- Step 6 user says "Gửi yêu cầu" -> `review_request` summarizes first, asks explicit confirmation before `confirm_submission`.

## Negative Examples
- NEVER submit an order automatically when filling Step 5 or Step 6 without explicit confirmation.

## Failure Handling
- On invalid step transition, stay on current step and name the blocking field.

## Related Tools
- `get_current_step`, `validate_current_step`, `go_next_step`, `go_previous_step`, `review_request`, `confirm_submission`

## Validation Rules
- `1 <= currentStep <= 6`
- `confirm_submission` requires `currentStep === 6 && explicitUserConfirmation === true`.

## Regression Tests
- `mimiV16.test.ts::blocks unconfirmed submission at step 6`
- `mimiV16.test.ts::validates missing fields before advancing step`
