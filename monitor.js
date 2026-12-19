import { analyze } from './analysis.js'
import { key } from './watches.js'
import { compare } from './compare.js'
import { snapshot } from './capture.js'

export function monitor(db, plans, take = snapshot, send = async () => []) {
  let active = null
  async function check(job = plans.due()) {
    if (active || !job?.enabled || plans.get(job) !== job) return
    active = job
    try {
      const previous = db.list().find((s) => key(s) === key(job))
      if (!previous) throw Error('기준 캡처를 찾을 수 없습니다.')
      const result = await take(job.url, job.mode, undefined, job.options)
      const png = result.png ?? result
      // A user may pause or reconfigure a check while Chrome loads.
      if (plans.get(job) !== job) return
      const base =
        db.list().find((s) => s.baseline && key(s) === key(job)) || previous
      const latest = compare(db.read(previous.id), png, false)
      const { count, total } =
        base === previous ? latest : compare(db.read(base.id), png, false)
      const watch = job.watch || 'pixels'
      const prior = watch === 'pixels' ? null : db.dom(previous.id)
      const detail = prior && result.dom ? analyze(prior, result.dom) : null
      const reason =
        detail &&
        ((watch === 'price' && detail.counts.price) ||
          (watch === 'text' && result.text !== db.text(previous.id)) ||
          (watch === 'dom' && detail.items.length))
          ? watch
          : null
      const initialize = watch !== 'pixels' && !prior && result.dom
      const after =
        latest.count || reason || initialize
          ? db.add(job.url, job.mode, png, job.options, result.text, result.dom)
              .id
          : null
      plans.complete(job, {
        rate: (100 * count) / total,
        reason,
        seedOnly: !!initialize && !latest.count,
        previousRate: (100 * latest.count) / latest.total,
        before: reason ? previous.id : base.id,
        after,
      })
      const alert = plans.state().alerts[0]
      if (after && alert?.after === after) {
        for (const result of await send(alert)) {
          if (!result.ok) console.warn(result.service + ' 웹훅 전송 실패')
        }
      }
    } catch (e) {
      plans.complete(job, { error: e.message.split('\n')[0].slice(0, 180) })
    } finally {
      active = null
    }
  }
  return { check, active: () => active }
}
