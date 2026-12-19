import test from 'node:test'
import assert from 'node:assert/strict'
import { deliver } from '../notify.js'
test('webhooks omit paths and isolate delivery failures', async () => {
  const payloads = []
  const statuses = await deliver(
    { url: 'https://example.org/private?secret', mode: 'mobile', rate: 3 },
    {
      DIFFSHOT_SLACK_WEBHOOK: 'https://hooks.example/a',
      DIFFSHOT_DISCORD_WEBHOOK: 'https://hooks.example/b',
    },
    async (url, opts) => {
      payloads.push(JSON.parse(opts.body))
      assert.ok(!opts.body.includes('private'))
      return { ok: url.endsWith('a') }
    },
  )
  assert.equal(payloads[0].text, payloads[1].content)
  assert.deepEqual(
    statuses.map((s) => s.ok),
    [true, false],
  )
})
