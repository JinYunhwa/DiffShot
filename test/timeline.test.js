import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { PNG } from 'pngjs'
import { chromium } from 'playwright'
import { library } from '../store.js'

test('playback, range comparison, GIF duration, cleanup and mobile timeline', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'timeline-ui-'))
  const db = library(dir)
  const saved = []
  for (const [i, color] of [
    0x111111ff, 0xff0000ff, 0x00ff00ff, 0x0000ffff,
  ].entries()) {
    const img = new PNG({ width: 80 + i, height: 50 })
    for (let j = 0; j < img.data.length; j += 4)
      img.data.writeUInt32BE(color, j)
    saved.push(db.add('https://example.org', 'desktop', PNG.sync.write(img)))
  }
  db.pin(saved[0].id)
  const child = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, DIFFSHOT_DATA: dir, PORT: '14328' },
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
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:14328')
  await page.waitForSelector('#pin')
  await page.click('#openTimeline')
  assert.equal(await page.locator('#film button').count(), 4)
  await page.selectOption('#timeFrom', '1')
  await page.selectOption('#timeTo', '2')
  await page.selectOption('#delay', '250')
  await page.click('#play')
  await page.locator('#position').filter({ hasText: '3 / 4' }).waitFor()
  await page.click('#play')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#saveGif'),
  ])
  assert.equal(download.suggestedFilename(), 'diffshot-history.gif')
  const data = readFileSync(await download.path()).toString('base64')
  const result = await page.evaluate(async (encoded) => {
    const decoder = new ImageDecoder({
      type: 'image/gif',
      data: Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)),
    })
    await decoder.tracks.ready
    const frames = []
    for (let i = 0; i < decoder.tracks.selectedTrack.frameCount; i++) {
      const { image } = await decoder.decode({ frameIndex: i })
      const ctx = document.createElement('canvas').getContext('2d')
      ctx.drawImage(image, 0, 0)
      frames.push([
        image.displayWidth,
        image.duration,
        ...ctx.getImageData(0, 0, 1, 1).data,
      ])
      image.close()
    }
    decoder.close()
    return frames
  }, data)
  assert.deepEqual(result, [
    [82, 250000, 255, 0, 0, 255],
    [82, 250000, 0, 255, 0, 255],
  ])
  await page.click('#rangeCompare')
  assert.equal(await page.locator('#history select').first().inputValue(), '2')
  assert.equal(await page.locator('#history select').last().inputValue(), '1')
  await page.setViewportSize({ width: 375, height: 810 })
  await page.click('#openTimeline')
  assert.ok(
    await page
      .locator('#timeline')
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  )
  await page.click('#cleanup summary')
  await page.fill('#keep', '1')
  await page.click('#estimate')
  await page.locator('#estimateText').filter({ hasText: '2장' }).waitFor()
  page.once('dialog', (d) => d.dismiss())
  await page.click('#prune')
  assert.equal(library(dir).list().length, 4)
  page.once('dialog', (d) => d.accept())
  await page.click('#prune')
  await page.waitForSelector('#timeline', { state: 'hidden' })
  assert.deepEqual(
    library(dir)
      .list()
      .map((s) => s.id),
    [saved[3].id, saved[0].id],
  )
  assert.deepEqual(errors, [])
})
