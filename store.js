import {
  statSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  existsSync,
} from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

import { expired, frames } from './history.js'
import { key } from './public/profile.js'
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
  function metadata(id) {
    return [join(dir, id + '.txt'), join(dir, id + '.dom.json')]
  }
  function removeFiles(id) {
    for (const file of [path(id), ...metadata(id)])
      if (existsSync(file)) unlinkSync(file)
  }
  return {
    domPair(a, b) {
      const x = find(a),
        y = find(b)
      if (key(x) !== key(y) || a === b)
        throw Error('같은 조건의 두 기록을 선택하세요.')
      return [this.dom(a), this.dom(b)]
    },
    dom(id) {
      const file = metadata(find(id).id)[1]
      return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null
    },
    list: () => items,
    files(from, to) {
      return frames(items, from, to).map((s) => path(s.id))
    },
    preview(id, keep) {
      const targets = expired(items, id, keep)
      let bytes = 0
      for (const item of targets) {
        for (const file of [path(item.id), ...metadata(item.id)])
          if (existsSync(file)) bytes += statSync(file).size
      }
      return {
        ids: targets.map((s) => s.id),
        bytes,
        first: targets[0]?.time,
        last: targets.at(-1)?.time,
      }
    },
    prune(id, keep, confirmed) {
      const targets = expired(items, id, keep)
      if (
        !confirmed ||
        confirmed.length !== targets.length ||
        targets.some((s, i) => s.id !== confirmed[i])
      )
        throw Error('기록이 변경됐습니다. 정리 대상을 다시 확인하세요.')
      const removed = new Set(confirmed)
      commit(items.filter((s) => !removed.has(s.id)))
      for (const shot of targets) {
        removeFiles(shot.id)
      }
      return removed
    },
    pin(id) {
      const ref = find(id)
      commit(
        items.map((s) =>
          key(s) === key(ref)
            ? { ...s, baseline: s.id === id && !ref.baseline }
            : s,
        ),
      )
    },
    add(url, mode, png, options, text, dom) {
      const shot = { id: randomUUID(), url, mode, time: Date.now(), options }
      writeFileSync(path(shot.id), png)
      if (typeof text === 'string')
        writeFileSync(join(dir, shot.id + '.txt'), text)
      if (dom) writeFileSync(metadata(shot.id)[1], JSON.stringify(dom))
      commit([shot, ...items])
      return shot
    },
    text(id) {
      const file = join(dir, find(id).id + '.txt')
      return existsSync(file) ? readFileSync(file, 'utf8') : null
    },
    read(id) {
      return readFileSync(path(find(id).id))
    },
    pair(a, b) {
      const x = find(a),
        y = find(b)
      if (key(x) !== key(y) || a === b)
        throw Error('같은 조건의 기록 두 개를 선택하세요.')
      return [readFileSync(path(a)), readFileSync(path(b))]
    },
    remove(id) {
      find(id)
      commit(items.filter((x) => x.id !== id))
      removeFiles(id)
    },
  }
}
