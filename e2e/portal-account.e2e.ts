import { expect, test } from '@playwright/test'

import accounts from '../src/mocks/data/auth-users.json' with { type: 'json' }

for (const { role, accessToken, id, fullName, email } of accounts.users.filter(user => user.isActive)) {
  test(`account menu layout for ${role}`, async ({ page }, testInfo) => {
    test.setTimeout(150_000)
    await page.addInitScript(({ accessToken, ...profile }) => {
      localStorage.setItem('fieldwise.accessToken', accessToken)
      localStorage.setItem('fieldwise.user', JSON.stringify(profile))
    }, { role, accessToken, id, fullName, email })
    await page.goto('/#portal/' + role.toLowerCase())
    const trigger = page.locator('.portal-account-trigger')
    const panel = page.locator('.portal-account-panel')
    await expect(trigger).toBeVisible({timeout: 30000})
    await expect(page.locator('.app-role-sidebar__profile')).toHaveCount(0)
    for (const width of [1440, 1321, 1200, 1024, 992, 768, 390, 320]) {
      await page.setViewportSize({width, height: 850})
      await page.waitForTimeout(450)
      await expect.soft(trigger).toBeInViewport({ratio: 1,timeout: 1000})
      const header = page.locator('header').filter({ has: trigger })
      const problems = await header.evaluate(el => {
        const box = el.getBoundingClientRect()
        const issues: string[] = []
        for (const node of el.querySelectorAll('button, .ant-breadcrumb, .mgr-search, .mgr-support-btn')) {
          const rect = node.getBoundingClientRect()
          if (!rect.width || !rect.height) continue
          if (rect.top < box.top - 1 || rect.bottom > box.bottom + 1 || rect.left < -1 || rect.right > innerWidth + 1) issues.push(node.className)
        }
        return issues
      })
      expect.soft(problems, role + ' at ' + width).toEqual([])
      await trigger.click({timeout: 5000})
      await expect(panel).toBeVisible()
      await page.waitForTimeout(250)
      await page.screenshot({path: testInfo.outputPath(width + '.png'),clip: {x: 0,y: 0,width,height: 325}})
      await expect.soft(panel).toBeInViewport({ratio: 1, timeout: 1000})
      await expect(panel).toContainText(email)
      await expect(panel.getByRole('link')).toHaveAttribute('href', /profile$/)
      await expect(panel.getByRole('button')).toBeVisible()
      await trigger.click()
      await expect(panel).toBeHidden()
    }
    await page.setViewportSize({ width: 1366, height: 820 })
    const language = page.locator('.mgr-lang-toggle')
    await language.getByRole('button', { name: 'English' }).click()
    await expect(language.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')
    await language.getByRole('button', { name: 'Tiếng Việt' }).click()
    await expect(language).toHaveCSS('height', '36px')
    if (role !== 'ADMIN') {
      const bell = page.locator('.odm-notification-trigger')
      await expect(bell).toHaveCSS('width', '40px')
      await bell.click()
      await expect(page.locator('.odm-notification-popover')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.locator('.odm-notification-popover')).toBeHidden()
    }
    await page.screenshot({ path: testInfo.outputPath('light.png'), clip: { x: 896, y: 0, width: 470, height: 80 } })
    await page.locator('.cus-header-actions > .mgr-icon-btn, .mgr-header-right > .mgr-icon-btn').last().click()
    await trigger.click()
    await expect(panel).toBeVisible()
    await page.waitForTimeout(350)
    await page.screenshot({ path: testInfo.outputPath('dark.png'), clip: { x: 896, y: 0, width: 470, height: 270 } })
    await panel.getByRole('link').click()
    await expect(page).toHaveURL(/profile$/)
    await expect(page.locator('.user-profile-back')).toBeVisible()
    page.setDefaultTimeout(8000)
    const profile = page.locator('.user-profile-page')
    const option = (name:string)=>profile.getByRole('button',{name,exact:true})
    await expect(profile).toContainText(email)
    const nav = profile.locator('.up-nav')
    const offsets = await nav.locator(':scope > * > .anticon:first-child').evaluateAll(
      icons => icons.map(icon => Math.round(icon.getBoundingClientRect().left)),
    )
    expect(offsets.length).toBeGreaterThanOrEqual(3)
    expect(new Set(offsets).size).toBe(1)
    await expect(nav.getByRole('button').first()).toHaveCSS('padding-left', '12px')
    await page.screenshot({path:testInfo.outputPath('profile-dark.png')})
    await option('Hiển thị').click()
    await option('Sáng').click()
    await option('English').click()
    await expect(option('Light')).toHaveAttribute('aria-pressed','true')
    await option('Tiếng Việt').click()
    await option('Tài khoản').click()
    await page.screenshot({path:testInfo.outputPath('profile.png')})
    const dialog = page.getByRole('dialog')
    await option('Đổi ảnh đại diện').click()
    const picker = dialog.getByRole('button', { name: 'Chọn ảnh', exact: true })
    await expect(picker).toBeEnabled()
    await dialog.screenshot({ path: testInfo.outputPath('photo.png') })
    const chooser = page.waitForEvent('filechooser')
    await picker.click()
    const png = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 540
      canvas.height = 360
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#2563eb'
      ctx.fillRect(0, 0, 540, 360)
      ctx.fillStyle = '#fff'
      ctx.font = 'bold 96px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('AB', 270, 215)
      return canvas.toDataURL().split(',')[1]
    })
    const buffer = Buffer.from(png, 'base64')
    await (await chooser).setFiles({ name: 'test.png', mimeType: 'image/png', buffer })
    await expect(dialog.getByRole('slider')).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Lưu ảnh' })).toBeEnabled()
    await dialog.screenshot({ path: testInfo.outputPath('crop.png') })
    await dialog.getByRole('button', { name: 'Hủy' }).click()
    await expect(dialog).toBeHidden()
    await option('Bảo mật').click()
    const sessions = profile.locator('.up-sessions')
    await expect(sessions.getByRole('button')).toHaveCount(2)
    await sessions.screenshot({ path: testInfo.outputPath('sessions.png') })
    await option('Đăng xuất mọi thiết bị').click()
    await dialog.getByRole('button', { name: 'Hủy' }).click()
    await expect(dialog).toBeHidden()
    await option('Tài khoản').click()
    await option('Chỉnh sửa hồ sơ').click()
    await profile.getByLabel('Họ và tên').fill('Test edit')
    await option('Hủy').click()
    await expect(profile).not.toContainText('Test edit')
    for (const width of [390,320]) {
      await page.setViewportSize({width,height:844})
      for(const name of ['Tài khoản','Bảo mật','Hiển thị']){
        await option(name).click()
        if (name === 'Tài khoản') {
          await option('Đổi ảnh đại diện').click()
          await expect(dialog).toBeInViewport({ ratio: 1 })
          await dialog.screenshot({ path: testInfo.outputPath('photo-' + width + '.png') })
          await dialog.getByRole('button', { name: 'Hủy' }).click()
          await expect(dialog).toBeHidden()
        }
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
        if(width===390) await page.screenshot({path:testInfo.outputPath(name+'.png')})
      }
    }
  })
}
