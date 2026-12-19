const $ = (id) => document.getElementById(id)
const dialog = $('timeline')
const sample = [{ id: 'before' }, { id: 'after' }]
let frames, index, api, demo
const date = (t) => new Date(t).toLocaleDateString('sv-SE')
const stamp = (t) =>
  new Date(t).toLocaleString('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
const label = (s, i) =>
  demo
    ? i
      ? '현재'
      : '이전'
    : (s.baseline ? '★ ' : '') + '#' + (i + 1) + ' · ' + stamp(s.time)
const source = (s) => (demo ? '/demo/' + s.id + '.png' : '/image?id=' + s.id)
const start = () => Number($('timeFrom').value)
const end = () => Number($('timeTo').value)
let timer = null,
  encoding = false
function stop() {
  clearTimeout(timer)
  timer = null
  $('play').textContent = '재생'
}
function advance() {
  display(index < start() || index >= end() ? start() : index + 1, true)
  timer = setTimeout(advance, Number($('delay').value))
}
$('play').onclick = () => {
  if (timer !== null) return stop()
  $('play').textContent = '일시정지'
  if (index < start() || index >= end()) display(start(), true)
  timer = setTimeout(advance, Number($('delay').value))
}
$('delay').onchange = () => {
  if (timer !== null) {
    clearTimeout(timer)
    timer = setTimeout(advance, Number($('delay').value))
  }
}
const visible = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      const img = entry.target
      if (entry.isIntersecting && dialog.open && img.isConnected)
        img.src = img.dataset.src
      else img.removeAttribute('src')
    }
  },
  { root: $('film'), rootMargin: '0px 180px' },
)
dialog.addEventListener('close', () => {
  stop()
  visible.disconnect()
  $('film').replaceChildren()
  $('timeImage').removeAttribute('src')
})
function display(i, playing = false) {
  if (!playing) stop()
  index = i
  const s = frames[i]
  $('timeImage').src = source(s)
  $('timeMeta').textContent = demo
    ? '샘플 · ' + label(s, i)
    : new URL(s.url).host + ' · ' + new Date(s.time).toLocaleString('ko-KR')
  $('seek').value = i
  $('position').textContent = i + 1 + ' / ' + frames.length
  $('timePrev').disabled = i === 0
  $('timeNext').disabled = i === frames.length - 1
  const button = $('film').children[i]
  $('film').querySelector('[aria-current]')?.removeAttribute('aria-current')
  button.setAttribute('aria-current', 'true')
  const strip = $('film')
  strip.scrollLeft +=
    button.getBoundingClientRect().left -
    strip.getBoundingClientRect().left -
    (strip.clientWidth - button.offsetWidth) / 2
}
function range() {
  for (const opt of $('timeFrom').options)
    opt.disabled = Number(opt.value) >= end()
  for (const opt of $('timeTo').options)
    opt.disabled = Number(opt.value) <= start()
  $('rangeCompare').disabled = $('play').disabled = frames.length < 2
  const n = end() - start() + 1
  $('saveGif').disabled = encoding || n < 2 || n > 60
  $('saveGif').textContent = encoding ? '변환 중…' : 'GIF 저장 · ' + n + '장'
  $('timeMessage').textContent =
    n > 60
      ? 'GIF는 한 번에 60장까지 저장할 수 있습니다.'
      : n < 2
        ? '기록이 두 장 이상이면 비교와 재생이 가능합니다.'
        : ''
}
export function openTimeline(group, callbacks) {
  api = callbacks
  demo = !group.length
  frames = demo ? sample : group.slice().reverse()
  $('cleanup').hidden = demo || frames.length < 2
  $('cleanup').open = false
  resetPlan()
  $('film').replaceChildren()
  $('timeMessage').textContent = ''
  $('seek').max = frames.length - 1
  $('dateLabel').hidden = demo
  $('timeDate').value = ''
  if (!demo) {
    $('timeDate').min = date(frames[0].time)
    $('timeDate').max = date(frames.at(-1).time)
  }
  $('timeFrom').replaceChildren()
  $('timeTo').replaceChildren()
  frames.forEach((s, i) => {
    const btn = document.createElement('button')
    const img = document.createElement('img')
    img.alt = ''
    img.dataset.src = source(s)
    visible.observe(img)
    const time = document.createElement('time')
    time.textContent = demo ? '샘플' : stamp(s.time)
    btn.append(
      img,
      demo ? label(s, i) : (s.baseline ? '★ ' : '') + '#' + (i + 1),
      time,
    )
    btn.onclick = () => display(i)
    $('film').append(btn)
    for (const id of ['timeFrom', 'timeTo'])
      $(id).add(new Option(label(s, i), i))
  })
  $('timeFrom').value = Math.max(0, frames.length - 60)
  $('timeTo').value = frames.length - 1
  range()
  dialog.showModal()
  display(start())
}
$('timeFrom').onchange = () => {
  range()
  display(start())
}
$('timeTo').onchange = () => {
  range()
  display(end())
}
$('saveGif').onclick = async () => {
  const list = frames
  const params = new URLSearchParams({
    from: list[start()].id,
    to: list[end()].id,
    delay: $('delay').value,
  })
  encoding = true
  range()
  try {
    const response = await api.request('/gif?' + params, true)
    const url = URL.createObjectURL(await response.blob())
    const link = document.createElement('a')
    link.href = url
    link.download = 'diffshot-history.gif'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
    if (frames === list)
      $('timeMessage').textContent = 'GIF 다운로드를 시작했습니다.'
  } catch (e) {
    if (frames === list) $('timeMessage').textContent = e.message
  } finally {
    encoding = false
    const msg = $('timeMessage').textContent
    range()
    $('timeMessage').textContent = msg
  }
}
let plan
function resetPlan() {
  plan = null
  $('estimateText').textContent = ''
  $('prune').hidden = true
}
$('keep').oninput = resetPlan
$('estimate').onclick = async () => {
  stop()
  resetPlan()
  const keep = Number($('keep').value)
  const list = frames
  if (!Number.isInteger(keep) || keep < 1) {
    $('estimateText').textContent =
      '유지할 기록 수를 1 이상의 정수로 입력하세요.'
    return
  }
  try {
    const response = await api.request(
      '/retention?' + new URLSearchParams({ id: frames.at(-1).id, keep }),
      true,
    )
    const result = await response.json()
    if (list !== frames || keep !== Number($('keep').value)) return
    plan = result
    const range = [result.first, result.last]
      .map((t) => new Date(t).toLocaleString('ko-KR'))
      .join(' ~ ')
    $('estimateText').textContent = result.count
      ? range +
        ' · ' +
        result.count +
        '장 · 약 ' +
        (result.bytes / 1024).toLocaleString('ko-KR', {
          maximumFractionDigits: 1,
        }) +
        ' KB'
      : '삭제할 기록이 없습니다.'
    $('prune').hidden = !result.count
  } catch (e) {
    $('estimateText').textContent = e.message
  }
}
$('prune').onclick = async () => {
  if (
    !plan ||
    !confirm(
      plan.count +
        '장의 이미지, 텍스트와 연결된 알림을 삭제할까요? 복구할 수 없습니다.',
    )
  )
    return
  const latest = frames.at(-1).id
  const token = plan.token
  resetPlan()
  try {
    await api.request('/prune?token=' + token, true)
    dialog.close()
    await api.poll()
    await api.refresh(latest)
  } catch (e) {
    $(dialog.open ? 'estimateText' : 'notice').textContent = e.message
  }
}
$('timeClose').onclick = () => dialog.close()
$('timePrev').onclick = () => display(index - 1)
$('timeNext').onclick = () => display(index + 1)
$('seek').oninput = (e) => display(Number(e.target.value))
$('timeDate').onchange = (e) => {
  const found = frames.findIndex((s) => date(s.time) === e.target.value)
  $('timeMessage').textContent =
    found < 0 ? '이 날짜에 저장된 캡처가 없습니다.' : ''
  if (found >= 0) display(found)
}
$('rangeCompare').onclick = () => {
  dialog.close()
  api.choose(
    demo ? undefined : frames[end()],
    demo ? undefined : frames[start()],
  )
}
