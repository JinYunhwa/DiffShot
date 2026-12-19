import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'

export function compare(before, after, render = true) {
  const a = PNG.sync.read(before),
    b = PNG.sync.read(after)
  const { width, height } = a
  if (width !== b.width || height !== b.height)
    throw Error('화면 크기가 다릅니다.')
  const diff = render ? new PNG({ width, height }) : null
  const count = pixelmatch(a.data, b.data, diff?.data ?? null, width, height, {
    threshold: 0.1,
    alpha: 0.32,
    diffColor: [255, 36, 100],
    aaColor: [218, 218, 218],
  })
  return {
    count,
    total: width * height,
    png: render ? PNG.sync.write(diff) : undefined,
  }
}
