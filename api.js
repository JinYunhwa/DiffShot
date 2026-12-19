export async function route(req, host) {
  const url = new URL(req.url, 'http://' + host)
  if (!url.pathname.startsWith('/api/v1/')) return url
  const path = url.pathname.slice(7)
  const match = path.match(
    /^\/shots\/([a-f0-9-]+)(?:\/(image|baseline|schedule|check))?$/,
  )
  if (match) {
    if (!match[2] && req.method === 'DELETE') url.pathname = '/delete'
    else if (match[2]) url.pathname = '/' + match[2]
    url.searchParams.set('id', match[1])
  } else if (path === '/shots' && req.method === 'POST')
    url.pathname = '/capture'
  else if (
    [
      '/gif',
      '/retention',
      '/prune',
      '/monitor',
      '/shots',
      '/diff',
      '/text',
      '/analysis',
      '/read',
    ].includes(path)
  )
    url.pathname = path
  if (
    req.method === 'POST' &&
    req.headers['content-type']?.startsWith('application/json')
  ) {
    const chunks = []
    let bytes = 0
    for await (const chunk of req) {
      bytes += chunk.length
      if (bytes > 16384) throw Error('요청이 너무 큽니다.')
      chunks.push(chunk)
    }
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    for (const name of [
      'url',
      'mode',
      'selector',
      'fullPage',
      'minutes',
      'threshold',
      'watch',
      'enabled',
    ]) {
      if (Object.hasOwn(data, name))
        url.searchParams.set(name, String(data[name]))
    }
    if (data.ignore && !Array.isArray(data.ignore))
      throw Error('ignore는 배열이어야 합니다.')
    for (const selector of data.ignore || [])
      url.searchParams.append('ignore', selector)
  }
  return url
}
