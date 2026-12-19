const $ = (id) => document.getElementById(id)
let regions, images
export function setRegions(info, urls) {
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
function inspect() {
  const r = regions.boxes[$('regionList').selectedIndex]
  $('stage').scrollIntoView({ block: 'center' })
  window.open(images.diff, '_blank', 'noopener')
}
