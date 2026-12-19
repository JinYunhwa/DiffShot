import test from 'node:test'
import assert from 'node:assert/strict'
import { matrix } from '../config.js'
import { readFileSync } from 'node:fs'
test('matrix validates unique safe names and mobile profiles', () => {
  const c = JSON.parse(readFileSync('diffshot.example.json'))
  const jobs = matrix(c)
  assert.equal(jobs.length, 4)
  assert.equal(jobs[1].mode, 'mobile')
  assert.throws(() => matrix({ ...c, threshold: 101 }))
  assert.throws(() => matrix({ ...c, pages: [{ name: '../bad' }] }))
  assert.throws(() => matrix({ ...c, pages: [c.pages[0], c.pages[0]] }))
})
