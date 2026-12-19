import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { capture, normalize, sizes } from './capture.js'
import { compare } from './compare.js'
import { library } from './store.js'

let port = Number(process.env.PORT || 4317)
let host = '127.0.0.1:' + port
const db = library(process.env.DIFFSHOT_DATA || '.data')
const assets = {
  '/icon.svg': 'image/svg+xml',
  '/demo/stats.json': 'application/json',
  '/demo/before.png': 'image/png',
  '/demo/after.png': 'image/png',
  '/demo/diff.png': 'image/png',
  '/': 'text/html',
  '/app.js': 'text/javascript',
  '/style.css': 'text/css',
}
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
    const { pathname: p, searchParams: q } = new URL(req.url, 'http://' + host)
    if (req.method === 'GET') {
      if (Object.hasOwn(assets, p))
        return send(
          readFileSync(
            (p.startsWith('/demo/') ? '.' : 'public') +
              (p === '/' ? '/index.html' : p),
          ),
          assets[p],
        )
      if (p === '/shots') return send(db.list())
      if (p === '/image') return send(db.read(q.get('id')), 'image/png')
      if (p === '/diff') {
        const { png, count, total } = compare(
          ...db.pair(q.get('a'), q.get('b')),
        )
        res.setHeader('X-Changed', count)
        res.setHeader('X-Total', total)
        return send(png, 'image/png')
      }
    }
    if (req.method === 'POST' && req.headers['x-diffshot'] === '1') {
      if (busy) return send({ error: '캡처가 진행 중입니다.' }, undefined, 409)
      if (p === '/delete') {
        db.remove(q.get('id'))
        return send({})
      }
      if (p === '/capture') {
        const mode = q.get('mode')
        if (!Object.hasOwn(sizes, mode))
          throw Error('지원하지 않는 화면입니다.')
        const url = normalize(q.get('url'))
        busy = true
        try {
          return send(db.add(url, mode, await capture(url, mode)))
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
  server.listen(port, '127.0.0.1')
})
server.on('listening', () => {
  console.log('DiffShot  http://' + host)
  if (process.platform === 'win32' && process.argv.includes('--open'))
    execFile('explorer.exe', ['http://' + host])
})
server.listen(port, '127.0.0.1')
