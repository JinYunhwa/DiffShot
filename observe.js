// This function runs inside the capture page. Keep it self-contained.
export function observe(root, { fullPage, selector }) {
  const nodes = []
  const origin = root.getBoundingClientRect()
  const keys = new WeakMap(),
    counts = new WeakMap()
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT)
  let limited = false,
    scanned = 0
  for (let el = root; el; el = walker.nextNode()) {
    if (nodes.length >= 1500 || ++scanned > 10000) {
      limited = true
      break
    }
    const tag = el.localName
    const parent = el.parentElement
    let path = tag
    if (el !== root) {
      if (!counts.has(parent)) counts.set(parent, new Map())
      const siblings = counts.get(parent)
      const n = (siblings.get(tag) || 0) + 1
      siblings.set(tag, n)
      path = keys.get(parent) + ' > ' + tag + ':nth-of-type(' + n + ')'
    }
    if (el.id && el.id.length <= 80 && document.getElementById(el.id) === el)
      path = '#' + CSS.escape(el.id)
    keys.set(el, path.slice(-384))
    if (
      el.closest(
        'script,style,noscript,template,textarea,input,select,[contenteditable]',
      )
    )
      continue
    const r = el.getBoundingClientRect()
    if (
      !r.width ||
      !r.height ||
      !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
    )
      continue
    if (
      !selector &&
      !fullPage &&
      (r.top >= innerHeight ||
        r.left >= innerWidth ||
        r.bottom <= 0 ||
        r.right <= 0)
    )
      continue
    const rect = [
      r.x - (selector ? origin.x : 0),
      r.y - (selector ? origin.y : 0),
      r.width,
      r.height,
    ].map(Math.round)
    const attrs = {}
    for (const name of [
      'role',
      'alt',
      'title',
      'aria-label',
      'aria-expanded',
      'disabled',
      'class',
    ]) {
      if (el.hasAttribute(name))
        attrs[name] = el.getAttribute(name).slice(0, 120)
    }
    const text = Array.from(el.childNodes)
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 240)
    nodes.push({ path: keys.get(el), tag, rect, text, attrs })
  }
  return { nodes, limited }
}
