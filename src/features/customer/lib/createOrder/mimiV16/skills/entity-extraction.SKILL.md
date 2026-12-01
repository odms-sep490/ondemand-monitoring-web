---
id: entity-extraction
name: Entity Extraction Skill
version: "16.0"
priority: 92
intents: ["SELECT_SERVICE","SELECT_FLIGHT_PURPOSE","SET_DESCRIPTION","APPEND_DESCRIPTION","CHANGE_SELECTION","CORRECTION"]
tools: ["resolve_option_by_index", "resolve_option_by_name", "get_available_services", "get_flight_purposes"]
---

# Entity Extraction Skill

## Purpose
Extract typed, schema-valid entities (service ID, flight purpose code, ordinal index, description text, field name, date/time, contact info) strictly bound to the detected `targetField`.

## Input Schema
```json
{
  "normalizedTranscript": "string",
  "intent": "MimiV16Intent",
  "targetField": "string|null",
  "activeField": "string",
  "allowedOptions": [{"id": "string", "label": "string", "index": "number"}]
}
```

## Output Schema
```json
{
  "serviceId": "string|null",
  "flightPurpose": "FlightPurpose|null",
  "ordinalIndex": "number|null",
  "descriptionText": "string|null",
  "negatedEntities": ["string"]
}
```

## Trigger Conditions
- Runs whenever intent requires a value or option resolution.

## Execution Rules
- Bind ordinal references ("cái thứ hai", "mục số 3") ONLY to `allowedOptions` of `activeField` (never fall back to service cards when `activeField === 'flightPurpose'`).
- Extract `flightPurpose` ONLY from the 7 real `FLIGHT_PURPOSES` codes.
- Extract `serviceId` ONLY when `targetField === 'serviceId'` (or explicitly named with service context and not negated).
- When `targetField === 'description'`, preserve clean customer text without interpreting words like "công trình" or "nhà xưởng" inside the description as a `select_service` command.

## Positive Examples
- "Mô tả là kiểm tra công trình phía Đông" -> `targetField: "description"`, `descriptionText: "kiểm tra công trình phía Đông"`, `serviceId: null`
- "Cái thứ hai" (when `activeField === 'flightPurpose'`) -> `ordinalIndex: 2` -> `AGRICULTURE`

## Negative Examples
- "Mô tả là kiểm tra công trình" MUST NOT extract `serviceId` for `Giám sát công trình`.
- "Cái thứ hai" when `activeField === 'flightPurpose'` MUST NOT resolve to the 2nd service card.

## Failure Handling
- If ordinal index exceeds `allowedOptions.length`, return `null` and request clarification.

## Related Tools
- `resolve_option_by_index`
- `resolve_option_by_name`
- `get_available_services`
- `get_flight_purposes`

## Validation Rules
- Extracted `flightPurpose` must exist in `FLIGHT_PURPOSES`.
- Extracted `ordinalIndex` must be `1 <= index <= allowedOptions.length`.

## Regression Tests
- `mimiV16.test.ts::resolves ordinal "cái thứ hai" against active flightPurpose list`
- `mimiV16.test.ts::does not extract serviceId from description text mentioning công trình`
