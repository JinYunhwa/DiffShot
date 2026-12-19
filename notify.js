export async function deliver(alert, env = process.env, post = fetch) {
  const text =
    'DiffShot · ' +
    new URL(alert.url).host +
    ' · ' +
    alert.mode +
    ' · ' +
    alert.rate.toFixed(3) +
    '% 변경' +
    (alert.reason
      ? ' · ' +
        { price: '가격', text: '텍스트', dom: 'DOM' }[alert.reason] +
        ' 변경'
      : '')
  const targets = [
    ['Slack', env.DIFFSHOT_SLACK_WEBHOOK, { text }],
    [
      'Discord',
      env.DIFFSHOT_DISCORD_WEBHOOK,
      { content: text, allowed_mentions: { parse: [] } },
    ],
  ]
  return Promise.all(
    targets
      .filter(([, url]) => url)
      .map(async ([service, url, payload]) => {
        try {
          if (new URL(url).protocol !== 'https:') throw Error()
          const res = await post(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            redirect: 'error',
            signal: AbortSignal.timeout(5000),
          })
          if (!res.ok) throw Error()
          return { service, ok: true }
        } catch {
          return { service, ok: false }
        }
      }),
  )
}
