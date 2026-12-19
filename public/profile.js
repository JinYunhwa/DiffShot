export function profile(opts = {}) {
  const selector = opts.selector?.trim() || ''
  const fullPage = !!opts.fullPage
  if (selector && fullPage)
    throw Error('전체 페이지와 요소 캡처는 동시에 사용할 수 없습니다.')
  const ignore = [
    ...new Set((opts.ignore || []).map((x) => x.trim()).filter(Boolean)),
  ].sort()
  return { selector, fullPage, ignore }
}
export const key = (s) => JSON.stringify([s.mode, s.url, profile(s.options)])
export function scope(s) {
  const opts = profile(s.options)
  return (
    (opts.selector || (opts.fullPage ? '전체 페이지' : '첫 화면')) +
    (opts.ignore.length ? ' · 제외 ' + opts.ignore.join(', ') : '')
  )
}
