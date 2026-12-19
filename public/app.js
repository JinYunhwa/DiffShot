const $ = (id) => document.getElementById(id)
let shots = [],
  group = [],
  a,
  b,
  view = 'split',
  diff,
  revision = 0
const label = (mode) =>
  mode === 'mobile' ? '모바일 · 390 × 844' : '데스크톱 · 1280 × 800'
const key = (x) => x.mode + ' ' + x.url
const src = (x, side) => (x ? '/image?id=' + x.id : '/demo/' + side + '.png')
async function request(path, post = false) {
  const res = await fetch(
    path,
    post ? { method: 'POST', headers: { 'X-DiffShot': '1' } } : {},
  )
  if (!res.ok) throw Error((await res.json()).error || '요청 실패')
  return res
}
function error(e) {
  $('notice').textContent = e.message
}
function show(next) {
  view = next
  for (const btn of $('tabs').children) {
    btn.classList.toggle('active', btn.dataset.view === view)
    btn.setAttribute('aria-pressed', btn.dataset.view === view)
    btn.hidden = group.length === 1 && btn.dataset.view !== 'after'
  }
  const current = src(b, 'after'),
    old = src(a, 'before')
  $('after').src = view === 'diff' ? diff : view === 'before' ? old : current
  for (const id of ['before', 'line', 'slider']) $(id).hidden = view !== 'split'
  if (view === 'split') $('before').src = old
  $('save').href = $('after').src
  $('save').download =
    'diffshot-' + (view === 'split' ? 'after' : view) + '.png'
  $('save').textContent = view === 'split' ? '↓ 현재 PNG 저장' : '↓ PNG 저장'
}
$('slider').oninput = () =>
  $('stage').style.setProperty('--pos', $('slider').value + '%')
$('tabs').onclick = (e) => {
  if (e.target.dataset.view) show(e.target.dataset.view)
}
async function render() {
  const token = ++revision
  if (diff?.startsWith('blob:')) URL.revokeObjectURL(diff)
  diff = '/demo/diff.png'
  $('stats').textContent = '비교 중…'
  $('tabs').hidden = true
  show('after')
  if (group.length === 1) {
    $('stats').textContent =
      '첫 캡처가 저장됐습니다. 다시 캡처하면 두 화면을 비교할 수 있습니다.'
    return
  }
  let count, total
  if (b) {
    const res = await request('/diff?a=' + a.id + '&b=' + b.id)
    const blob = await res.blob()
    if (token !== revision) return
    diff = URL.createObjectURL(blob)
    count = Number(res.headers.get('X-Changed'))
    total = Number(res.headers.get('X-Total'))
  } else ({ count, total } = await (await request('/demo/stats.json')).json())
  if (token !== revision) return
  $('tabs').hidden = false
  $('slider').value = 50
  $('slider').oninput()
  show('split')
  const rate =
    count && count / total < 0.0001
      ? '&lt;0.01'
      : ((100 * count) / total).toFixed(2)
  $('stats').innerHTML =
    '<b>' +
    rate +
    '% 변경</b>　' +
    count.toLocaleString() +
    ' / ' +
    total.toLocaleString() +
    ' 픽셀'
}
function historyControls() {
  const holder = $('history')
  holder.replaceChildren()
  holder.hidden = !b
  if (!b) return
  for (const side of a ? ['이전', '현재'] : ['현재']) {
    const old = side === '이전'
    const select = document.createElement('select')
    select.setAttribute('aria-label', side + ' 기록')
    group.forEach((shot, i) => {
      const date = new Date(shot.time).toLocaleString('ko-KR', {
        hour12: false,
      })
      const opt = new Option(side + ' #' + (group.length - i) + ' · ' + date, i)
      opt.selected = shot === (old ? a : b)
      opt.disabled = old
        ? i <= group.indexOf(b)
        : group.length > 1 && i === group.length - 1
      select.add(opt)
    })
    select.onchange = () => {
      if (old) a = group[select.value]
      else {
        b = group[select.value]
        if (group.indexOf(b) >= group.indexOf(a))
          a = group[Number(select.value) + 1]
      }
      historyControls()
      render().catch(error)
    }
    holder.append(select)
  }
}
function choose(item) {
  group = item ? shots.filter((x) => key(x) === key(item)) : []
  ;[b, a] = group
  $('notice').textContent = ''
  $('sites').replaceChildren()
  const seen = new Set()
  for (const shot of shots) {
    if (seen.has(key(shot))) continue
    seen.add(key(shot))
    const button = document.createElement('button')
    button.textContent = new URL(shot.url).host + new URL(shot.url).pathname
    button.title = shot.url
    const meta = document.createElement('small')
    meta.textContent = label(shot.mode)
    button.append(meta)
    button.onclick = () => choose(shot)
    button.classList.toggle('active', shot === b)
    $('sites').append(button)
  }
  $('number').textContent = seen.size
  $('demo').classList.toggle('active', !b)
  $('name').textContent = b ? new URL(b.url).host : 'Roam · 샘플 비교'
  $('detail').textContent = b
    ? label(b.mode) + '　' + b.url
    : '데스크톱 · 1280 × 800　|　가운데 선을 움직여 이전과 현재를 비교하세요.'
  $('repeat').hidden = $('remove').hidden = !b
  $('stage').style.maxWidth = b?.mode === 'mobile' ? '390px' : '100%'
  historyControls()
  render().catch(error)
}
async function refresh(id) {
  shots = await (await request('/shots')).json()
  choose(id ? shots.find((x) => x.id === id) : shots[0])
}
async function mutate(path) {
  $('capture').disabled = $('repeat').disabled = $('remove').disabled = true
  $('notice').textContent = path.startsWith('/capture')
    ? '화면을 캡처하고 있습니다…'
    : '삭제 중…'
  try {
    const result = await (await request(path, true)).json()
    await refresh(result.id)
  } catch (e) {
    error(e)
  } finally {
    $('capture').disabled = $('repeat').disabled = $('remove').disabled = false
  }
}
function take(url, mode) {
  return mutate('/capture?' + new URLSearchParams({ url, mode }))
}
document.querySelector('form').onsubmit = (e) => {
  e.preventDefault()
  take($('url').value, $('mode').value)
}
$('repeat').onclick = () => take(b.url, b.mode)
$('remove').onclick = () => {
  if (confirm('현재 선택된 캡처 한 장을 삭제할까요?'))
    mutate('/delete?id=' + b.id)
}
$('demo').onclick = () => choose()
refresh().catch(error)
