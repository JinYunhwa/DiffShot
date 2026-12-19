import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'
import { normalize } from '../capture.js'
import { library } from '../store.js'

test('normalize URL and reject file URLs and embedded credentials', () => {
  assert.equal(normalize('example.org'), 'https://example.org/')
  for (const s of ['file:///abc', 'http://user:secret@example.org', ''])
    assert.throws(() => normalize(s))
})

test(
  'capture, compare, select, download and delete in a real browser',
  { timeout: 90000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'diffshot-'))
    let color = 'white'
    const target = createServer((req, res) => {
      res.setHeader('Content-Type', 'text/html')
      res.end(
        '<meta name="viewport" content="width=device-width"><body style="background:' +
          color +
          '">',
      )
    }).listen(0, '127.0.0.1')
    await once(target, 'listening')
    const child = spawn(process.execPath, ['server.js'], {
      env: { ...process.env, PORT: '14317', DIFFSHOT_DATA: dir },
    })
    t.after(async () => {
      target.close()
      if (child.exitCode === null) {
        child.kill()
        await once(child, 'exit')
      }
      rmSync(dir, { recursive: true, force: true })
    })
    await Promise.race([
      once(child.stdout, 'data'),
      once(child, 'exit').then(() => {
        throw Error('Test server stopped')
      }),
    ])
    const browser = await chromium
      .launch({ channel: 'chrome' })
      .catch(() => chromium.launch({ channel: 'msedge' }))
      .catch(() => chromium.launch())
    t.after(() => browser.close())
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('http://127.0.0.1:14317')
    const wait = (text) =>
      page.getByText(text, { exact: false }).first().waitFor({ timeout: 10000 })
    await wait('38.01%')
    await page.fill('#url', 'http://127.0.0.1:' + target.address().port)
    await page.click('#capture')
    await wait('첫 캡처가')
    await page.click('#repeat')
    await wait('0.00%')
    color = 'black'
    await page.click('#repeat')
    await wait('100.00%')
    await page.click('[data-view=diff]')
    await page.locator('#after').evaluate((img) => img.decode())
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#save'),
    ])
    assert.equal(download.suggestedFilename(), 'diffshot-diff.png')
    await page.getByLabel('현재 기록', { exact: true }).selectOption('1')
    await page.waitForFunction(() =>
      document.querySelector('#stats').textContent.startsWith('0.00%'),
    )
    page.once('dialog', (d) => d.accept())
    await page.click('#remove')
    await wait('100.00%')
    await page.selectOption('#mode', 'mobile')
    await page.click('#capture')
    await wait('첫 캡처가')
    const db = library(dir)
    assert.equal(db.list().length, 3)
    const img = PNG.sync.read(db.read(db.list()[0].id))
    assert.deepEqual([img.width, img.height], [390, 844])
    await page.setViewportSize({ width: 375, height: 810 })
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    assert.deepEqual(errors, [])
  },
)
