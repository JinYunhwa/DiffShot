import { changes } from '../text.js'
test('detect changed lines and handle old screenshots', () => {
  assert.deepEqual(
    changes('same\n1', 'same\n2').map((x) => x.type),
    ['del', 'ins'],
  )
  assert.deepEqual(changes('ok', 'ok'), [])
  assert.equal(changes(null, 'ok'), null)
})
import { key } from '../public/profile.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { PNG } from 'pngjs'
import { compare } from '../compare.js'
test('white extensions count in either direction', () => {
  const white = (height) => {
    const x = new PNG({ width: 20, height })
    x.data.fill(255)
    return PNG.sync.write(x)
  }
  for (const [a, b] of [
    [10, 15],
    [15, 10],
  ]) {
    const r = compare(white(a), white(b))
    assert.equal(r.count, 100)
    assert.equal(r.total, 300)
    assert.equal(PNG.sync.read(r.png).data.at(-3), 36)
  }
})
test('legacy viewport history stays independent of new scopes', () => {
  const old = { url: 'https://example.org/', mode: 'desktop' }
  assert.equal(key(old), key({ ...old, options: { ignore: [] } }))
  assert.notEqual(key(old), key({ ...old, options: { fullPage: true } }))
})
