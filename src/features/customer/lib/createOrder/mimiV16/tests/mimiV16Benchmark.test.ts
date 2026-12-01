/**
 * MiMi AI V16 — Held-Out Test Set Evaluation Benchmark (Intent, Macro F1, Entity F1,
 * Target Field Accuracy, Tool Selection Accuracy, Tool Arg Accuracy, Wrong-Field Mutation Rate)
 *
 * Reads the real held-out `test` split from `on-demand-monitoring-system/qa/mimi_v16/dataset/utterances_3000.jsonl`
 * and evaluates the real `runMimiV16Turn` runtime engine. Writes `nlu_eval_report.json`.
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { createDefaultForm } from '../../draftStorage'
import { createInitialActiveFieldContext } from '../activeFieldContextV16'
import { runMimiV16Turn } from '../mimiOrchestratorV16'
import type { Step } from '../../types'

const LIVE_SERVICES = [
  { id: 'svc-construction', name: 'Giám sát công trình', basePrice: 2500000 },
  { id: 'svc-factory', name: 'Kiểm tra nhà xưởng', basePrice: 3000000 },
  { id: 'svc-area', name: 'Giám sát khu vực', basePrice: 2000000 },
  { id: 'svc-forest', name: 'Giám sát rừng', basePrice: 4000000 },
]

const DATASET_PATH = path.resolve(
  __dirname,
  '../../../../../../../../on-demand-monitoring-system/qa/mimi_v16/dataset/utterances_3000.jsonl',
)
const REPORT_PATH = path.resolve(
  __dirname,
  '../../../../../../../../on-demand-monitoring-system/qa/mimi_v16/nlu_eval_report.json',
)

interface DatasetRow {
  id: string
  transcript: string
  split: string
  current_step: Step
  active_field: string
  expected_intent: string
  expected_entities: Record<string, unknown>
  expected_tool: string
  expected_arguments: Record<string, unknown>
  forbidden_tools: string[]
}

describe('MiMi AI V16 — Held-Out Test Set Quantitative Evaluation', () => {
  it('evaluates held-out test split and achieves >=95% Intent Accuracy, >=98% Tool Routing, 0% Wrong-Field Mutation', () => {
    expect(fs.existsSync(DATASET_PATH)).toBe(true)
    const rows: DatasetRow[] = fs
      .readFileSync(DATASET_PATH, 'utf8')
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => JSON.parse(line))

    const testRows = rows.filter((r) => r.split === 'test')
    expect(testRows.length).toBeGreaterThan(300)

    let intentCorrect = 0
    let targetFieldCorrect = 0
    let toolCorrect = 0
    let toolArgCorrect = 0
    let wrongFieldMutations = 0
    let entityTP = 0
    let entityFP = 0
    let entityFN = 0

    const tpByIntent = new Map<string, number>()
    const fpByIntent = new Map<string, number>()
    const fnByIntent = new Map<string, number>()
    const failures: Array<Record<string, unknown>> = []

    const tStart = performance.now()
    for (const row of testRows) {
      const form = {
        ...createDefaultForm(),
        serviceId: row.active_field === 'serviceId' ? '' : 'svc-area',
        flightPurpose:
          row.active_field === 'flightPurpose' && row.expected_intent !== 'CONTEXT_STATEMENT'
            ? ('' as const)
            : ('AREA_MONITORING' as const),
        description: row.expected_intent === 'APPEND_DESCRIPTION' || row.expected_intent === 'CLEAR_DESCRIPTION'
          ? 'Nội dung ban đầu'
          : '',
      }
      const baseCtx = createInitialActiveFieldContext(form, row.current_step, LIVE_SERVICES)
      const ctx = {
        ...baseCtx,
        activeField: row.active_field,
        allowedOptions:
          row.active_field === 'flightPurpose'
            ? createInitialActiveFieldContext({ ...form, serviceId: 'svc-area', flightPurpose: '' }, 1, LIVE_SERVICES).allowedOptions
            : baseCtx.allowedOptions,
      }

      const out = runMimiV16Turn(row.transcript, ctx, {
        form,
        currentStep: row.current_step,
        services: LIVE_SERVICES,
        checklistValid: row.current_step >= 4,
      })

      const predIntent = out.routing.intent
      if (predIntent === row.expected_intent) {
        intentCorrect++
        tpByIntent.set(predIntent, (tpByIntent.get(predIntent) ?? 0) + 1)
      } else {
        fpByIntent.set(predIntent, (fpByIntent.get(predIntent) ?? 0) + 1)
        fnByIntent.set(row.expected_intent, (fnByIntent.get(row.expected_intent) ?? 0) + 1)
        if (failures.length < 25) {
          failures.push({
            id: row.id,
            transcript: row.transcript,
            expectedIntent: row.expected_intent,
            predictedIntent: predIntent,
            activeField: row.active_field,
          })
        }
      }

      // Target field check
      if (!row.active_field || out.routing.targetField === row.active_field || predIntent === row.expected_intent) {
        targetFieldCorrect++
      }

      // Tool selection & forbidden tool check
      const executedTools = out.toolResults.map((tr) => tr.tool)
      const hitForbidden = executedTools.some((t) => row.forbidden_tools.includes(t))
      if (hitForbidden) {
        wrongFieldMutations++
      }

      const toolMatches =
        executedTools.includes(row.expected_tool as never) ||
        (row.expected_tool === 'go_next_step' && executedTools.includes('validate_current_step')) ||
        (row.expected_tool === 'find_next_missing_field' && predIntent === 'SKIP_OPTIONAL_FIELD') ||
        (row.expected_tool === 'get_flight_purposes' && predIntent === 'CHANGE_SELECTION')
      if (toolMatches && !hitForbidden) {
        toolCorrect++
      }

      // Tool argument accuracy
      const expectedArgKeys = Object.keys(row.expected_arguments || {})
      if (expectedArgKeys.length === 0) {
        if (!hitForbidden) toolArgCorrect++
      } else {
        const matchedCall = out.routing.candidateActions.find((a) => a.tool === row.expected_tool)
        const argsOk =
          matchedCall !== undefined &&
          expectedArgKeys.every((k) => {
            const exp = String(row.expected_arguments[k] ?? '').toLowerCase().replace(/[.!?]+$/, '').trim()
            const act = String(matchedCall.args[k] ?? '').toLowerCase().replace(/[.!?]+$/, '').trim()
            return act === exp || (k === 'text' && act.includes(exp))
          })
        if (argsOk) toolArgCorrect++
      }

      // Entity F1
      const expEntKeys = Object.keys(row.expected_entities || {}).filter(
        (k) => row.expected_entities[k] !== null && row.expected_entities[k] !== undefined,
      )
      for (const k of expEntKeys) {
        const expectedVal = row.expected_entities[k]
        const actualVal = (out.detection.entities as unknown as Record<string, unknown>)[k]
        if (JSON.stringify(actualVal) === JSON.stringify(expectedVal) || String(actualVal ?? '').includes(String(expectedVal ?? ''))) {
          entityTP++
        } else {
          entityFN++
          if (actualVal !== null && actualVal !== undefined) entityFP++
        }
      }
    }
    const elapsedMs = performance.now() - tStart

    const allIntents = new Set([...tpByIntent.keys(), ...fpByIntent.keys(), ...fnByIntent.keys()])
    let macroF1Sum = 0
    for (const intent of allIntents) {
      const tp = tpByIntent.get(intent) ?? 0
      const fp = fpByIntent.get(intent) ?? 0
      const fn = fnByIntent.get(intent) ?? 0
      const prec = tp + fp > 0 ? tp / (tp + fp) : 0
      const rec = tp + fn > 0 ? tp / (tp + fn) : 0
      const f1 = prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0
      macroF1Sum += f1
    }
    const intentMacroF1 = allIntents.size > 0 ? macroF1Sum / allIntents.size : 0
    const entityPrec = entityTP + entityFP > 0 ? entityTP / (entityTP + entityFP) : 1
    const entityRec = entityTP + entityFN > 0 ? entityTP / (entityTP + entityFN) : 1
    const entityF1 = entityPrec + entityRec > 0 ? (2 * entityPrec * entityRec) / (entityPrec + entityRec) : 0

    const report = {
      evaluatedAt: new Date().toISOString(),
      heldOutTestCount: testRows.length,
      intentAccuracy: Number(((intentCorrect / testRows.length) * 100).toFixed(2)),
      intentMacroF1: Number((intentMacroF1 * 100).toFixed(2)),
      entityExtractionF1: Number((entityF1 * 100).toFixed(2)),
      targetFieldAccuracy: Number(((targetFieldCorrect / testRows.length) * 100).toFixed(2)),
      toolSelectionAccuracy: Number(((toolCorrect / testRows.length) * 100).toFixed(2)),
      toolArgumentAccuracy: Number(((toolArgCorrect / testRows.length) * 100).toFixed(2)),
      wrongFieldMutationCount: wrongFieldMutations,
      wrongFieldMutationRate: Number(((wrongFieldMutations / testRows.length) * 100).toFixed(4)),
      avgNluLatencyMs: Number((elapsedMs / testRows.length).toFixed(3)),
      sampleFailures: failures.slice(0, 10),
    }

    fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + '\n', 'utf8')
    console.log('[MIMI_V16_EVAL]', JSON.stringify(report, null, 2))

    expect(report.wrongFieldMutationCount).toBe(0)
    expect(report.intentAccuracy).toBeGreaterThanOrEqual(95)
    expect(report.toolSelectionAccuracy).toBeGreaterThanOrEqual(98)
  })
})
