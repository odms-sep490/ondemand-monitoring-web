/**
 * MiMi AI V21 — Executable Autonomous Evaluation, Multi-Turn Simulation,
 * Voice Evaluation & Automatic Failure Discovery Runner (Vitest).
 *
 * Writes real measured artifacts to:
 *   - on-demand-monitoring-system/mimi-ai/v21/artifacts/eval_report.json
 *   - on-demand-monitoring-system/mimi-ai/v21/artifacts/discovered_bugs.json
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  CUSTOMER_PERSONAS_V21,
  runAutonomousEvaluationV21,
} from '../autonomousEvalFrameworkV21'

const ARTIFACTS_DIR = path.resolve(
  process.cwd(),
  '..',
  'on-demand-monitoring-system',
  'mimi-ai',
  'v21',
  'artifacts',
)

describe('MiMi AI V21 — Autonomous Evaluation, 17-Persona Simulation & Failure Discovery', () => {
  it('runs 300 model-based scenarios + 10 multi-turn trajectories + voice WER/CER eval and persists real artifacts', () => {
    const maxScenarios = Number(process.env.MIMI_V21_MAX_SCENARIOS || '300')
    const seed = Number(process.env.MIMI_V21_SEED || '20261130')
    const report = runAutonomousEvaluationV21({ maxScenarios, seed })

    fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })
    fs.writeFileSync(
      path.join(ARTIFACTS_DIR, 'eval_report.json'),
      JSON.stringify(report, null, 2),
      'utf-8',
    )
    fs.writeFileSync(
      path.join(ARTIFACTS_DIR, 'discovered_bugs.json'),
      JSON.stringify(
        {
          generatedAt: report.generatedAt,
          totalFailures: report.failed,
          criticalBugs: report.criticalBugs,
          deduplicatedGroups: report.deduplicatedBugGroups,
          sampleFailures: report.discoveredFailures,
        },
        null,
        2,
      ),
      'utf-8',
    )

    expect(CUSTOMER_PERSONAS_V21.length).toBe(17)
    expect(report.executedScenarios).toBe(maxScenarios)
    expect(report.coverage.workflowStepsCovered).toBe(6)
    expect(report.coverage.personasCovered).toBe(17)
    expect(report.unauthorizedSubmissionCount).toBe(0)
    expect(report.wrongFieldMutationCount).toBe(0)
    expect(report.wrongStepCount).toBe(0)
    expect(report.passRatePct).toBeGreaterThanOrEqual(98)
    expect(report.multiTurnSimulation.taskCompletionRatePct).toBeGreaterThanOrEqual(95)
  })
})
