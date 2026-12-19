import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  existsSync,
} from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

export function library(dir) {
  mkdirSync(dir, { recursive: true })
  const index = join(dir, 'index.json')
  let items = existsSync(index) ? JSON.parse(readFileSync(index)) : []
  function commit(next) {
    writeFileSync(index + '.tmp', JSON.stringify(next))
    renameSync(index + '.tmp', index)
    items = next
  }
  function path(id) {
    return join(dir, id + '.png')
  }
  function find(id) {
    const item = items.find((x) => x.id === id)
    if (!item) throw Error('기록을 찾을 수 없습니다.')
    return item
  }
  return {
    list: () => items,
    add(url, mode, png) {
      const shot = { id: randomUUID(), url, mode, time: Date.now() }
      writeFileSync(path(shot.id), png)
      commit([shot, ...items])
      return shot
    },
    read(id) {
      return readFileSync(path(find(id).id))
    },
    pair(a, b) {
      const x = find(a),
        y = find(b)
      if (x.mode !== y.mode || x.url !== y.url || a === b)
        throw Error('같은 조건의 기록 두 개를 선택하세요.')
      return [readFileSync(path(a)), readFileSync(path(b))]
    },
    remove(id) {
      find(id)
      commit(items.filter((x) => x.id !== id))
      unlinkSync(path(id))
    },
  }
}
