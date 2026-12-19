const $ = (id) => document.getElementById(id)
let regions, images
export function setRegions(info, urls) {
  if ($('magnifier').open) $('magnifier').close()
  regions = info
  images = urls
  $('regionList').replaceChildren()
  $('boxes').replaceChildren()
  $('regionBar').hidden = true
  if (!info?.count) return
  $('boxCount').textContent =
    info.count.toLocaleString() +
    '곳' +
    (info.count > info.boxes.length
      ? ' · 상위 ' + info.boxes.length + '곳'
      : '')
  info.boxes.forEach((r, index) => {
    const label = index + 1 + '번 · ' + r.pixels.toLocaleString() + '픽셀'
    $('regionList').add(new Option(label, index))
    const btn = document.createElement('button')
    btn.setAttribute('aria-label', label + ' 확대')
    btn.title = label
    const badge = document.createElement('span')
    badge.textContent = index + 1
    btn.append(badge)
    Object.assign(btn.style, {
      left: (r.x / info.width) * 100 + '%',
      top: (r.y / info.height) * 100 + '%',
      width: (r.width / info.width) * 100 + '%',
      height: (r.height / info.height) * 100 + '%',
    })
    btn.onclick = () => {
      select(index)
      inspect()
    }
    $('boxes').append(btn)
  })
  select(0)
}
function select(index) {
  $('regionList').selectedIndex = index
  Array.from($('boxes').children).forEach((el, i) =>
    el.classList.toggle('chosen', i === index),
  )
}
export function displayRegions(view) {
  $('regionBar').hidden = view !== 'diff' || !regions?.count
  $('boxes').hidden = $('regionBar').hidden || !$('drawBoxes').checked
}
$('drawBoxes').onchange = () => displayRegions('diff')
$('regionList').onchange = () => select($('regionList').selectedIndex)
$('inspect').onclick = inspect
const dialog = $('magnifier')
const panels = [$('cropBefore'), $('cropAfter')]
let sources, box, cx, cy, zoom, drag
function draw() {
  if (!dialog.open || !sources) return
  const w = panels[0].clientWidth,
    h = panels[0].clientHeight
  zoom =
    Number($('scale').value) ||
    Math.min(8, w / (box.width + 32), h / (box.height + 32))
  panels.forEach((canvas, i) => {
    const d = Math.min(2, devicePixelRatio)
    canvas.width = Math.round(w * d)
    canvas.height = Math.round(h * d)
    const ctx = canvas.getContext('2d')
    ctx.setTransform(d, 0, 0, d, 0, 0)
    ctx.imageSmoothingEnabled = zoom < 1
    const x = w / 2 - cx * zoom,
      y = h / 2 - cy * zoom,
      img = sources[i]
    ctx.drawImage(img, x, y, img.naturalWidth * zoom, img.naturalHeight * zoom)
    ctx.strokeStyle = '#6146ef'
    ctx.lineWidth = 1.5
    ctx.strokeRect(
      x + box.x * zoom,
      y + box.y * zoom,
      box.width * zoom,
      box.height * zoom,
    )
  })
}
function center() {
  cx = box.x + box.width / 2
  cy = box.y + box.height / 2
  draw()
}
async function inspect() {
  const index = $('regionList').selectedIndex
  $('prevBox').disabled = index === 0
  $('nextBox').disabled = index === regions.boxes.length - 1
  box = regions.boxes[index]
  $('cropTitle').textContent =
    '변경 영역 ' + (index + 1) + ' / ' + regions.boxes.length
  $('cropInfo').textContent = '이미지 불러오는 중…'
  $('scale').value = '0'
  sources = null
  panels.forEach((c) => (c.width = 1))
  if (!dialog.open) dialog.showModal()
  const expected = box
  try {
    const pair = await Promise.all(
      [images.before, images.after].map(async (url) => {
        const img = new Image()
        img.src = url
        await img.decode()
        return img
      }),
    )
    if (!dialog.open || expected !== box) return
    sources = pair
    $('cropInfo').textContent =
      box.pixels.toLocaleString() +
      '픽셀 변경 · 위치 (' +
      box.x +
      ', ' +
      box.y +
      ') · ' +
      box.width +
      ' × ' +
      box.height
    center()
  } catch {
    if (expected === box)
      $('cropInfo').textContent = '이미지를 불러올 수 없습니다.'
  }
}
function move(step) {
  const next = $('regionList').selectedIndex + step
  if (!regions.boxes[next]) return
  select(next)
  inspect()
}
$('prevBox').onclick = () => move(-1)
$('nextBox').onclick = () => move(1)
dialog.onkeydown = (e) => {
  if (e.target === $('scale')) return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    move(e.key === 'ArrowLeft' ? -1 : 1)
  }
}
$('scale').onchange = draw
$('closeCrop').onclick = () => dialog.close()
$('recenter').onclick = center
dialog.onclose = () => {
  sources = null
  drag = null
}
new ResizeObserver(draw).observe(panels[0])
for (const panel of panels) {
  panel.onpointerdown = (e) => {
    if (!sources) return
    panel.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, cx, cy }
  }
  panel.onpointermove = (e) => {
    if (!drag || !panel.hasPointerCapture(e.pointerId)) return
    cx = Math.min(
      regions.width,
      Math.max(0, drag.cx + (drag.x - e.clientX) / zoom),
    )
    cy = Math.min(
      regions.height,
      Math.max(0, drag.cy + (drag.y - e.clientY) / zoom),
    )
    draw()
  }
  panel.onlostpointercapture = () => (drag = null)
}
