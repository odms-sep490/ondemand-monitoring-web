import { expect, test } from '@playwright/test'

// Drone flies north at 15 m/s; the controller reports its latest PX4 position via the controller event stream.
const START = { lat: 10.80, lon: 106.70 }
const SPEED_MPS = 15

test('drone marker and camera move continuously while flying', async ({ page }) => {
  // Only the controller is simulated. The event subscriber, telemetry hook and map are real.
  await page.addInitScript(({ start, speed }) => {
    class TelemetrySource {
      onmessage?: (event: MessageEvent) => void
      timer: number
      constructor(url: string) {
        if (!url.endsWith('/api/events')) throw new Error('Unexpected stream ' + url)
        const t0 = performance.now()
        this.timer = window.setInterval(() => {
          const latitude = start.lat + speed * (performance.now() - t0) / 111_320_000
          const status = {
            online: true, inAir: true, missionId: 'MS-1', deviceId: 'DRN-1', positionReady: true,
            positionGps: { latitude, longitude: start.lon, absoluteAltitudeM: 40, relativeAltitudeM: 30 },
            yawDeg: 0, speedMps: speed, batteryPercent: 88, batteryDrainMode: 'CRUISE',
          }
          this.onmessage?.(new MessageEvent('message', { data: JSON.stringify({ status }) }))
        }, 200)
      }
      close() { clearInterval(this.timer) }
    }
    Object.defineProperty(window, 'EventSource', { value: TelemetrySource })
  }, { start: START, speed: SPEED_MPS })
  await page.route('**/api/zones**', (route) => route.fulfill({ json: { data: [] } }))
  await page.goto('/e2e/harness/flight.html')

  const marker = page.locator('.satellite-drone-arrow-icon')
  await expect(marker).toBeVisible({ timeout: 15_000 })
  await page.waitForTimeout(1500) // let telemetry settle

  // Sample the marker's map position (relative to the map pane) every 100 ms for 6 s.
  const latitude = page.getByTestId('camera-latitude')
  const initialLatitude = Number(await latitude.textContent())
  expect(initialLatitude).toBeGreaterThan(START.lat)
  const samples: number[] = await page.evaluate(async () => {
    const out: number[] = []
    for (let i = 0; i < 60; i += 1) {
      const el = document.querySelector('.satellite-drone-arrow-icon') as HTMLElement
      const m = /translate3d\(([-\d.]+)px, ([-\d.]+)px/.exec(el.style.transform)
      out.push(m ? Number(m[2]) : NaN)
      await new Promise((r) => setTimeout(r, 100))
    }
    return out
  })
  const moved = samples.slice(1).map((y, i) => Math.abs(y - samples[i]) > 0.05)
  const movingRatio = moved.filter(Boolean).length / moved.length
  let longestStill = 0
  let run = 0
  for (const m of moved) { run = m ? 0 : run + 1; longestStill = Math.max(longestStill, run) }
  console.log(`moving=${(movingRatio * 100).toFixed(0)}% longestStill=${longestStill * 100}ms`)

  expect(Number(await latitude.textContent())).toBeGreaterThan(initialLatitude + (SPEED_MPS * 5) / 111_320)
  expect(movingRatio).toBeGreaterThan(0.85)
  expect(longestStill).toBeLessThanOrEqual(4) // never frozen for more than ~0.4 s
})
