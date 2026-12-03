import { readFile } from 'node:fs/promises'
import { createServer } from 'vite'

const heldout = JSON.parse(await readFile(new URL('./heldout.json', import.meta.url), 'utf8'))
const vite = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom' })
try {
  const { detectMimiContextIntent } = await vite.ssrLoadModule(
    '/src/features/customer/lib/createOrder/mimiContextIntent.ts',
  )
  let correct = 0
  let falseClarifications = 0
  for (const row of heldout) {
    const predicted = detectMimiContextIntent(row.text, row.step, row.field)
    if (predicted === row.label) correct++
    else console.log({ expected: row.label, predicted, text: row.text })
    if (row.label === 'delegate' && predicted !== 'delegate') falseClarifications++
  }
  console.log({ correct, total: heldout.length, falseClarifications })
  if (falseClarifications) process.exitCode = 1
} finally {
  await vite.close()
}
