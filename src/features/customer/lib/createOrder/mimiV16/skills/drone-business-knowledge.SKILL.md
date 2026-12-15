---
id: drone-business-knowledge
name: Drone Business Knowledge Skill
version: "16.0"
priority: 95
intents: ["ASK_INFORMATION", "LIST_FLIGHT_PURPOSES", "SELECT_SERVICE", "SELECT_FLIGHT_PURPOSE"]
tools: ["get_available_services", "get_flight_purposes", "get_form_state"]
---

# Drone Business Knowledge Skill

## Purpose
Ground every MiMi response, option list, pricing rule, and validation check in synchronized project artifacts (`business-schema.json`, `service-catalog.json`, `workflow-map.json`, `ui-field-registry.json`) and live runtime API state.

## Input Schema
```json
{
  "question": "string",
  "liveServices": [{"id": "string", "name": "string", "basePrice": "number?"}],
  "currentStep": "1|2|3|4|5|6"
}
```

## Output Schema
```json
{
  "groundedFacts": ["string"],
  "validServiceIds": ["string"],
  "validFlightPurposes": ["SURVEY_MONITORING","AGRICULTURE","CONSTRUCTION_MONITORING","INDUSTRIAL_INSPECTION","AREA_MONITORING","FOREST_MONITORING","OTHER"]
}
```

## Trigger Conditions
- User asks about services, pricing, flight purposes, current booking lead time, altitude limits (10-120m), or workflow steps.
- Any tool needs to verify an enum value or service ID.

## Execution Rules
- Never invent service IDs, prices, or enum values not present in `liveServices` or `business-schema.json`.
- Distinguish clearly between `serviceId` (4 service cards: Giám sát công trình, Kiểm tra nhà xưởng, Giám sát khu vực, Giám sát rừng) and `flightPurpose` (7 Decree 288/2025/ND-CP options).
- Quote the current booking lead time from the form or catalog, altitude range (`10m - 120m`), and live pricing when available.

## Positive Examples
- "Có những mục đích chuyến bay nào?" -> lists all 7 real `FLIGHT_PURPOSES` from `RequestInfoPanel.messages.ts`.
- "Công trình giá bao nhiêu?" -> answers pricing info without mutating `serviceId`.

## Negative Examples
- Do NOT invent a 5th service ID or hardcode fake prices when `pricingEstimate` is unavailable.
- Do NOT confuse `AREA_MONITORING` flight purpose with `Giám sát khu vực` service card.

## Failure Handling
- If `liveServices` is empty, inform user that service catalog is still loading and do not execute `select_service`.

## Related Tools
- `get_available_services`
- `get_flight_purposes`
- `get_form_state`

## Validation Rules
- Every `flightPurpose` must belong to `FLIGHT_PURPOSES`.
- Every `serviceId` must exist in runtime `availableServices`.

## Regression Tests
- `mimiV16.test.ts::answers service price question without mutating form`
- `mimiV16.test.ts::lists all 7 real flight purposes`
