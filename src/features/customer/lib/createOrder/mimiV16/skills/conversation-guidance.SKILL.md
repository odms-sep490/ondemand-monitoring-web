---
id: conversation-guidance
name: Conversation Guidance Skill
version: "16.0"
priority: 89
intents: ["*"]
tools: ["get_form_state","get_missing_fields","find_next_missing_field","get_flight_purposes","get_available_services"]
---

# Conversation Guidance Skill

## Purpose
Automatically continue the conversation after every valid turn: re-read form state, identify the next missing field, ask one concise natural Vietnamese question, and never repeat an already-answered question.

## Input Schema
```json
{
  "formState": "FormState",
  "currentStep": "1|2|3|4|5|6",
  "lastQuestion": "string",
  "lastActionSummary": "string"
}
```

## Output Schema
```json
{
  "reply": "string",
  "nextActiveField": "string",
  "nextQuestion": "string",
  "nextAllowedOptions": [{"id": "string", "label": "string", "index": "number"}]
}
```

## Trigger Conditions
- Runs at the end of every handled turn to compose the natural Vietnamese response and update `ActiveFieldContext`.

## Execution Rules
- After every valid mutation or `CONTEXT_STATEMENT`, call `find_next_missing_field` on the live `FormState`.
- Never re-ask a field that is already filled unless the user explicitly asked to change it.
- Keep spoken replies concise, warm, and natural in Vietnamese (ideal for ElevenLabs TTS).
- Update `activeField`, `lastQuestion`, and `allowedOptions` so follow-up references like "cái thứ hai" resolve accurately.

## Positive Examples
- User: "Tôi mới chọn một mục đích bay." (when `flightPurpose` is filled and `description` is empty) -> "Mình thấy bạn đã chọn mục đích chuyến bay rồi. Bước tiếp theo bạn mô tả ngắn gọn yêu cầu giám sát giúp mình nhé?"

## Negative Examples
- Asking for `flightPurpose` again when `formState.flightPurpose` is already populated.

## Failure Handling
- If all 6 steps are complete, summarize the request and ask for explicit confirmation before submission.

## Related Tools
- `get_form_state`, `get_missing_fields`, `find_next_missing_field`, `get_flight_purposes`, `get_available_services`

## Validation Rules
- `nextQuestion` must not duplicate an already-filled required field.

## Regression Tests
- `mimiV16.test.ts::continues automatically to next missing field without repeating filled fields`
