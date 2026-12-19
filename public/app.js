import { resetReview } from './review.js'
import { openTimeline } from './timeline.js'
import { setRegions, displayRegions } from './regions.js'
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
import { key, scope } from './profile.js'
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
  displayRegions(view)
  $('stage').classList.toggle('split', view === 'split')
  for (const btn of $('tabs').children) {
    btn.classList.toggle('active', btn.dataset.view === view)
    btn.setAttribute('aria-pressed', btn.dataset.view === view)
    btn.hidden = group.length === 1 && btn.dataset.view !== 'after'
  }
  const current = src(b, 'after'),
    old = src(a, 'before')
  $('after').src = view === 'diff' ? diff : view === 'before' ? old : current
  for (const id of ['before', 'line', 'slider']) $(id).hidden = view !== 'split'
  const stage = $('stage')
  stage.style.removeProperty('aspect-ratio')
  stage.style.removeProperty('--old-width')
  stage.style.removeProperty('--new-width')
  if (view === 'split') {
    $('before').src = old
    const token = revision
    Promise.all([$('before').decode(), $('after').decode()])
      .then(() => {
        if (token !== revision || view !== 'split') return
        const left = $('before'),
          right = $('after')
        const w = Math.max(left.naturalWidth, right.naturalWidth)
        const h = Math.max(left.naturalHeight, right.naturalHeight)
        stage.style.aspectRatio = w + '/' + h
        stage.style.setProperty('--old-width', left.naturalWidth / w)
        stage.style.setProperty('--new-width', right.naturalWidth / w)
      })
      .catch(() => {})
  }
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
$('words').ontoggle = async () => {
  if (!$('words').open || !a) return
  const token = revision
  $('lines').textContent = '확인 중…'
  try {
    const { changes } = await (
      await request('/text?a=' + a.id + '&b=' + b.id)
    ).json()
    if (token !== revision) return
    $('lines').textContent =
      changes === null
        ? '텍스트가 없는 이전 버전 기록입니다.'
        : changes.length
          ? ''
          : '텍스트 변경 없음'
    for (const part of changes || []) {
      const line = document.createElement(part.type === 'ins' ? 'ins' : 'del')
      line.textContent = (part.type === 'ins' ? '+ ' : '− ') + part.text
      $('lines').append(line)
    }
  } catch (e) {
    error(e)
  }
}
async function render() {
  resetReview(a, b)
  $('words').open = false
  $('words').hidden = !a
  setRegions(null)
  const token = ++revision
  $('pin').hidden = !b
  const fixed = group.find((s) => s.baseline)
  $('pin').textContent = fixed
    ? '★ 기준 #' + (group.length - group.indexOf(fixed)) + ' 해제'
    : '☆ 현재 화면을 기준으로 고정'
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
  let count, total, regions
  if (b) {
    const res = await request('/diff?a=' + a.id + '&b=' + b.id)
    const blob = await res.blob()
    if (token !== revision) return
    diff = URL.createObjectURL(blob)
    regions = JSON.parse(res.headers.get('X-Regions'))
    count = Number(res.headers.get('X-Changed'))
    total = Number(res.headers.get('X-Total'))
  } else
    ({ count, total, regions } = await (
      await request('/demo/stats.json')
    ).json())
  if (token !== revision) return
  setRegions(regions, {
    before: src(a, 'before'),
    after: src(b, 'after'),
    diff,
  })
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
      const opt = new Option(
        (shot.baseline ? '★ ' : '') +
          side +
          ' #' +
          (group.length - i) +
          ' · ' +
          date,
        i,
      )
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
function choose(item, previous) {
  group = item ? shots.filter((x) => key(x) === key(item)) : []
  ;[b, a] = group
  a = group.slice(1).find((s) => s.baseline) || a
  if (previous) {
    b = item
    a = previous
  }
  setupWatch()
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
    meta.textContent = label(shot.mode) + ' · ' + scope(shot)
    button.append(meta)
    button.dataset.site = key(shot)
    button.onclick = () => choose(shot)
    button.classList.toggle('active', b && key(shot) === key(b))
    $('sites').append(button)
  }
  $('number').textContent = seen.size
  $('demo').classList.toggle('active', !b)
  $('name').textContent = b ? new URL(b.url).host : 'Roam · 샘플 비교'
  $('detail').textContent = b
    ? label(b.mode) + ' · ' + scope(b) + '　' + b.url
    : '데스크톱 · 1280 × 800　|　가운데 선을 움직여 이전과 현재를 비교하세요.'
  $('repeat').hidden = $('remove').hidden = !b
  $('stage').style.maxWidth = b?.mode === 'mobile' ? '390px' : '100%'
  paintWatch()
  historyControls()
  render().catch(error)
}
async function refresh(id) {
  shots = await (await request('/shots')).json()
  $('newShot').hidden = true
  choose(id ? shots.find((x) => x.id === id) : shots[0])
}
async function mutate(path) {
  $('capture').disabled = $('repeat').disabled = $('remove').disabled = true
  $('notice').textContent = path.startsWith('/capture')
    ? '화면을 캡처하고 있습니다…'
    : '삭제 중…'
  try {
    const result = await (await request(path, true)).json()
    await poll()
    await refresh(result.id)
  } catch (e) {
    error(e)
  } finally {
    $('capture').disabled = $('repeat').disabled = $('remove').disabled = false
  }
}
$('openTimeline').onclick = () =>
  openTimeline(group, { choose, request, refresh, poll })
$('pin').onclick = async () => {
  try {
    await request(
      '/baseline?id=' + (group.find((s) => s.baseline) || b).id,
      true,
    )
    await refresh(b.id)
  } catch (e) {
    error(e)
  }
}
$('scope').onchange = () => {
  $('selector').hidden = $('scope').value !== 'element'
}
function take(url, mode, opts = {}) {
  const q = new URLSearchParams({
    url,
    mode,
    selector: opts.selector || '',
    fullPage: !!opts.fullPage,
  })
  for (const item of opts.ignore || []) q.append('ignore', item)
  return mutate('/capture?' + q)
}
document.querySelector('form').onsubmit = (e) => {
  e.preventDefault()
  const type = $('scope').value
  const selector = type === 'element' ? $('selector').value.trim() : ''
  if (type === 'element' && !selector)
    return error(Error('대상 CSS 선택자를 입력하세요.'))
  take($('url').value, $('mode').value, {
    selector,
    fullPage: type === 'full',
    ignore: $('ignore').value.split('\n'),
  })
}
$('repeat').onclick = () => take(b.url, b.mode, b.options)
$('remove').onclick = () => {
  if (confirm('현재 선택된 캡처 한 장을 삭제할까요?'))
    mutate('/delete?id=' + b.id)
}
$('demo').onclick = () => choose()
let state = { jobs: [], alerts: [] }
const jobFor = (item) => item && state.jobs.find((j) => key(j) === key(item))
const stamp = (time) =>
  new Date(time).toLocaleString('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
const reasonLabel = { price: '가격 변경', text: '텍스트 변경', dom: 'DOM 변경' }
const alertLabel = (item) =>
  reasonLabel[item.reason] || pct(item.rate) + ' 변경'
const pct = (n) => (n > 0 && n < 0.01 ? '<0.01%' : n.toFixed(2) + '%')
function setupWatch() {
  $('watch').hidden = !b
  $('schedule').hidden = true
  $('toggleSettings').setAttribute('aria-expanded', 'false')
  const job = jobFor(b)
  $('watchType').value = job?.watch || 'pixels'
  $('minutes').value = job?.minutes ?? 15
  $('threshold').value = job?.threshold ?? 1
  paintWatch()
}
function paintWatch() {
  for (const button of $('sites').children) {
    const job = state.jobs.find((j) => key(j) === button.dataset.site)
    const status = job?.enabled
      ? job.error
        ? '확인 실패'
        : '감시 중'
      : job
        ? '일시정지'
        : ''
    button.dataset.status = status
  }
  if (!b) return
  const job = jobFor(b)
  const on = !!job?.enabled
  const checking = state.active && key(state.active) === key(b)
  $('enable').textContent = on ? '설정 저장' : job ? '재개' : '시작'
  $('pause').hidden = $('check').hidden = !on
  $('check').disabled = !!state.active
  let status = on
    ? job.minutes +
      '분마다 · ' +
      job.threshold +
      '% 이상 · ' +
      (checking ? '확인 중…' : '다음 ' + stamp(job.next))
    : job
      ? '일시정지'
      : '꺼짐'
  if (on && reasonLabel[job.watch]) status += ' · ' + reasonLabel[job.watch]
  if (job?.last)
    status +=
      ' · 최근 ' +
      stamp(job.last) +
      ' ' +
      (job.error ? '실패 ' + job.error : pct(job.rate))
  $('watchStatus').textContent = status
}
$('toggleSettings').onclick = () => {
  $('schedule').hidden = !$('schedule').hidden
  $('toggleSettings').setAttribute('aria-expanded', !$('schedule').hidden)
}
async function control(path) {
  const item = b
  const job = jobFor(item)
  const pause = path === 'pause'
  const params = new URLSearchParams({
    id: item.id,
    enabled: !pause,
    watch: pause ? job.watch || 'pixels' : $('watchType').value,
    minutes: pause ? job.minutes : $('minutes').value,
    threshold: pause ? job.threshold : $('threshold').value,
  })
  $('check').disabled = true
  try {
    await request((path === 'check' ? '/check?' : '/schedule?') + params, true)
    await poll()
    if (b && key(item) === key(b) && path !== 'check') setupWatch()
  } catch (e) {
    error(e)
  } finally {
    paintWatch()
  }
}
$('schedule').onsubmit = (e) => {
  e.preventDefault()
  control('save')
}
$('pause').onclick = () => control('pause')
$('check').onclick = () => control('check')
const desktop = $('desktopAlerts')
let known
function optedIn() {
  return (
    'Notification' in window &&
    Notification.permission === 'granted' &&
    localStorage.getItem('notify') === 'on'
  )
}
function permissions() {
  const available = 'Notification' in window
  desktop.disabled = !available || Notification.permission === 'denied'
  desktop.textContent = optedIn() ? '브라우저 알림 끄기' : '브라우저 알림 켜기'
  $('permission').textContent = !available
    ? '이 환경에서는 앱 내 알림만 지원합니다.'
    : desktop.disabled
      ? '브라우저 사이트 설정에서 알림을 허용하세요.'
      : '브라우저 알림은 이 탭이 열려 있을 때 표시됩니다.'
}
desktop.onclick = async () => {
  if (optedIn()) localStorage.removeItem('notify')
  else if ((await Notification.requestPermission()) === 'granted')
    localStorage.setItem('notify', 'on')
  permissions()
}
function notify() {
  const previous = known
  known = new Set(state.alerts.map((item) => item.after))
  if (!previous || !optedIn()) return
  for (const item of state.alerts) {
    if (item.read || previous.has(item.after)) continue
    try {
      const note = new Notification('DiffShot · ' + new URL(item.url).host, {
        body: label(item.mode) + ' · ' + alertLabel(item),
        tag: item.after,
        icon: '/icon.svg',
      })
      note.onclick = () => {
        window.focus()
        note.close()
        openAlert(item).catch(error)
      }
    } catch {
      $('permission').textContent =
        '브라우저 알림을 표시하지 못했습니다. 앱에서 확인해 주세요.'
    }
  }
}
permissions()
let alertSignature = ''
function inbox() {
  const unread = state.alerts.filter((x) => !x.read).length
  $('bell').textContent = '알림 ' + unread
  $('bell').classList.toggle('unread', !!unread)
  document.title = (unread ? '(' + unread + ') ' : '') + 'DiffShot · 화면 비교'
  $('allRead').disabled = !unread
  const sig = JSON.stringify(state.alerts)
  if (sig === alertSignature) return
  alertSignature = sig
  $('events').replaceChildren()
  if (!state.alerts.length)
    $('events').textContent = '아직 변경 알림이 없습니다.'
  for (const item of state.alerts) {
    const button = document.createElement('button')
    button.classList.toggle('active', !item.read)
    button.textContent =
      (item.read ? '' : '● ') +
      new URL(item.url).host +
      ' · ' +
      alertLabel(item)
    button.title = item.url
    const meta = document.createElement('small')
    meta.textContent = label(item.mode) + ' · ' + stamp(item.time)
    button.append(meta)
    button.onclick = () => openAlert(item).catch(error)
    $('events').append(button)
  }
}
async function openAlert(item) {
  $('inbox').close()
  shots = await (await request('/shots')).json()
  const after = shots.find((x) => x.id === item.after)
  const before = shots.find((x) => x.id === item.before)
  if (!after || !before) throw Error('이미 삭제된 캡처입니다.')
  choose(after, before)
  if (item.reason === 'text') $('words').open = true
  else if (item.reason) $('review').open = true
  await request('/read?id=' + item.after, true)
  await poll()
}
$('bell').onclick = () => $('inbox').showModal()
$('closeInbox').onclick = () => $('inbox').close()
$('allRead').onclick = () =>
  request('/read?id=all', true).then(poll).catch(error)
$('newShot').onclick = () => refresh().catch(error)
let pollNumber = 0
async function poll() {
  const token = ++pollNumber
  const updated = await (await request('/monitor')).json()
  if (token !== pollNumber) return
  state = updated
  inbox()
  notify()
  $('newShot').hidden = !state.latest || state.latest === shots[0]?.id
  paintWatch()
}
poll()
  .then(() => refresh())
  .catch(async () => {
    await refresh()
    error(
      Error(
        '모니터링 서버에 연결할 수 없습니다. 최신 버전 실행 주소를 확인하세요.',
      ),
    )
  })
setInterval(() => poll().catch(error), 4000)
