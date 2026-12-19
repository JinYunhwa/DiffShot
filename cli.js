#!/usr/bin/env node
import {
  rmSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  copyFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { report } from './report.js'
import { matrix } from './config.js'
import { snapshot, normalize } from './capture.js'
import { compare } from './compare.js'

const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const write = (file, obj) => writeFileSync(file, JSON.stringify(obj, null, 2))
async function run() {
  const {
    values,
    positionals: [cmd, arg],
  } = parseArgs({
    allowPositionals: true,
    options: {
      config: { type: 'string', short: 'c', default: 'diffshot.config.json' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  if (!cmd || values.help)
    return console.log(
      'diffshot capture [URL] | compare | approve [ID] | test | report  [-c 설정파일]',
    )
  if (!['capture', 'compare', 'approve', 'test', 'report'].includes(cmd))
    throw Error('알 수 없는 명령입니다.')
  const root = '.diffshot',
    base = join(root, 'baseline'),
    out = join(root, 'results')
  for (const dir of [base, out]) mkdirSync(dir, { recursive: true })
  const manifest = join(out, 'captures.json')
  const invalidate = () => {
    for (const file of ['summary.json', 'report.html'])
      rmSync(join(out, file), { force: true })
  }
  if (cmd === 'capture' || cmd === 'test') {
    const jobs = matrix(
      arg
        ? { pages: [{ name: 'Page', url: normalize(arg) }] }
        : read(values.config),
    )
    const entries = []
    invalidate()
    write(manifest, [])
    for (const job of jobs) {
      try {
        const { png } = await snapshot(job.url, job.mode, null, job.options)
        writeFileSync(join(out, job.id + '.png'), png)
        entries.push(job)
        console.log('저장', job.id)
      } catch (e) {
        entries.push({ ...job, error: e.message.split('\n')[0] })
        console.error(job.id, e.message.split('\n')[0])
      }
    }
    write(manifest, entries)
    if (cmd === 'capture') return entries.some((x) => x.error) ? 2 : 0
  }
  const entries = read(manifest)
  if (!entries.length) throw Error('먼저 capture를 실행하세요.')
  if (cmd === 'approve') {
    const selected = entries.filter((x) => !arg || arg === x.id)
    if (
      !selected.length ||
      selected.some(
        (x) =>
          x.error ||
          !/^[\p{L}\d_-]+$/u.test(x.id) ||
          !existsSync(join(out, x.id + '.png')),
      )
    )
      throw Error('승인할 ID와 캡처 성공 여부를 확인하세요.')
    invalidate()
  }
  const rows = []
  for (const job of entries) {
    const { id, threshold } = job
    if (!/^[\p{L}\d_-]+$/u.test(id)) throw Error('유효하지 않은 ID')
    const file = id + '.png',
      current = join(out, file),
      ref = join(base, file)
    if (cmd === 'approve') {
      if (arg && arg !== id) continue
      if (job.error) throw Error('실패한 캡처는 승인할 수 없습니다.')
      copyFileSync(current, ref)
      console.log('승인', id)
      continue
    }
    const row = {
      id,
      threshold,
      status: job.error ? 'error' : 'missing',
      error: job.error,
    }
    if (!job.error && existsSync(ref)) {
      const { png, count, total, regions } = compare(
        readFileSync(ref),
        readFileSync(current),
      )
      writeFileSync(join(out, id + '.diff.png'), png)
      row.regions = regions
      row.rate = (count * 100) / total
      row.status = row.rate > threshold ? 'changed' : 'passed'
    }
    rows.push(row)
    console.log(
      id,
      row.status,
      row.rate == null
        ? ''
        : row.rate.toFixed(3) + '% · 변경 영역 ' + row.regions.count + '곳',
    )
  }
  if (cmd === 'approve') {
    if (arg && !entries.some((x) => x.id === arg))
      throw Error('해당 ID가 없습니다.')
    return 0
  }
  write(join(out, 'summary.json'), rows)
  report(rows, base, out)
  if (cmd === 'report') return 0
  return rows.some((x) => x.status === 'error')
    ? 2
    : rows.some((x) => x.status !== 'passed')
      ? 1
      : 0
}
run()
  .then((code) => (process.exitCode = code || 0))
  .catch((e) => {
    console.error(e.message)
    process.exitCode = 2
  })
