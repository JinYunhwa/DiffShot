import test from 'node:test'
import assert from 'node:assert/strict'
import { PNG } from 'pngjs'
import { snapshot } from '../capture.js'
const html =
  '<style>body{margin:0;height:1800px}main{width:100px;height:60px}</style><main>Hello <span>time</span></main>'
const take = (opts, content = html) => snapshot(null, 'desktop', content, opts)
test('full page and precise CSS target dimensions', async () => {
  const full = PNG.sync.read(
    (await take({ fullPage: true, viewport: [640, 480] })).png,
  )
  assert.deepEqual([full.width, full.height], [640, 1800])
  const card = PNG.sync.read((await take({ selector: 'main' })).png)
  assert.deepEqual([card.width, card.height], [100, 60])
  await assert.rejects(take({ selector: '.missing' }), /하나/)
})
test('ignored content stays out of screenshots and text', async () => {
  const opts = { selector: 'main', ignore: ['span'] }
  const a = await take(opts),
    b = await take(opts, html.replace('time', 'hour'))
  assert.deepEqual(a.png, b.png)
  assert.equal(a.text.trim(), 'Hello')
})
