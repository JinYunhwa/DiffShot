import { createServer } from 'node:http'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { readFileSync, appendFileSync } from 'node:fs'
// Use a local fixture with no fonts or remote requests so the reference
// images are reproducible on Linux and Windows.
const fixture = createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html')
  res.end(readFileSync('ci/page.html'))
}).listen(14327, '127.0.0.1')
await once(fixture, 'listening')
try {
  const child = spawn(
    process.execPath,
    ['cli.js', process.argv[2] || 'test', '-c', 'ci/config.json'],
    { stdio: 'inherit' },
  )
  const [code] = await once(child, 'exit')
  process.exitCode = code ?? 2
  if (process.env.GITHUB_STEP_SUMMARY) {
    const rows = JSON.parse(readFileSync('.diffshot/results/summary.json'))
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      '## DiffShot\n\n' +
        rows
          .map(
            (r) =>
              '- ' +
              r.id +
              ' · ' +
              r.status +
              ' ' +
              (r.rate == null ? '' : r.rate.toFixed(3) + '%'),
          )
          .join('\n') +
        '\n',
    )
  }
} finally {
  fixture.close()
}
