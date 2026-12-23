import { expect, test } from '@playwright/test'

for (const width of [1280, 390]) {
  test(`Staff workspace without a flight controller at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const errors: string[] = []
    const calls: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('request', request => calls.push(new URL(request.url()).pathname))
    const id = 'laptop-test'
    let complete = false
    const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
    const evidence = [
      { mediaId: 'roof', evidenceId: 'a', mediaType: 'IMAGE', fileName: 'roof.png', previewUrl: photo },
      { mediaId: 'flight', evidenceId: 'b', mediaType: 'VIDEO', fileName: 'flight.mp4' },
    ].map(link => ({ ...link, mediaStatus: 'AVAILABLE', validatedAt: new Date().toISOString() }))
    await page.route(/^https?:\/\/[^/]+\/api\//, route => {
      const path = new URL(route.request().url()).pathname
      const mission = { id, missionCode: 'MS-01234', status: 'IN_PROGRESS', deviceId: 'drone',
        actualStartAt: new Date(Date.now() - 600000).toISOString(), scheduledEndAt: new Date(Date.now() + 600000).toISOString() }
      let data: unknown = { items: [], totalPages: 0, page: 0, totalItems: 0 }
      if (path.endsWith('/permissions')) data = { canUploadMedia: true, canExecuteMonitoringChecklist: true, canControlFlight: true, canAttachChecklistEvidence: true }
      else if (path.endsWith('/media/flight/original-view')) data = {
        mediaId: 'flight', viewUrl: '/assets/landing/hero/hero-drone.mp4',
      }
      else if (path.endsWith('/result')) data = null
      else if (path.endsWith('/checklist-executions')) data = {
        missionId: id, readyForSubmission: complete, evidenceQuantity: { ready: complete, checklists: [] },
        executions: [{id: 'row', content: 'Kiểm tra mái công trình', displayOrder: 1, executionSteps: ['Chụp toàn cảnh'],
          executionStatus: complete ? 'COMPLETED' : 'PENDING', assessmentStatus: 'NOT_ASSESSED',
          minimumImageCount: 1, eligibleImageCount: Number(complete), evidenceRequirementSatisfied: complete, evidence: complete ? evidence : []}],
      }
      else if (path.endsWith('/' + id) || /\/(return|postflight)$/.test(path)) data = mission
      return route.fulfill({ json: { success: true, data } })
    })
    await page.goto('/e2e/harness/manual-upload.html')
    const steps = page.locator('.mcw-steps button')
    await expect(steps).toHaveCount(4)
    for (let i = 0; i < 4; i++) {
      await steps.nth(i).click()
      if (i === 1) {
        const picker = page.locator('.staff-media-import input[type=file]')
        await picker.setInputFiles({
          name: 'roof.png', mimeType: 'image/png',
          buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'),
        })
        await expect(page.locator('.staff-media-import-row summary')).toContainText('roof.png')
        await page.locator('.staff-media-import-row summary').click()
        const submit = page.locator('.staff-media-import__submit')
        await expect(submit).toBeDisabled()
        const captured = page.locator('.staff-media-import input[type=datetime-local]')
        await captured.fill((await captured.getAttribute('max'))!)
        await expect(submit).toBeDisabled()
        await expect(page.locator('.staff-media-import textarea')).toHaveCount(0)
        await page.getByRole('button', { name: 'Xác nhận thời gian', exact: true }).click()
        await expect(submit).toBeEnabled()
        await page.locator('.staff-media-import__clear').click()
        await picker.setInputFiles(['a.jpg', 'b.mp4'].map(name => ({
          name, mimeType: name.endsWith('jpg') ? 'image/jpeg' : 'video/mp4', buffer: Buffer.from(name),
        })))
        await expect(submit).toBeDisabled()
        await page.getByRole('button', { name: 'Xác nhận cho 2 tệp' }).click()
        await expect(submit).toBeEnabled()
        await page.locator('.staff-media-import__clear').click()
      }
      else await expect(page.getByText('Kiểm tra mái công trình').first()).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    }
    const finish = page.locator('footer button').last()
    await expect(finish).toBeDisabled()
    expect(calls.some(path => path.endsWith('/return'))).toBe(false)
    complete = true
    await page.locator('.mcw-header button').click()
    await expect(finish).toBeEnabled()
    const gallery = page.getByRole('list', { name: /Bằng chứng đã gắn/ })
    const toggle = page.getByRole('button', { name: /Kiểm tra mái công trình/ })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(gallery).toHaveCount(0)
    await toggle.click()
    await expect(gallery.getByText('roof.png')).toBeVisible()
    await gallery.getByRole('button', { name: /Xem video · flight.mp4/ }).click()
    const video = page.locator('.shared-video-preview video')
    await expect(video).toBeVisible()
    await expect.poll(() => video.evaluate(node => (node as HTMLVideoElement).videoWidth)).toBeGreaterThan(0)
    await video.evaluate(node => (node as HTMLVideoElement).play())
    await page.locator('.shared-video-preview .ant-modal-close').click()
    await expect(video).not.toBeVisible()
    await gallery.locator('.shared-image-preview').click()
    await expect(page.locator('.ant-image-preview-img').first()).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.ant-image-preview-img').first()).not.toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await toggle.click()
    await expect(gallery).toHaveCount(0)
    await finish.click()
    await expect(page).toHaveURL(/#portal\/staff\/postflight\/laptop-test$/)
    expect(calls.filter(path => /\/api\/(control|media\/local)/.test(path))).toEqual([])
    expect(errors).toEqual([])
  })
}
