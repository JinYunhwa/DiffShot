import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  readFileSync,
  mkdtempSync,
  rmSync,
  copyFileSync,
  mkdirSync,
  writeFileSync,
} from 'node:fs'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
test('CLI reports missing, approved and changed baselines', (t) => {
  const cwd = mkdtempSync(resolve(tmpdir(), 'diffshot-cli-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const out = resolve(cwd, '.diffshot/results')
  mkdirSync(out, { recursive: true })
  writeFileSync(
    resolve(out, 'captures.json'),
    JSON.stringify([{ id: 'A', threshold: 1 }]),
  )
  const run = (...args) =>
    spawnSync(process.execPath, [resolve('cli.js'), ...args], { cwd }).status
  const shot = resolve(out, 'A.png')
  copyFileSync('demo/before.png', shot)
  assert.equal(run('compare'), 1)
  assert.equal(run('approve', 'A'), 0)
  assert.equal(run('compare'), 0)
  copyFileSync('demo/after.png', shot)
  assert.equal(run('compare'), 1)
  assert.equal(run('report'), 0)
  const html = readFileSync(resolve(out, 'report.html'), 'utf8')
  assert.match(html, /변경 영역 1곳/)
  const [row] = JSON.parse(readFileSync(resolve(out, 'summary.json')))
  assert.equal(row.regions.boxes[0].pixels, 389174)
  assert.equal(html.match(/data:image/g).length, 3)
  assert.equal(run('approve', 'B'), 2)
  writeFileSync(
    resolve(out, 'captures.json'),
    JSON.stringify([
      { id: 'A', threshold: 1 },
      { id: 'B', error: 'failed' },
    ]),
  )
  assert.equal(run('approve'), 2)
  assert.deepEqual(
    readFileSync(resolve(cwd, '.diffshot/baseline/A.png')),
    readFileSync('demo/before.png'),
  )
})
