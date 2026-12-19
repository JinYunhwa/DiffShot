import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const escape = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
function regionTable(regions) {
  if (!regions?.count) return ''
  const rows = regions.boxes
    .map(
      (b, i) =>
        '<tr><td>' +
        (i + 1) +
        '</td><td>' +
        Number(b.x) +
        ', ' +
        Number(b.y) +
        '</td><td>' +
        Number(b.width) +
        ' × ' +
        Number(b.height) +
        '</td><td>' +
        Number(b.pixels).toLocaleString('ko-KR') +
        '</td></tr>',
    )
    .join('')
  return (
    '<details><summary>변경 영역 ' +
    Number(regions.count) +
    '곳 · 상위 ' +
    regions.boxes.length +
    '곳 보기</summary><table><thead><tr><th>번호</th><th>위치 (x, y)</th><th>크기</th><th>변경 픽셀</th></tr></thead><tbody>' +
    rows +
    '</tbody></table></details>'
  )
}
export function report(rows, base, out) {
  const image = (path, title) =>
    '<figure><figcaption>' +
    title +
    '</figcaption><img alt="' +
    title +
    '" src="data:image/png;base64,' +
    readFileSync(path).toString('base64') +
    '"></figure>'
  const cards = rows
    .map((r) => {
      if (!/^[\p{L}\d_-]+$/u.test(r.id)) throw Error('ID 오류')
      const name = r.id + '.png'
      const pair = r.rate != null
      const state = {
        changed: '변경',
        error: '오류',
        missing: '기준 없음',
        passed: '통과',
      }[r.status]
      return (
        '<section><h2>' +
        escape(r.id) +
        ' · ' +
        state +
        (pair
          ? ' ' + r.rate.toFixed(3) + '% / 허용 ' + escape(r.threshold) + '%'
          : '') +
        '</h2><div>' +
        (pair ? image(join(base, name), '기준') : '') +
        (r.error ? escape(r.error) : image(join(out, name), '현재')) +
        (pair ? image(join(out, r.id + '.diff.png'), '차이') : '') +
        '</div>' +
        regionTable(r.regions) +
        '</section>'
      )
    })
    .join('')
  const html =
    '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DiffShot 보고서</title><style>summary{cursor:pointer;color:#5941dc;margin-top:18px}table{width:100%;text-align:left;font-size:14px}td,th{padding:8px;border-bottom:1px solid #e4e4ed}body{font:16px system-ui;color:#242447;margin:4%;background:#f6f7fb}section{padding:16px;background:white;border-radius:12px;margin:18px 0}h2{font-size:18px}div{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:12px}figure{margin:0}img{width:100%;margin-top:8px;outline:1px solid #ddd}figcaption{color:#5941dc}</style><h1>DiffShot · ' +
    rows.filter((r) => r.status === 'passed').length +
    ' / ' +
    rows.length +
    ' 통과</h1>' +
    cards +
    '</html>'
  writeFileSync(join(out, 'report.html'), html)
}
