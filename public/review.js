const $ = (id) => document.getElementById(id)
const labels = {
  price: '가격',
  text: '문구',
  added: '추가',
  removed: '삭제',
  attribute: '속성',
  layout: '위치·크기',
}
export function resetReview(a, b) {
  const panel = $('review')
  panel.open = false
  panel.hidden = !!b && !a
  const target =
    b && a ? '/analysis?a=' + a.id + '&b=' + b.id : '/demo/analysis.json'
  const handler = async () => {
    if (!panel.open) return
    $('reviewRows').textContent = '불러오는 중…'
    $('reviewTypes').replaceChildren()
    try {
      const response = await fetch(target)
      if (!response.ok) throw Error('분석할 기록을 찾지 못했습니다.')
      const { analysis } = await response.json()
      if (panel.ontoggle !== handler) return
      if (!analysis) {
        $('reviewRows').textContent =
          '분석 정보가 없는 기록입니다. 새 버전에서 같은 조건으로 두 번 캡처하세요.'
        return
      }
      const { items, counts, limited } = analysis
      const tabs = $('reviewTypes')
      const options = Object.keys(labels).filter((k) => counts[k])
      $('reviewRows').textContent = items.length
        ? ''
        : '변경된 요소가 없습니다.'
      function show(kind) {
        for (const btn of tabs.children)
          btn.setAttribute('aria-pressed', btn.dataset.kind === kind)
        const rows = $('reviewRows')
        rows.replaceChildren()
        if (limited)
          rows.append('분석 범위 제한에 도달해 일부 요소만 표시됩니다.')
        const list = items.filter((x) => x.kind === kind)
        let offset = 0
        const more = document.createElement('button')
        more.textContent = '다음 50개 보기'
        function append() {
          more.remove()
          for (const item of list.slice(offset, offset + 50)) {
            const row = document.createElement('div')
            const path = document.createElement('code')
            path.textContent = item.path + (item.name ? ' · ' + item.name : '')
            row.append(path)
            const value = (v) =>
              Array.isArray(v)
                ? '(' + v[0] + ', ' + v[1] + ') ' + v[2] + ' × ' + v[3]
                : (v ?? '없음') || '빈 값'
            const content = document.createElement('span')
            content.textContent = value(item.from) + ' → ' + value(item.to)
            row.append(content)
            if (kind === 'price') {
              const amount = document.createElement('b')
              amount.textContent =
                (item.delta < 0 ? '하락 ' : '상승 ') +
                item.currency +
                Math.abs(item.delta).toLocaleString('ko-KR')
              amount.className = item.delta < 0 ? 'down' : 'up'
              row.append(amount)
            }
            rows.append(row)
          }
          offset += 50
          if (offset < list.length) rows.append(more)
        }
        more.onclick = append
        append()
      }
      for (const kind of options) {
        const tab = document.createElement('button')
        tab.dataset.kind = kind
        tab.textContent = labels[kind] + ' ' + counts[kind]
        tab.onclick = () => show(kind)
        tabs.append(tab)
      }
      if (options.length) show(options[0])
    } catch (e) {
      if (panel.ontoggle === handler) $('reviewRows').textContent = e.message
    }
  }
  panel.ontoggle = handler
}
