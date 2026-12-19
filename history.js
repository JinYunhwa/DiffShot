import { key } from './public/profile.js'
export function series(shots, id) {
  const item = shots.find((s) => s.id === id)
  if (!item) throw Error('기록을 찾을 수 없습니다. 새로고침해 주세요.')
  return shots.filter((s) => key(s) === key(item)).reverse()
}
export function frames(shots, from, to) {
  const list = series(shots, from)
  const first = list.findIndex((s) => s.id === from),
    last = list.findIndex((s) => s.id === to)
  if (last <= first || last - first >= 60)
    throw Error('같은 조건에서 시간순으로 2~60장을 선택하세요.')
  return list.slice(first, last + 1)
}
export function expired(shots, id, keep) {
  if (!Number.isInteger(keep) || keep < 1)
    throw Error('최신 기록을 최소 한 장 남겨 주세요.')
  return series(shots, id)
    .slice(0, -keep)
    .filter((s) => !s.baseline)
}
