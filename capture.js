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

export async function capture(url, mode, fixture) {
  const [width, height] = sizes[mode]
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
    return await page.screenshot({ animations: 'disabled', caret: 'hide' })
  } finally {
    await browser.close()
  }
}
