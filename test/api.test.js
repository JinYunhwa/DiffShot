import test from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { route } from '../api.js'
test('versioned JSON capture and schedule route', async () => {
  const req = Object.assign(
    Readable.from([
      Buffer.from('{"mode":"desktop","ignore":[".ad","#clock"]}'),
    ]),
    {
      url: '/api/v1/shots',
      method: 'POST',
      headers: { 'content-type': 'application/json' },
    },
  )
  const shot = { url: '/api/v1/shots/aa', headers: {}, method: 'POST' }
  assert.notEqual((await route(shot, 'localhost')).pathname, '/delete')
  assert.equal(
    (await route({ ...shot, method: 'DELETE' }, 'localhost')).pathname,
    '/delete',
  )
  const url = await route(req, '127.0.0.1')
  assert.equal(url.pathname, '/capture')
  assert.deepEqual(url.searchParams.getAll('ignore'), ['.ad', '#clock'])
  assert.equal(
    (await route({ url: '/api/v1/shots/aa/check', method: 'GET' }, 'localhost'))
      .pathname,
    '/check',
  )
})
