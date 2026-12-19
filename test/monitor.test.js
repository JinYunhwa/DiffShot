import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { library } from '../store.js'
import { watches } from '../watches.js'
import { monitor } from '../monitor.js'

test('a pinned baseline detects cumulative change without duplicate alerts', async (t) => {
  const { db, shot, plans, tick } = fixture(t)
  db.pin(shot.id)
  plans.configure(shot, 1, 20, true)
  let n = 10
  const worker = monitor(db, plans, async () => image(n))
  tick()
  await worker.check()
  n = 25
  tick()
  await worker.check()
  tick()
  await worker.check()
  assert.equal(plans.state().alerts.length, 1)
  assert.equal(plans.state().alerts[0].before, shot.id)
  assert.equal(plans.state().alerts[0].rate, 25)
  db.pin(shot.id)
  assert.ok(!db.list().some((s) => s.baseline))
})
test('opt-in price detection seeds a legacy screenshot once and ignores unrelated text', async (t) => {
  const { db, plans, shot, tick } = fixture(t)
  const png = image(0)
  let text = '정가 10,000원'
  const worker = monitor(db, plans, async () => ({
    png,
    text,
    dom: {
      nodes: [
        { path: '#price', tag: 'div', text, rect: [0, 0, 99, 10], attrs: {} },
      ],
    },
  }))
  plans.configure(shot, 1, 99, true, 'price')
  tick()
  await worker.check()
  assert.equal(db.list().length, 2)
  assert.equal(plans.state().alerts.length, 0)
  text = '판매가 10,000원'
  tick()
  await worker.check()
  assert.equal(db.list().length, 2)
  text = '판매가 9,900원'
  tick()
  await worker.check()
  tick()
  await worker.check()
  assert.equal(plans.state().alerts.length, 1)
  assert.equal(plans.state().alerts[0].reason, 'price')
  assert.equal(plans.state().alerts[0].rate, 0)
  assert.equal(db.list().length, 3)
})
test('migrating an unchanged legacy frame preserves the pinned comparison without a new alert', async (t) => {
  const { db, shot, plans, tick } = fixture(t)
  db.pin(shot.id)
  db.add(shot.url, shot.mode, image(50))
  plans.configure(shot, 1, 5, true, 'dom')
  const worker = monitor(db, plans, async () => ({
    png: image(50),
    dom: { nodes: [] },
  }))
  tick()
  await worker.check()
  assert.equal(plans.state().alerts.length, 0)
  assert.equal(plans.get(shot).rate, 50)
  assert.ok(db.dom(db.list()[0].id))
})
function image(n) {
  const png = new PNG({ width: 10, height: 10 })
  png.data.fill(255)
  for (let i = 0; i < n; i++) png.data.fill(0, i * 4, i * 4 + 3)
  return PNG.sync.write(png)
}
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'diffshot-watch-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const db = library(dir)
  const shot = db.add('https://example.org/', 'desktop', image(0))
  let now = 0
  const reload = () => watches(dir, () => now)
  return { db, shot, reload, plans: reload(), tick: () => (now += 60000) }
}
test('persist schedules, ignore duplicates and alert exactly at threshold', async (t) => {
  const { db, shot, plans, reload, tick } = fixture(t)
  for (const [min, pct] of [
    [0, 1],
    [1, 101],
    [1, -1],
    [2.5, 50],
    [1, NaN],
  ])
    assert.throws(() => plans.configure(shot, min, pct, true))
  plans.configure(shot, 1, 20, true)
  const saved = reload()
  let n = 0
  const worker = monitor(db, saved, async () => image(n))
  assert.equal(saved.due(), undefined)
  tick()
  await worker.check()
  assert.equal(db.list().length, 1)
  n = 10
  tick()
  await worker.check()
  assert.equal(db.list().length, 2)
  assert.equal(saved.state().alerts.length, 0)
  n = 30
  tick()
  await worker.check()
  const [alert] = saved.state().alerts
  assert.equal(alert.rate, 20)
  assert.equal(alert.before, db.list()[1].id)
  saved.mark(alert.after)
  assert.ok(reload().state().alerts[0].read)
  saved.forget(db.list()[0], [])
  assert.deepEqual(reload().state(), { jobs: [], alerts: [] })
})
test('serialize checks, discard paused work and recover from failures', async (t) => {
  const { db, shot, plans, tick } = fixture(t)
  let resolve
  plans.configure(shot, 1, 1, true)
  tick()
  const worker = monitor(db, plans, () => new Promise((r) => (resolve = r)))
  const running = worker.check()
  await worker.check()
  plans.configure(shot, 1, 1, false)
  resolve(image(100))
  await running
  assert.equal(db.list().length, 1)
  tick()
  assert.equal(plans.due(), undefined)
  plans.configure(shot, 1, 1, true)
  tick()
  await monitor(db, plans, async () => {
    throw Error('offline')
  }).check()
  assert.equal(plans.get(shot).error, 'offline')
  assert.equal(plans.due(), undefined)
  tick()
  await monitor(db, plans, async () => image(100)).check()
  assert.equal(plans.get(shot).error, undefined)
  assert.equal(plans.state().alerts.length, 1)
})
