---
id: dynamic-form-filling
name: Dynamic Form Filling Skill
version: "16.0"
priority: 91
intents: ["SET_DESCRIPTION","APPEND_DESCRIPTION","CLEAR_DESCRIPTION","SKIP_OPTIONAL_FIELD","SELECT_FLIGHT_PURPOSE","SELECT_SERVICE"]
tools: ["fill_description","append_description","clear_field","update_field","get_visible_fields","get_missing_fields"]
---

# Dynamic Form Filling Skill

## Purpose
Fill, append, clear, or skip optional fields dynamically across the 6-step CreateOrder form while respecting conditional dependencies (e.g. `otherFlightPurpose` required when `flightPurpose === 'OTHER'`).

## Input Schema
```json
{
  "targetField": "string",
  "mode": "set|append|clear|skip",
  "value": "unknown",
  "formState": "FormState"
}
```

## Output Schema
```json
{
  "updatedForm": "FormState",
  "remainingMissingFields": ["string"]
}
```

## Trigger Conditions
- User provides content for description, contact, location, schedule, or asks to clear/skip an optional field.

## Execution Rules
- `append_description` concatenates cleanly with existing `description` without wiping prior text.
- `clear_field` only clears the explicitly targeted field.
- `SKIP_OPTIONAL_FIELD` is allowed only for fields where `required === false` in `ui-field-registry.json` (e.g. `attachments`, `areaFiles`, `accessNotes`); if the field is required, explain gently why it is needed.

## Positive Examples
- "Ghi thêm: ưu tiên chụp khu vực cổng chính" -> calls `append_description` and keeps prior description.
- "Bỏ qua tệp đính kèm" -> marks optional field skipped and moves to next missing field.

## Negative Examples
- "Mô tả là kiểm tra công trình phía Đông" MUST fill `description` and MUST NOT change `serviceId`.

## Failure Handling
- Reject skipping a required field and explain what value is needed.

## Related Tools
- `fill_description`, `append_description`, `clear_field`, `update_field`, `get_visible_fields`, `get_missing_fields`

## Validation Rules
- Optional-skip guard checks `ui-field-registry.json`.

## Regression Tests
- `mimiV16.test.ts::appends description without overwriting existing content`
- `mimiV16.test.ts::blocks skipping required fields while allowing optional skips`
