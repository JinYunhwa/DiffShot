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
    let dimensions = 'min-height:120px'
    let price = 59000
    let color = 'white'
    const target = createServer((req, res) => {
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      if (req.url === '/item')
        return res.end(
          '<main style="width:300px;height:100px"><span id="price">' +
            price +
            '원</span></main>',
        )
      res.end(
        '<meta name="viewport" content="width=device-width"><body style="' +
          dimensions +
          ';background:' +
          color +
          '">',
      )
    }).listen(0, '127.0.0.1')
    await once(target, 'listening')
    const child = spawn(process.execPath, ['server.js'], {
      env: {
        ...process.env,
        DIFFSHOT_SLACK_WEBHOOK: '',
        DIFFSHOT_DISCORD_WEBHOOK: '',
        PORT: '14317',
        DIFFSHOT_DATA: dir,
      },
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
    await page
      .context()
      .grantPermissions(['notifications'], { origin: 'http://127.0.0.1:14317' })
    await page.evaluate(() => {
      const Native = window.Notification
      window.notifications = []
      window.Notification = class extends Native {
        constructor(title, opts) {
          super(title, opts)
          window.notifications.push(opts.body)
          this.close()
        }
      }
    })
    await page.click('#bell')
    await page.click('#desktopAlerts')
    await wait('브라우저 알림 끄기')
    await page.click('#closeInbox')
    await page.click('#toggleSettings')
    await page.fill('#minutes', '1')
    await page.fill('#threshold', '5')
    await page.click('#enable')
    await wait('1분마다')
    color = 'white'
    await page.click('#check')
    await wait('알림 1')
    assert.equal(await page.evaluate(() => window.notifications.length), 1)
    await page.click('#bell')
    await page.click('#events button')
    await wait('알림 0')
    await page
      .locator('#stats')
      .filter({ hasText: '100.00% 변경' })
      .waitFor({ timeout: 5000 })
    await page.click('#toggleSettings')
    await page.click('#pause')
    await page
      .locator('#watchStatus')
      .filter({ hasText: '일시정지' })
      .waitFor({ timeout: 5000 })
    await page.reload()
    await page
      .locator('#watchStatus')
      .filter({ hasText: '일시정지' })
      .waitFor({ timeout: 5000 })
    await page.click('#bell')
    assert.equal(await page.locator('#events button').count(), 1)
    assert.equal(await page.locator('#events .active').count(), 0)
    await page.click('#closeInbox')
    await page.click('#toggleSettings')
    await page.click('#enable')
    await wait('1분마다')
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    await page.click('#options summary')
    await page.selectOption('#scope', 'element')
    await page.fill('#selector', 'body')
    await page.fill('#ignore', '.ad')
    await page.fill('#url', 'http://127.0.0.1:' + target.address().port)
    await page.click('#capture')
    await page
      .locator('#detail')
      .filter({ hasText: 'body · 제외 .ad' })
      .waitFor({ timeout: 6000 })
    await page.click('#pin')
    await wait('★ 기준 #1 해제')
    await page.click('#repeat')
    await page
      .locator('#stats')
      .filter({ hasText: '0.00%' })
      .waitFor({ timeout: 6000 })
    dimensions = 'width:100px;height:60px'
    await page.click('#repeat')
    await page
      .locator('#stats')
      .filter({ hasText: '100.00%' })
      .waitFor({ state: 'hidden' })
    await page.waitForFunction(
      () =>
        document.querySelector('#after').naturalWidth === 100 &&
        document.querySelector('#stage').style.aspectRatio !== '',
    )
    const widths = await page.evaluate(() =>
      ['after', 'before'].map(
        (id) => document.getElementById(id).getBoundingClientRect().width,
      ),
    )
    assert.ok(widths[0] < widths[1] / 2)
    await page.fill(
      '#url',
      'http://127.0.0.1:' + target.address().port + '/item',
    )
    await page.fill('#selector', 'main')
    await page.click('#capture')
    await page
      .locator('#detail')
      .filter({ hasText: '/item' })
      .waitFor({ timeout: 10000 })
    await page.click('#toggleSettings')
    await page.fill('#threshold', '100')
    await page.selectOption('#watchType', 'price')
    await page.click('#enable')
    await page
      .locator('#watchStatus')
      .filter({ hasText: '가격 변경' })
      .waitFor()
    price = 49000
    await page.click('#check')
    await page
      .locator('#bell')
      .filter({ hasText: '알림 1' })
      .waitFor({ timeout: 12000 })
    await page.click('#bell')
    await page
      .locator('#events button')
      .filter({ hasText: '가격 변경' })
      .click()
    await page
      .locator('#reviewRows')
      .filter({ hasText: '하락 ₩10,000' })
      .waitFor({ timeout: 5000 })
    assert.match(await page.innerText('#reviewRows'), /59000원 → 49000원/)
    assert.deepEqual(errors, [])
  },
)
