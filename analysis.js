function price(text) {
  const found = [
    ...text.matchAll(
      /(?:[₩$€]\s*\d[\d,]*(?:\.\d{1,2})?(?![\d.])|(?<![\d,.])\d[\d,]*\s*원)/gu,
    ),
  ]
  if (found.length !== 1) return
  const raw = found[0][0]
  const currency = raw.endsWith('원') ? '₩' : raw[0]
  const number = raw.replace(/[₩$€원\s]/gu, '')
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(number)) return
  const cents = Math.round(Number(number.replaceAll(',', '')) * 100)
  if (!Number.isSafeInteger(cents)) return
  return { currency, cents, raw }
}
export function analyze(before, after) {
  if (!before || !after) return null
  const index = (dom) => new Map(dom.nodes.map((n) => [n.path, n]))
  const prev = index(before),
    next = index(after)
  const items = []
  for (const [path, a] of prev) {
    const b = next.get(path)
    if (!b || a.tag !== b.tag) {
      items.push({ kind: 'removed', path, from: a.text || a.tag })
      continue
    }
    if (a.text !== b.text) {
      const p = price(a.text),
        q = price(b.text)
      if (p && q && p.currency === q.currency && p.cents !== q.cents)
        items.push({
          kind: 'price',
          path,
          from: p.raw,
          to: q.raw,
          currency: q.currency,
          delta: (q.cents - p.cents) / 100,
        })
      items.push({ kind: 'text', path, from: a.text, to: b.text })
    }
    for (const name of new Set([
      ...Object.keys(a.attrs),
      ...Object.keys(b.attrs),
    ])) {
      if (a.attrs[name] !== b.attrs[name])
        items.push({
          kind: 'attribute',
          name,
          path,
          from: a.attrs[name],
          to: b.attrs[name],
        })
    }
    if (a.rect.some((v, i) => v !== b.rect[i]))
      items.push({ kind: 'layout', path, from: a.rect, to: b.rect })
  }
  for (const [path, b] of next)
    if (prev.get(path)?.tag !== b.tag)
      items.push({ kind: 'added', path, to: b.text || b.tag })
  const counts = {}
  for (const item of items) counts[item.kind] = (counts[item.kind] || 0) + 1
  return { limited: before.limited || after.limited, counts, items }
}
