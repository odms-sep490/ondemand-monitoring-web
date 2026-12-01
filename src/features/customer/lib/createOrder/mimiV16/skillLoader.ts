/**
 * MiMi AI V16 — Runtime Skill Loader & Enforcer
 *
 * Loads all 12 domain SKILL.md files at runtime via Vite `?raw` imports, parses their
 * YAML frontmatter and structured sections, and actively selects/enforces rules during
 * intent classification, tool routing, validation, and error recovery.
 */
import vietnameseVoiceRecognitionRaw from './skills/vietnamese-voice-recognition.SKILL.md?raw'
import droneBusinessKnowledgeRaw from './skills/drone-business-knowledge.SKILL.md?raw'
import contextAwareIntentDetectionRaw from './skills/context-aware-intent-detection.SKILL.md?raw'
import entityExtractionRaw from './skills/entity-extraction.SKILL.md?raw'
import semanticMatchingRaw from './skills/semantic-matching.SKILL.md?raw'
import toolRoutingRaw from './skills/tool-routing.SKILL.md?raw'
import autonomousUiInteractionRaw from './skills/autonomous-ui-interaction.SKILL.md?raw'
import dynamicFormFillingRaw from './skills/dynamic-form-filling.SKILL.md?raw'
import multiStepWorkflowRaw from './skills/multi-step-workflow.SKILL.md?raw'
import conversationGuidanceRaw from './skills/conversation-guidance.SKILL.md?raw'
import correctionAndBacktrackingRaw from './skills/correction-and-backtracking.SKILL.md?raw'
import errorRecoveryRaw from './skills/error-recovery.SKILL.md?raw'

export interface RuntimeSkill {
  id: string
  name: string
  version: string
  priority: number
  intents: string[]
  tools: string[]
  purpose: string
  inputSchema: string
  outputSchema: string
  triggerConditions: string[]
  executionRules: string[]
  positiveExamples: string[]
  negativeExamples: string[]
  failureHandling: string[]
  relatedTools: string[]
  validationRules: string[]
  regressionTests: string[]
}

const RAW_SKILLS: readonly string[] = [
  vietnameseVoiceRecognitionRaw,
  droneBusinessKnowledgeRaw,
  contextAwareIntentDetectionRaw,
  entityExtractionRaw,
  semanticMatchingRaw,
  toolRoutingRaw,
  autonomousUiInteractionRaw,
  dynamicFormFillingRaw,
  multiStepWorkflowRaw,
  conversationGuidanceRaw,
  correctionAndBacktrackingRaw,
  errorRecoveryRaw,
]

function parseFrontmatter(raw: string): Record<string, string> {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (!match) return {}
  const map: Record<string, string> = {}
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(':')
    if (idx <= 0) continue
    const key = line.slice(0, idx).trim()
    const val = line.slice(idx + 1).trim()
    map[key] = val
  }
  return map
}

function parseJsonStringArray(rawVal: string | undefined): string[] {
  if (!rawVal) return []
  try {
    const parsed = JSON.parse(rawVal)
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

function extractSection(raw: string, heading: string): string {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`##\\s+${escaped}\\r?\\n([\\s\\S]*?)(?=\\r?\\n##\\s+|$)`, 'i')
  const match = raw.match(re)
  return match ? match[1].trim() : ''
}

function extractBullets(sectionText: string): string[] {
  return sectionText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('- '))
    .map((line) => line.slice(2).trim())
}

function parseSkillMarkdown(raw: string): RuntimeSkill {
  const fm = parseFrontmatter(raw)
  return {
    id: (fm.id || '').replace(/^"|"$/g, ''),
    name: (fm.name || '').replace(/^"|"$/g, ''),
    version: (fm.version || '16.0').replace(/^"|"$/g, ''),
    priority: Number(fm.priority || 50),
    intents: parseJsonStringArray(fm.intents),
    tools: parseJsonStringArray(fm.tools),
    purpose: extractSection(raw, 'Purpose'),
    inputSchema: extractSection(raw, 'Input Schema'),
    outputSchema: extractSection(raw, 'Output Schema'),
    triggerConditions: extractBullets(extractSection(raw, 'Trigger Conditions')),
    executionRules: extractBullets(extractSection(raw, 'Execution Rules')),
    positiveExamples: extractBullets(extractSection(raw, 'Positive Examples')),
    negativeExamples: extractBullets(extractSection(raw, 'Negative Examples')),
    failureHandling: extractBullets(extractSection(raw, 'Failure Handling')),
    relatedTools: extractBullets(extractSection(raw, 'Related Tools')),
    validationRules: extractBullets(extractSection(raw, 'Validation Rules')),
    regressionTests: extractBullets(extractSection(raw, 'Regression Tests')),
  }
}

let cachedSkills: RuntimeSkill[] | null = null

export function loadMimiSkills(): readonly RuntimeSkill[] {
  if (!cachedSkills) {
    cachedSkills = RAW_SKILLS.map(parseSkillMarkdown).sort((a, b) => b.priority - a.priority)
  }
  return cachedSkills
}

export function selectActiveSkills(intent: string): RuntimeSkill[] {
  return loadMimiSkills().filter(
    (skill) => skill.intents.includes('*') || skill.intents.includes(intent),
  )
}

export function getSkillAllowedTools(intent: string): Set<string> {
  const allowed = new Set<string>()
  for (const skill of selectActiveSkills(intent)) {
    for (const tool of skill.tools) allowed.add(tool)
  }
  return allowed
}

export function verifyAllSkillsComplete(): {
  valid: boolean
  count: number
  missingSections: Array<{ skillId: string; missing: string[] }>
} {
  const skills = loadMimiSkills()
  const missingSections: Array<{ skillId: string; missing: string[] }> = []
  for (const s of skills) {
    const missing: string[] = []
    if (!s.purpose) missing.push('Purpose')
    if (!s.inputSchema) missing.push('Input Schema')
    if (!s.outputSchema) missing.push('Output Schema')
    if (s.triggerConditions.length === 0) missing.push('Trigger Conditions')
    if (s.executionRules.length === 0) missing.push('Execution Rules')
    if (s.positiveExamples.length === 0) missing.push('Positive Examples')
    if (s.negativeExamples.length === 0) missing.push('Negative Examples')
    if (s.failureHandling.length === 0) missing.push('Failure Handling')
    if (s.relatedTools.length === 0) missing.push('Related Tools')
    if (s.validationRules.length === 0) missing.push('Validation Rules')
    if (s.regressionTests.length === 0) missing.push('Regression Tests')
    if (missing.length > 0) missingSections.push({ skillId: s.id, missing })
  }
  return { valid: skills.length === 12 && missingSections.length === 0, count: skills.length, missingSections }
}
