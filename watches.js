import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { join } from 'node:path'

import { key } from './public/profile.js'
export { key }
export function watches(dir, clock = Date.now) {
  const file = join(dir, 'watches.json')
  let state = existsSync(file)
    ? JSON.parse(readFileSync(file))
    : { jobs: [], alerts: [] }
  function save(next) {
    writeFileSync(file + '.tmp', JSON.stringify(next))
    renameSync(file + '.tmp', file)
    state = next
  }
  const get = (shot) => state.jobs.find((j) => key(j) === key(shot))
  function update(job, alerts = state.alerts) {
    save({
      jobs: [job, ...state.jobs.filter((j) => key(j) !== key(job))],
      alerts,
    })
  }
  return {
    state: () => state,
    get,
    configure(shot, minutes, threshold, enabled, watch = 'pixels') {
      if (!['pixels', 'price', 'text', 'dom'].includes(watch))
        throw Error('알림 조건을 확인하세요.')
      if (
        !Number.isInteger(minutes) ||
        minutes < 1 ||
        minutes > 10080 ||
        !Number.isFinite(threshold) ||
        threshold < 0 ||
        threshold > 100 ||
        typeof enabled !== 'boolean'
      )
        throw Error('주기는 1~10080분, 변경률은 0~100%로 입력하세요.')
      const job = {
        ...get(shot),
        url: shot.url,
        mode: shot.mode,
        options: shot.options,
        minutes,
        threshold,
        enabled,
        watch,
        next: enabled ? clock() + minutes * 60000 : null,
      }
      update(job)
      return job
    },
    complete(
      job,
      { rate, error, before, after, reason, previousRate, seedOnly },
    ) {
      if (get(job) !== job) return
      const last = clock()
      let alerts = state.alerts
      if (
        after &&
        !seedOnly &&
        (reason || (rate > 0 && rate >= job.threshold))
      ) {
        const alert = {
          before,
          after,
          time: last,
          rate: reason ? previousRate : rate,
          reason,
          read: false,
          url: job.url,
          mode: job.mode,
        }
        alerts = [alert, ...alerts].slice(0, 100)
      }
      update(
        { ...job, last, rate, error, next: last + job.minutes * 60000 },
        alerts,
      )
    },
    mark(id) {
      save({
        ...state,
        alerts: state.alerts.map((a) =>
          id === 'all' || id === a.after ? { ...a, read: true } : a,
        ),
      })
    },
    removeAlerts(ids) {
      save({
        ...state,
        alerts: state.alerts.filter(
          (a) => !ids.has(a.before) && !ids.has(a.after),
        ),
      })
    },
    forget(shot, remaining) {
      const jobs = remaining.some((s) => key(s) === key(shot))
        ? state.jobs
        : state.jobs.filter((j) => key(j) !== key(shot))
      save({
        jobs,
        alerts: state.alerts.filter(
          (a) => a.before !== shot.id && a.after !== shot.id,
        ),
      })
    },
    due: () =>
      state.jobs
        .filter((j) => j.enabled && j.next <= clock())
        .sort((a, b) => a.next - b.next)[0],
  }
}
