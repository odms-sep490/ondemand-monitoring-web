---
id: vietnamese-voice-recognition
name: Vietnamese Voice Recognition Skill
version: "16.0"
priority: 100
intents: ["*"]
tools: ["get_current_page", "get_current_step", "get_active_field"]
---

# Vietnamese Voice Recognition Skill

## Purpose
Normalize raw Vietnamese speech transcripts (North, Central, South accents, VI-EN code-switching, hesitations, STT typos) and supply contextual hotwords for the active page/step/field without hallucinating domain terms.

## Input Schema
```json
{
  "rawTranscript": "string",
  "currentStep": "1|2|3|4|5|6",
  "activeField": "string",
  "allowedOptions": ["string"],
  "recentTurns": ["string"]
}
```

## Output Schema
```json
{
  "normalizedTranscript": "string",
  "accentFreeTranscript": "string",
  "contextualHotwords": ["string"],
  "repairedTokens": [{"from": "string", "to": "string"}]
}
```

## Trigger Conditions
- Active on every incoming voice or text turn before intent classification.
- Contextual hotwords are rebuilt whenever `currentStep`, `activeField`, or open dropdown options change.

## Execution Rules
- Preserve original transcript untouched for audit and correction logging.
- Never stuff the entire `vietnamese-hotwords.txt` into a single STT request; select max 24 contextual hotwords relevant to `currentStep` and `activeField`.
- On `description` active field, avoid aggressive domain-term rewriting that could overwrite customer free text.
- Repair verified STT confusions (e.g. "mục đít bay" -> "mục đích bay", "flai cam" -> "flycam", "rô nơ" -> "drone").

## Positive Examples
- "tôi muốn chọn mục đít bay khảo sát" -> normalized: "tôi muốn chọn mục đích bay khảo sát"
- "chọn cái thứ hai nha" (activeField=flightPurpose) -> hotwords include 7 flight purpose labels + ordinals

## Negative Examples
- Do NOT rewrite "Tôi mới chọn một mục đích bay" into "Chọn dịch vụ Giám sát khu vực".
- Do NOT inject service card names when `activeField === 'description'`.

## Failure Handling
- If transcript is empty or noise-only, return `UNKNOWN` and prompt the user gently to repeat.
- If STT backend fails, fall back cleanly without mutating form state.

## Related Tools
- `get_current_page`
- `get_current_step`
- `get_active_field`

## Validation Rules
- `contextualHotwords.length <= 24`
- `originalTranscript` is immutable.

## Regression Tests
- `mimiV16.test.ts::normalizes Vietnamese STT typos without altering meaning`
- `mimiV16.test.ts::limits contextual hotwords to active field scope`
