import gifenc from 'gifenc'
import { PNG } from 'pngjs'
import { readFileSync, openSync, readSync, closeSync } from 'node:fs'
import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from 'node:worker_threads'

function dimensions(file) {
  const fd = openSync(file, 'r')
  try {
    const head = Buffer.alloc(24)
    if (readSync(fd, head, 0, 24, 0) !== 24) throw Error('손상된 PNG입니다.')
    return [head.readUInt32BE(16), head.readUInt32BE(20)]
  } finally {
    closeSync(fd)
  }
}
function encode(files, delay) {
  const dims = files.map(dimensions)
  const w = Math.max(...dims.map((d) => d[0])),
    h = Math.max(...dims.map((d) => d[1]))
  const ratio = Math.min(
    1,
    1280 / w,
    1600 / h,
    Math.sqrt(48000000 / (w * h * files.length)),
  )
  const width = Math.max(1, Math.floor(w * ratio)),
    height = Math.max(1, Math.floor(h * ratio))
  const encoder = gifenc.GIFEncoder()
  for (const file of files) {
    const img = PNG.sync.read(readFileSync(file))
    const rgba = new Uint8Array(width * height * 4).fill(255)
    // Use one scale and origin for the entire clip, including resized pages.
    for (let y = 0; y < height; y++) {
      const sy = Math.floor(y / ratio)
      if (sy >= img.height) break
      for (let x = 0; x < width; x++) {
        const sx = Math.floor(x / ratio)
        if (sx >= img.width) break
        const pos = (sy * img.width + sx) * 4
        rgba.set(img.data.subarray(pos, pos + 4), (y * width + x) * 4)
      }
    }
    const palette = gifenc.quantize(rgba, 256)
    if (palette.length === 1) palette.push([255, 255, 255])
    encoder.writeFrame(gifenc.applyPalette(rgba, palette), width, height, {
      palette,
      delay,
      repeat: 0,
    })
  }
  encoder.finish()
  return encoder.bytes()
}
if (!isMainThread && workerData?.gif) {
  const output = encode(workerData.files, workerData.delay)
  parentPort.postMessage(output, [output.buffer])
}
export async function makeGif(files, delay) {
  if (![250, 500, 1000, 2000].includes(delay))
    throw Error('지원하지 않는 재생 간격입니다.')
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./gif.js', import.meta.url), {
      workerData: { gif: true, files, delay },
    })
    worker.once('message', (bytes) => resolve(Buffer.from(bytes)))
    worker.once('error', reject)
    worker.once('exit', () => reject(Error('GIF를 만들지 못했습니다.')))
  })
}
