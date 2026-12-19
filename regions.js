// The renderer uses grayscale for unchanged pixels and antialiasing.
// Store counts per tile so even large screenshots need no per-pixel objects.
export function locate({ width, height, data }) {
  const size = 8,
    cols = Math.ceil(width / size),
    rows = Math.ceil(height / size)
  const counts = new Uint8Array(cols * rows)
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / size) * cols
    for (let x = 0, i = y * width * 4; x < width; x++, i += 4) {
      if (
        data[i] === 255 &&
        data[i + 1] === 36 &&
        data[i + 2] === 100 &&
        data[i + 3] === 255
      )
        counts[row + Math.floor(x / size)]++
    }
  }
  const queue = new Uint32Array(counts.length)
  const boxes = []
  for (let start = 0; start < counts.length; start++) {
    if (!counts[start]) continue
    let n = 0,
      left = width,
      top = height,
      right = 0,
      bottom = 0,
      pixels = 0
    function visit(i) {
      if (!counts[i]) return
      pixels += counts[i]
      counts[i] = 0
      queue[n++] = i
    }
    visit(start)
    for (let j = 0; j < n; j++) {
      const x = queue[j] % cols,
        y = Math.floor(queue[j] / cols)
      left = Math.min(left, x * size)
      top = Math.min(top, y * size)
      right = Math.max(right, (x + 1) * size)
      bottom = Math.max(bottom, (y + 1) * size)
      for (let ty = Math.max(0, y - 1); ty <= Math.min(rows - 1, y + 1); ty++)
        for (let tx = Math.max(0, x - 1); tx <= Math.min(cols - 1, x + 1); tx++)
          visit(ty * cols + tx)
    }
    boxes.push({
      x: left,
      y: top,
      width: Math.min(width, right) - left,
      height: Math.min(height, bottom) - top,
      pixels,
    })
  }
  boxes.sort((a, b) => b.pixels - a.pixels || a.y - b.y || a.x - b.x)
  return { width, height, count: boxes.length, boxes: boxes.slice(0, 40) }
}
