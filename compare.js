import { locate } from './regions.js'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'
export function compare(before, after, render = true) {
  const a = PNG.sync.read(before),
    b = PNG.sync.read(after)
  const width = Math.max(a.width, b.width),
    height = Math.max(a.height, b.height)
  if (width * height > 20000000)
    throw Error('비교 영역이 2천만 픽셀을 초과합니다.')
  const w = Math.min(a.width, b.width),
    h = Math.min(a.height, b.height)
  const total = a.width * a.height + b.width * b.height - w * h
  function crop(img) {
    if (img.width === w) return img.data.subarray(0, w * h * 4)
    const clipped = new PNG({ width: w, height: h })
    PNG.bitblt(img, clipped, 0, 0, w, h, 0, 0)
    return clipped.data
  }
  let diff = render ? new PNG({ width: w, height: h }) : null
  const count =
    total -
    w * h +
    pixelmatch(crop(a), crop(b), diff?.data ?? null, w, h, {
      threshold: 0.1,
      alpha: 0.32,
      diffColor: [255, 36, 100],
      aaColor: [218, 218, 218],
    })
  if (diff && (w !== width || h !== height)) {
    const full = new PNG({ width, height })
    PNG.bitblt(diff, full, 0, 0, w, h, 0, 0)
    for (let y = 0; y < height; y++) {
      const end = Math.max(
        y < a.height ? a.width : 0,
        y < b.height ? b.width : 0,
      )
      for (let x = y < h ? w : 0; x < end; x++)
        full.data.writeUInt32BE(0xff2464ff, (y * width + x) * 4)
    }
    diff = full
  }
  return {
    count,
    total,
    regions: diff ? locate(diff) : undefined,
    png: diff ? PNG.sync.write(diff) : undefined,
  }
}
