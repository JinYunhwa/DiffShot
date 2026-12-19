import { observe } from './observe.js'
import { chromium, devices } from 'playwright'

export const sizes = { desktop: [1280, 800], mobile: [390, 844] }
export function normalize(raw) {
  if (typeof raw !== 'string' || !raw.trim())
    throw Error('URL을 입력해 주세요.')
  const input = raw.trim()
  let url
  try {
    url = new URL(
      /^[a-z][\w+.-]*:\/\//i.test(input) ? input : 'https://' + input,
    )
  } catch {
    throw Error('주소 형식을 확인해 주세요.')
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw Error('인증 정보가 없는 HTTP 또는 HTTPS 주소만 가능합니다.')
  return url.href
}

async function launch() {
  for (const channel of ['chrome', 'msedge', undefined]) {
    try {
      return await chromium.launch({ channel })
    } catch {}
  }
  throw Error(
    'Chrome 또는 Edge를 설치하거나 npx playwright install chromium을 실행하세요.',
  )
}

export async function capture(url, mode, fixture, options) {
  return (await snapshot(url, mode, fixture, options)).png
}
export async function snapshot(url, mode, fixture, options = {}) {
  const [width, height] = options.viewport || sizes[mode]
  if (![width, height].every((x) => Number.isInteger(x) && x > 0 && x <= 4096))
    throw Error('화면 너비와 높이는 1~4096 사이의 정수여야 합니다.')
  const { selector, fullPage = false } = options
  if (selector && fullPage)
    throw Error('전체 페이지와 요소 캡처 중 하나를 선택하세요.')
  const browser = await launch()
  try {
    const page = await browser.newPage({
      ...(mode === 'mobile' ? devices['Pixel 5'] : {}),
      viewport: { width, height },
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
      locale: 'ko-KR',
      acceptDownloads: false,
    })
    page.setDefaultTimeout(15000)
    if (fixture) await page.setContent(fixture)
    else {
      const response = await page.goto(url, { waitUntil: 'domcontentloaded' })
      if (!response?.ok()) throw Error('HTTP ' + (response?.status() || '오류'))
      await page.waitForLoadState('load', { timeout: 4000 }).catch(() => {})
      await page.waitForTimeout(650)
    }
    const target = selector ? page.locator('css=' + selector) : null
    if (target && (await target.count()) !== 1)
      throw Error('캡처 대상과 일치하는 요소가 정확히 하나여야 합니다.')
    const ignore = options.ignore || []
    if (
      !Array.isArray(ignore) ||
      ignore.some((x) => typeof x !== 'string' || !x.trim())
    )
      throw Error('제외할 CSS 선택자를 확인하세요.')
    await page.evaluate((selectors) => {
      for (const selector of selectors) {
        for (const el of document.querySelectorAll(selector)) {
          for (const node of [el, ...el.querySelectorAll('*')])
            node.style.setProperty('visibility', 'hidden', 'important')
        }
      }
    }, ignore)
    const text = await (target || page.locator('body')).innerText()
    const box = target
      ? await target.boundingBox()
      : fullPage
        ? await page.evaluate(() => ({
            width: document.documentElement.scrollWidth,
            height: document.documentElement.scrollHeight,
          }))
        : { width, height }
    if (
      !box ||
      box.width * box.height > 20000000 ||
      Math.max(box.width, box.height) > 30000
    )
      throw Error(
        '대상이 보이지 않거나 너무 큽니다. CSS 선택자로 범위를 좁혀 주세요.',
      )
    const dom = await (target || page.locator('body')).evaluate(observe, {
      fullPage,
      selector,
    })
    const opts = { animations: 'disabled', caret: 'hide' }
    const png = target
      ? await target.screenshot(opts)
      : await page.screenshot({ ...opts, fullPage })
    return { png, text: text.slice(0, 50000), dom }
  } finally {
    await browser.close()
  }
}
