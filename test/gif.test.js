import test from 'node:test'
import assert from 'node:assert/strict'
import { makeGif } from '../gif.js'
test('worker writes a looping GIF and validates timing', async () => {
  const files = ['demo/before.png', 'demo/after.png']
  const gif = await makeGif(files, 500)
  assert.equal(gif.toString('ascii', 0, 6), 'GIF89a')
  assert.equal(gif.readUInt16LE(6), 1280)
  assert.equal(gif.readUInt16LE(8), 800)
  assert.ok(gif.includes('NETSCAPE2.0'))
  assert.equal(gif.at(-1), 59)
  await assert.rejects(makeGif(files, 0))
})
