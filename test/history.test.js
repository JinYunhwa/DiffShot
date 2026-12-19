import test from 'node:test'
import assert from 'node:assert/strict'
import { frames, expired } from '../history.js'
const shots = Array.from({ length: 65 }, (_, i) => ({
  id: String(65 - i),
  mode: 'desktop',
  url: 'https://example.org',
  time: 100,
  baseline: i === 62,
}))
shots.unshift({ ...shots[0], id: 'other', options: { fullPage: true } })
test('select consecutive history without mixing scopes or relying on timestamps', () => {
  assert.deepEqual(
    frames(shots, '3', '5').map((s) => s.id),
    ['3', '4', '5'],
  )
  assert.equal(frames(shots, '1', '60').length, 60)
  for (const pair of [
    ['1', '61'],
    ['2', '1'],
    ['3', 'other'],
    ['1', '1'],
    ['none', '2'],
  ])
    assert.throws(() => frames(shots, ...pair))
})
test('retention preserves recent shots, pinned reference and other scopes', () => {
  assert.deepEqual(
    expired(shots, '1', 60).map((s) => s.id),
    ['1', '2', '4', '5'],
  )
  assert.throws(() => expired(shots, '1', 0))
})
