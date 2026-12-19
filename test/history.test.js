import { library } from '../store.js'
import { watches } from '../watches.js'
import { mkdtempSync, rmSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import test from 'node:test'
import assert from 'node:assert/strict'
import { frames, expired } from '../history.js'
test('preview includes text bytes and stale confirmation cannot remove a new baseline', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'history-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const db = library(dir),
    plans = watches(dir)
  const add = () =>
    db.add(
      'https://example.org',
      'desktop',
      Buffer.from('abc'),
      undefined,
      'hi',
    )
  const a = add(),
    b = add(),
    c = add()
  const job = plans.configure(a, 5, 1, true)
  plans.complete(job, { rate: 100, before: b.id, after: c.id })
  const old = db.preview(c.id, 1)
  assert.equal(old.bytes, 10)
  db.pin(a.id)
  assert.throws(() => db.prune(c.id, 1, old.ids))
  const fresh = db.preview(c.id, 1)
  assert.deepEqual(fresh.ids, [b.id])
  plans.removeAlerts(db.prune(c.id, 1, fresh.ids))
  assert.deepEqual(
    library(dir)
      .list()
      .map((s) => s.id),
    [c.id, a.id],
  )
  assert.equal(plans.state().alerts.length, 0)
  assert.ok(plans.get(c).enabled)
  assert.ok(!readdirSync(dir).some((f) => f.startsWith(b.id)))
})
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
