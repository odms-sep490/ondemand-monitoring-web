import { expect, it } from 'vitest'

it('does not introduce interval-driven API refreshes into screens; intervals are limited to clocks and local animation', () => {
  const localTimers = new Set([
    'features/finance/CustomerFinance/useDeadline.ts',
    'features/finance/CustomerFinance/components/DeadlineCountdown.tsx',
    'features/drone-operator/omss/screens/RuntimePreflightCheck.tsx',
    'features/drone-operator/omss/components/MissionHeader.tsx',
    'features/drone-operator/pages/Flight/useRenderDiagnostics.ts',
    'features/drone-operator/pages/Flight/useElapsedClock.ts',
    'features/drone-operator/pages/Flight/components/cockpitHooks.ts',
    'features/customer/pages/CreateOrder/objects/ObjectDraftWizard.tsx',
    'shared/components/SurveyCalendar.tsx',
  ])
  const sources = import.meta.glob<string>([
    '/src/**/*.{ts,tsx}', '!/src/**/*.test.*', '!/src/**/tests/**', '!/src/mocks/**',
  ], { query: '?raw', import: 'default', eager: true })
  const unexpected = Object.entries(sources)
    .filter(([path, source]) => /\bsetInterval\s*\(/.test(source) && !localTimers.has(path.replace('/src/', '')))
    .map(([path]) => path)
  expect(unexpected).toEqual([])
})

it('image quality progress uses realtime rather than scheduled HTTP probes', () => {
  const sources = import.meta.glob<string>('/src/features/mission/components/CustomerEvidenceSelection.tsx', { query: '?raw', import: 'default', eager: true })
  expect(Object.keys(sources).length).toBe(1)
  for (const source of Object.values(sources)) {
    expect(source).not.toMatch(/\bset(?:Timeout|Interval)\s*\(/)
    expect(source).toContain('subscribeMissionWorkspaceEvents(')
    expect(source).toContain('subscribeImageQualityEvents(')
  }
})
