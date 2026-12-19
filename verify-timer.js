import { createServer } from 'node:http'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
const dir = mkdtempSync(join(tmpdir(), 'diffshot-timer-'))
let color = 'white'
const target = createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html')
  res.end('<body style="background:' + color + '">')
}).listen(0, '127.0.0.1')
await once(target, 'listening')
const child = spawn(process.execPath, ['server.js'], {
  env: {
    ...process.env,
    DIFFSHOT_SLACK_WEBHOOK: '',
    DIFFSHOT_DISCORD_WEBHOOK: '',
    DIFFSHOT_DATA: dir,
    PORT: '14319',
  },
})
try {
  await Promise.race([
    once(child.stdout, 'data'),
    once(child, 'exit').then(() => {
      throw Error('Test server failed')
    }),
  ])
  async function api(path, post = false) {
    const res = await fetch(
      'http://127.0.0.1:14319' + path,
      post ? { method: 'POST', headers: { 'X-DiffShot': '1' } } : {},
    )
    assert.ok(res.ok)
    return res.json()
  }
  const shot = await api(
    '/capture?mode=desktop&url=http://127.0.0.1:' + target.address().port,
    true,
  )
  const job = await api(
    '/schedule?id=' + shot.id + '&enabled=true&minutes=1&threshold=10',
    true,
  )
  color = 'black'
  await sleep(58000)
  assert.equal((await api('/monitor')).alerts.length, 0)
  for (let i = 0; i < 30; i++) {
    await sleep(1000)
    const { alerts } = await api('/monitor')
    if (alerts.length) {
      assert.equal(alerts.length, 1)
      assert.equal(alerts[0].before, shot.id)
      assert.equal(alerts[0].rate, 100)
      assert.ok(alerts[0].time >= job.next)
      console.log('Timer passed', alerts[0].time - shot.time, 'ms')
      break
    }
    if (i === 29) throw Error('No scheduled alert')
  }
} finally {
  target.close()
  if (child.exitCode === null) {
    child.kill()
    await once(child, 'exit')
  }
  rmSync(dir, { recursive: true, force: true })
}
