import { normalize } from './capture.js'
import { profile } from './public/profile.js'
export function matrix(config) {
  const { pages, viewports = [{ width: 1280, height: 800 }] } = config
  if (
    !Array.isArray(pages) ||
    !pages.length ||
    !Array.isArray(viewports) ||
    !viewports.length
  )
    throw Error('pages와 viewports를 확인하세요.')
  const ids = new Set()
  return pages.flatMap((page) =>
    viewports.map(({ width, height, mobile = false }) => {
      if (
        ![width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 4096)
      )
        throw Error('화면 크기를 확인하세요.')
      const threshold = page.threshold ?? config.threshold ?? 0
      if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100)
        throw Error('threshold는 0~100 사이여야 합니다.')
      const url = normalize(
        new URL(page.url || page.path || '/', config.baseUrl).href,
      )
      const name = page.name
      if (typeof name !== 'string' || !/^[\p{L}\d_-]{1,64}$/u.test(name))
        throw Error('페이지 이름에는 문자, 숫자, _ 또는 -만 사용하세요.')
      const id = name + '-' + width + 'x' + height + (mobile ? '-mobile' : '')
      if (ids.has(id.toLowerCase())) throw Error('중복된 캡처 이름: ' + id)
      ids.add(id.toLowerCase())
      const options = profile({
        selector: page.selector,
        fullPage: page.fullPage ?? config.fullPage,
        ignore: [...(config.ignore || []), ...(page.ignore || [])],
      })
      return {
        id,
        url,
        threshold,
        mode: mobile ? 'mobile' : 'desktop',
        options: { ...options, viewport: [width, height] },
      }
    }),
  )
}
