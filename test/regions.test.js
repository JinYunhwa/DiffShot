import test from 'node:test'
import assert from 'node:assert/strict'
import { PNG } from 'pngjs'
import { locate } from '../regions.js'
test('group diagonal neighbors without wrapping across rows and clip to edges', () => {
  const img = new PNG({ width: 41, height: 31 })
  for (const [x, y] of [
    [40, 0],
    [0, 8],
    [8, 16],
    [40, 30],
  ])
    img.data.writeUInt32BE(0xff2464ff, 4 * (y * 41 + x))
  const r = locate(img)
  assert.equal(r.count, 3)
  assert.deepEqual(r.boxes[0], { x: 0, y: 8, width: 16, height: 16, pixels: 2 })
  assert.deepEqual(r.boxes.at(-1), {
    x: 40,
    y: 24,
    width: 1,
    height: 7,
    pixels: 1,
  })
})
test('keep the top forty regions without losing the real count', () => {
  const img = new PNG({ width: 1600, height: 1 })
  for (let x = 0; x < 1600; x += 16) img.data.writeUInt32BE(0xff2464ff, 4 * x)
  const r = locate(img)
  assert.equal(r.count, 100)
  assert.equal(r.boxes.length, 40)
})
