import { analyze } from '../analysis.js'
import { snapshot } from '../capture.js'
import { writeFileSync } from 'node:fs'
import { compare } from '../compare.js'

async function render(newer) {
  return snapshot(
    null,
    'desktop',
    `<!doctype html>
  <style>
  *{box-sizing:border-box}body{margin:0;background:#faf8f1;font:18px Arial;color:#172d27}
  nav,footer{display:flex;align-items:center;justify-content:space-between;padding:0 64px;height:98px}
  strong{font-size:32px;letter-spacing:-2px}span{border:1px solid;padding:12px 24px;border-radius:32px}
  main{position:relative;overflow:hidden;margin:0 36px;height:594px;border-radius:20px;background:${newer ? '#ffb68a' : '#d6e2cd'}}
  svg{position:absolute;inset:0}section{position:absolute;top:82px;left:62px}
  h1{margin:25px 0 34px;font:100px/.94 Georgia;letter-spacing:-6px}
  b{font-size:14px;letter-spacing:3px}button{border:0;border-radius:28px;background:#172d27;color:white;padding:18px 30px;font-size:18px}
  </style>
  <nav><strong>✳ &nbsp;Roam</strong> Destinations　　 Journal　　 About <span>Get in touch ↗</span></nav>
  <main><svg viewBox="0 0 1208 594">
  <defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${newer ? '#f79976' : '#abcec9'}"/><stop offset=".8" stop-color="#ffe4ab"/></linearGradient></defs>
  <path fill="url(#sky)" d="M0 0H1208V594H0Z"/>
  <circle cx="902" cy="${newer ? 255 : 202}" r="138" fill="#fff1bb"/>
  <path fill="${newer ? '#e27551' : '#75aaa1'}" d="M350 520L720 263 846 330 1100 153 1208 216V594H350Z"/>
  <path fill="${newer ? '#ae4a39' : '#45776b'}" d="M300 594Q490 475 710 410T1208 265V594Z"/>
  <path fill="#234940" d="M0 492Q270 420 604 520T1208 350V594H0Z"/>
  <path fill="#122f2b" d="M460 594Q790 470 918 460T1208 329V594Z"/>
  </svg><section><b>FIELD NOTES　 /　 0${newer ? 2 : 1}</b>
  <h1>Find your<br>${newer ? 'horizon.' : 'escape.'}</h1><button>Explore trips　 ↗</button></section></main>
  <footer>01　 ━━━━━━━　　 02　　 03 <strong>Out in the wild.</strong> ←　　 →</footer>`,
  )
}
const before = await render(false),
  after = await render(true)
const a = before.png,
  b = after.png
writeFileSync(
  'demo/analysis.json',
  JSON.stringify({ analysis: analyze(before.dom, after.dom) }),
)
const { png, count, total, regions } = compare(a, b)
for (const [name, data] of Object.entries({ before: a, after: b, diff: png }))
  writeFileSync('demo/' + name + '.png', data)
writeFileSync(
  'demo/stats.json',
  JSON.stringify({ count, total, regions }) + '\n',
)
