import { randomUUID } from 'node:crypto'
import { makeGif } from './gif.js'
import { analyze } from './analysis.js'
import { route } from './api.js'
import { changes } from './text.js'
import { watches } from './watches.js'
import { monitor } from './monitor.js'
import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { profile } from './public/profile.js'
import { snapshot, normalize, sizes } from './capture.js'
import { compare } from './compare.js'
import { library } from './store.js'

const bind = process.env.DIFFSHOT_CONTAINER === '1' ? '0.0.0.0' : '127.0.0.1'
let port = Number(process.env.PORT || 4317)
let host = '127.0.0.1:' + port
const dir = process.env.DIFFSHOT_DATA || '.data'
const db = library(dir)
const plans = watches(dir)
import { deliver } from './notify.js'
const worker = monitor(db, plans, snapshot, deliver)
const assets = {
  '/review.js': 'text/javascript',
  '/demo/analysis.json': 'application/json',
  '/timeline.js': 'text/javascript',
  '/regions.js': 'text/javascript',
  '/profile.js': 'text/javascript',
  '/icon.svg': 'image/svg+xml',
  '/demo/stats.json': 'application/json',
  '/demo/before.png': 'image/png',
  '/demo/after.png': 'image/png',
  '/demo/diff.png': 'image/png',
  '/': 'text/html',
  '/app.js': 'text/javascript',
  '/style.css': 'text/css',
}
let encoding = false
let preview
let busy = false
const server = createServer(async (req, res) => {
  function send(data, type = 'application/json', status = 200) {
    res.writeHead(status, {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy':
        "default-src 'self'; img-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
    })
    res.end(
      type === 'application/json' && !Buffer.isBuffer(data)
        ? JSON.stringify(data)
        : data,
    )
  }
  if (
    req.headers.host !== host ||
    (req.headers.origin && req.headers.origin !== 'http://' + host)
  )
    return send({}, undefined, 403)
  try {
    const { pathname: p, searchParams: q } = await route(req, host)
    if (req.method === 'GET') {
      if (Object.hasOwn(assets, p))
        return send(
          readFileSync(
            (p.startsWith('/demo/') ? '.' : 'public') +
              (p === '/' ? '/index.html' : p),
          ),
          assets[p],
        )
      if (p === '/monitor')
        return send({
          ...plans.state(),
          active: worker.active(),
          latest: db.list()[0]?.id,
        })
      if (p === '/shots') return send(db.list())
      if (p === '/analysis')
        return send({
          analysis: analyze(...db.domPair(q.get('a'), q.get('b'))),
        })
      if (p === '/text')
        return send({
          changes: changes(db.text(q.get('a')), db.text(q.get('b'))),
        })
      if (p === '/image') return send(db.read(q.get('id')), 'image/png')
      if (p === '/diff') {
        const { png, count, total, regions } = compare(
          ...db.pair(q.get('a'), q.get('b')),
        )
        res.setHeader('X-Regions', JSON.stringify(regions))
        res.setHeader('X-Changed', count)
        res.setHeader('X-Total', total)
        return send(png, 'image/png')
      }
    }
    if (
      p === '/delete' &&
      req.method === 'DELETE' &&
      req.headers['x-diffshot'] === '1'
    ) {
      if (busy || worker.active() || encoding)
        return send({ error: '캡처가 진행 중입니다.' }, undefined, 409)
      const shot = db.list().find((s) => s.id === q.get('id'))
      db.remove(q.get('id'))
      plans.forget(shot, db.list())
      return send({})
    }
    if (req.method === 'POST' && req.headers['x-diffshot'] === '1') {
      if (p === '/gif') {
        if (encoding)
          return send({ error: '이미 GIF를 만들고 있습니다.' }, undefined, 409)
        const files =
          q.get('from') === 'before' && q.get('to') === 'after'
            ? ['demo/before.png', 'demo/after.png']
            : db.files(q.get('from'), q.get('to'))
        encoding = true
        try {
          const data = await makeGif(files, Number(q.get('delay') || 1000))
          res.setHeader(
            'Content-Disposition',
            'attachment; filename="diffshot-history.gif"',
          )
          return send(data, 'image/gif')
        } finally {
          encoding = false
        }
      }
      if (p === '/retention') {
        const id = q.get('id'),
          keep = Number(q.get('keep'))
        const { ids, ...stats } = db.preview(id, keep)
        const token = randomUUID()
        preview = { token, id, keep, ids, expires: Date.now() + 300000 }
        return send({ ...stats, count: ids.length, token })
      }
      if (encoding && (p === '/prune' || p === '/delete'))
        throw Error('GIF 저장이 끝난 뒤 다시 시도하세요.')
      if (p === '/read') {
        plans.mark(q.get('id'))
        return send({})
      }
      const shot = db.list().find((s) => s.id === q.get('id'))
      if (p === '/schedule') {
        if (
          !shot ||
          !q.get('minutes') ||
          !q.get('threshold') ||
          !['true', 'false'].includes(q.get('enabled'))
        )
          throw Error('기록과 설정값을 확인하세요.')
        return send(
          plans.configure(
            shot,
            Number(q.get('minutes')),
            Number(q.get('threshold')),
            q.get('enabled') === 'true',
            q.get('watch') ?? 'pixels',
          ),
        )
      }
      if (busy || worker.active())
        return send({ error: '캡처가 진행 중입니다.' }, undefined, 409)
      if (p === '/prune') {
        if (
          !preview ||
          preview.token !== q.get('token') ||
          Date.now() > preview.expires
        )
          throw Error('정리 대상을 다시 확인하세요.')
        const { id, keep, ids } = preview
        preview = undefined
        const removed = db.prune(id, keep, ids)
        plans.removeAlerts(removed)
        return send({ count: removed.size })
      }
      if (p === '/baseline') {
        db.pin(q.get('id'))
        return send({})
      }
      if (p === '/check') {
        const job = shot && plans.get(shot)
        if (!job?.enabled) throw Error('먼저 모니터링을 시작하세요.')
        await worker.check(job)
        return send({})
      }
      if (p === '/delete') {
        db.remove(q.get('id'))
        plans.forget(shot, db.list())
        return send({})
      }
      if (p === '/capture') {
        const mode = q.get('mode')
        if (!Object.hasOwn(sizes, mode))
          throw Error('지원하지 않는 화면입니다.')
        const url = normalize(q.get('url'))
        busy = true
        try {
          const options = profile({
            selector: q.get('selector'),
            fullPage: q.get('fullPage') === 'true',
            ignore: q.getAll('ignore'),
          })
          const { png, text, dom } = await snapshot(
            url,
            mode,
            undefined,
            options,
          )
          return send(db.add(url, mode, png, options, text, dom))
        } finally {
          busy = false
        }
      }
    }
    send({}, undefined, 404)
  } catch (e) {
    send({ error: e.message.split('\n')[0] }, undefined, 400)
  }
})
server.on('error', (err) => {
  if (err.code !== 'EADDRINUSE' || process.env.PORT || port >= 4327) throw err
  host = '127.0.0.1:' + ++port
  server.listen(port, bind)
})
server.on('listening', () => {
  setInterval(() => {
    if (!busy) worker.check().catch(console.error)
  }, 1000).unref()
  console.log('DiffShot  http://' + host)
  if (process.platform === 'win32' && process.argv.includes('--open'))
    execFile('explorer.exe', ['http://' + host])
})
server.listen(port, bind)
