import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { PNG } from 'pngjs'
import { chromium } from 'playwright'
import { library } from '../store.js'

test('inspect independent changes without losing the comparison', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'diffshot-regions-'))
  const db = library(dir)
  const img = new PNG({ width: 400, height: 240 })
  img.data.fill(255)
  const save = () =>
    db.add('https://example.org', 'desktop', PNG.sync.write(img))
  save()
  for (const [x, y, size] of [
    [32, 32, 48],
    [304, 160, 16],
  ]) {
    for (let j = y; j < y + size; j++)
      for (let i = x; i < x + size; i++)
        img.data.writeUInt32BE(0x000000ff, 4 * (j * 400 + i))
  }
  save()
  const child = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, DIFFSHOT_DATA: dir, PORT: '14326' },
  })
  t.after(async () => {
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
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:14326')
  await page.click('[data-view=diff]')
  const buttons = page.locator('#boxes button')
  assert.equal(await buttons.count(), 2)
  await buttons.first().click()
  await page.locator('#cropInfo').filter({ hasText: '48 × 48' }).waitFor()
  await page.selectOption('#scale', '4')
  const pixel = (id) =>
    page
      .locator(id)
      .evaluate(
        (c) =>
          c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1)
            .data[0],
      )
  assert.equal(await pixel('#cropBefore'), 255)
  assert.equal(await pixel('#cropAfter'), 0)
  await page.locator('#closeCrop').focus()
  await page.keyboard.press('ArrowRight')
  await page.locator('#cropInfo').filter({ hasText: '16 × 16' }).waitFor()
  await page.keyboard.press('Escape')
  await page.uncheck('#drawBoxes')
  assert.ok(await buttons.first().isHidden())
  await page.check('#drawBoxes')
  await page.setViewportSize({ width: 375, height: 810 })
  const stage = await page.locator('#stage').boundingBox()
  const small = await buttons.last().boundingBox()
  assert.ok(Math.abs(small.x - stage.x - (stage.width * 304) / 400) < 1)
  await page.click('#inspect')
  await page.locator('#cropInfo').filter({ hasText: '16 × 16' }).waitFor()
  assert.ok(
    await page
      .locator('#magnifier')
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  )
  await page.click('#closeCrop')
  await page.click('[data-view=split]')
  assert.ok(await buttons.first().isHidden())
  assert.deepEqual(errors, [])
})
