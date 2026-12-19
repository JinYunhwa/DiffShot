import { library } from '../store.js'
import { mkdtempSync, rmSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze } from '../analysis.js'
test('legacy images stay readable and deletion cleans associated DOM data', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'diffshot-old-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const db = library(dir)
  const old = db.add('https://example.org', 'desktop', Buffer.from('old'))
  const now = db.add(
    old.url,
    old.mode,
    Buffer.from('new'),
    {},
    'text',
    dom('500원'),
  )
  const other = db.add(old.url, 'mobile', Buffer.from('mobile'))
  assert.throws(() => db.domPair(old.id, other.id))
  assert.equal(analyze(...db.domPair(old.id, now.id)), null)
  assert.equal(db.dom(old.id), null)
  assert.deepEqual(library(dir).dom(now.id), dom('500원'))
  db.remove(now.id)
  assert.ok(!readdirSync(dir).some((name) => name.startsWith(now.id)))
  assert.equal(db.read(old.id).toString(), 'old')
})
const dom = (text, attrs = {}) => ({
  nodes: [{ path: '#price', tag: 'span', text, attrs, rect: [0, 0, 50, 20] }],
  limited: false,
})
test('identify a price decrease and detect layout, attributes and added elements', () => {
  const after = dom('판매가 49,000원', { title: '판매가' })
  after.nodes[0].rect[0] = 15
  after.nodes.push({ path: '#sale', tag: 'b', text: '세일' })
  const r = analyze(dom('₩59,000'), after)
  assert.deepEqual(r.counts, {
    price: 1,
    text: 1,
    attribute: 1,
    layout: 1,
    added: 1,
  })
  assert.equal(r.items[0].delta, -10000)
  assert.equal(analyze(after, dom('')).counts.removed, 1)
  assert.equal(analyze(dom('$10.25'), dom('$10.30')).items[0].delta, 0.05)
})
test('avoid ambiguous prices, currency changes and unavailable snapshots', () => {
  for (const [a, b] of [
    ['보유 2개', '보유 1개'],
    ['$10', '€12'],
    ['100원 200원', '110원 220원'],
    ['5,00원', '600원'],
    ['12,000원', '12000원'],
  ]) {
    assert.equal(analyze(dom(a), dom(b)).counts.price, undefined)
  }
  assert.equal(analyze(null, dom('')), null)
})
