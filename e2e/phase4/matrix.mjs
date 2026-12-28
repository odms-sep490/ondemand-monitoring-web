import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'

const origin = 'http://127.0.0.1:53417'
process.env.VITE_API_BASE_URL = origin
const fixture = `
<div id="root"></div>
<script type="module">
import '@ant-design/v5-patch-for-react-19'
import React from 'react'
import {createRoot} from 'react-dom/client'
import {ChecklistBoard} from '/src/features/customer/pages/CreateOrder/objectChecklists/ChecklistBoard.tsx'
const en=location.search.includes('en')
const tr=(vi,enText)=>en?enText:vi
const objects=Array.from({length:20},(_,i)=>({id:'o'+i,name:tr('Khu ','Site ')+i}))
const serviceApplications=objects.map(o=>({objectId:o.id,applicationId:o.id,serviceId:'service'}))
const tasks=Array.from({length:150},(_,i)=>{
 const objectId=objects[i%20].id
 return {code:'T'+i,objectId,titleVi:'Kiểm tra mặt ngoài '+i,titleEn:'Exterior inspection '+i,
 sources:[{serviceId:'service',applicationId:objectId,intent:'DEFAULT',selected:true,outcome:'RECOMMENDED'}]}
})
function Board(){
 const [choices,change]=React.useState([])
 return React.createElement(ChecklistBoard,{
 draftId:'isolated',body:{objects,serviceApplications},result:{tasks,uncovered:[],advice:[]},choices,tr,
 serviceName:()=>tr('Giám sát','Monitoring'),busy:false,labels:{RECOMMENDED:tr('Đề xuất','Suggested')},
 update:(task,source,patch)=>change([{applicationId:source.applicationId,code:task.code,...patch}]),
 change,evidence:()=>null})
}
createRoot(document.querySelector('#root')).render(React.createElement(Board))
</script>`
const server = await createServer({
  configFile: false,
  envDir: false,
  cacheDir: resolve(tmpdir(), 'odms-p417-vite'),
  server: { host: '127.0.0.1', port: 53417, strictPort: true },
  optimizeDeps: {
    include: ['react', 'react-dom/client', 'antd', '@ant-design/icons'],
  },
  plugins: [
    {
      name: 'isolated-board',
      configureServer(s) {
        s.middlewares.use('/matrix', async (req, res) => {
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(await s.transformIndexHtml('/matrix.html', fixture))
        })
      },
    },
  ],
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    channel: process.env.P417_BROWSER || 'chrome',
  })
  for (const width of [1360, 390])
    for (const lang of ['vi', 'en']) {
      const page = await browser.newPage({
        viewport: { width, height: 840 },
        serviceWorkers: 'block',
      })
      page.setDefaultTimeout(10000)
      const errors = []
      page.on('pageerror', (e) => {
        console.error(e.message)
        errors.push(e.message)
      })
      await page.route('**/*', (route) => {
        const u = new URL(route.request().url())
        if (u.origin !== origin || u.pathname.startsWith('/api/')) {
          errors.push(u.pathname)
          return route.abort()
        }
        return route.continue()
      })
      await page.goto(origin + '/matrix?' + lang)
      const en = lang === 'en'
      const search = page.getByRole('textbox', {
        name: en ? 'Search tasks' : 'Tìm công việc',
      })
      await search.waitFor()
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        true,
        'page overflow ' + width,
      )
      await search.focus()
      await page.keyboard.press('Tab')
      assert.equal(
        await page.evaluate(() =>
          document.activeElement.getAttribute('aria-pressed'),
        ),
        'true',
      )
      const detail = page
        .getByRole('button', {
          name: en ? /Details · Exterior/ : /Chi tiết · Kiểm tra/,
        })
        .first()
      await detail.press('Enter')
      await page.getByRole('dialog').waitFor()
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
      const checkbox = page.getByRole('checkbox').first()
      await checkbox.press('Space')
      assert.equal(await checkbox.isChecked(), false)
      const samples = await page.evaluate(async () => {
        const paint = () =>
          new Promise((resolve) =>
            window.requestAnimationFrame(() =>
              window.requestAnimationFrame(resolve),
            ),
          )
        const times = [[], [], []]
        const measure = async (i, fn) => {
          const start = window.performance.now()
          fn()
          await paint()
          times[i].push(window.performance.now() - start)
        }
        for (let i = 0; i < 20; i++) {
          await measure(0, () =>
            document.querySelector('.od-work input[type=checkbox]').click(),
          )
          await measure(1, () => {
            const select = document.querySelector('.od-work-list > select')
            if (window.innerWidth < 760) {
              select.selectedIndex = (i + 1) % 20
              select.dispatchEvent(
                new window.Event('change', { bubbles: true }),
              )
            } else
              document
                .querySelectorAll('.od-work aside button')
                [(i + 1) % 20].click()
          })
          await measure(2, () =>
            document.querySelector('.od-work article header button').click(),
          )
          if (!document.querySelector('[role=dialog]'))
            throw Error('drawer did not render')
          document.querySelector('.ant-drawer-close').click()
          await paint()
        }
        return times.map((values) =>
          Math.round(values.sort((a, b) => a - b)[18]),
        )
      })
      assert.deepEqual(errors, [])
      console.log('P417', width, lang, 'checkbox/switch/drawer p95_ms', samples)
      await page.close()
    }
} finally {
  await browser?.close()
  await server.close()
}
