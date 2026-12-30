import { ai } from './functions/api/ai'
import { json, type Env } from './functions/api/env'
import { references } from './functions/api/references'
import { trial } from './functions/api/trial'
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url); if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req)
    // Requests from this site only.
    const from = req.headers.get('origin') ?? req.headers.get('referer'); let same = req.headers.get('sec-fetch-site') === 'same-origin'; try { same ||= !!from && new URL(from).host === url.host } catch { /* not an address */ } if (!same) return json({ error: 'not-here' }, 403)
    try { if (env.LIMIT && !(await env.LIMIT.limit({ key: `${req.headers.get('cf-connecting-ip') ?? 'x'}:${url.pathname}` })).success) return json({ error: 'slow-down' }, 429, { 'retry-after': '30' }) } catch { /* the limiter is optional */ }
    try {
      if (url.pathname === '/api/ai' && req.method === 'POST') return await ai(req, env)
      if (url.pathname === '/api/references' && req.method === 'POST') return await references(req, env)
      if (url.pathname === '/api/trial' && req.method === 'GET') return await trial(url, env)
      if (url.pathname === '/api/today' && req.method === 'GET') return json({ model: env.MODEL })
    } catch { return json({ error: 'unavailable' }, 502) }
    return json({ error: 'no-such-thing' }, 404)
  },
}
