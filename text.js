import { diffLines } from 'diff'
export function changes(before, after) {
  if (before == null || after == null) return null
  const parts = diffLines(before, after, {
    maxEditLength: 1000,
    timeout: 250,
  }) || [
    { removed: true, value: before },
    { added: true, value: after },
  ]
  return parts
    .filter((p) => p.added || p.removed)
    .map((p) => ({ type: p.added ? 'ins' : 'del', text: p.value }))
}
