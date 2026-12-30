export interface Env {
  ASSETS: { fetch(r: Request): Promise<Response> }
  AI: { run(model: string, input: unknown): Promise<unknown> }
  LIMIT?: { limit(o: { key: string }): Promise<{ success: boolean }> }
  MODEL: string
  /** Optional. Sent to Crossref with each lookup, as they ask. Set it in the Cloudflare dashboard. */
  CONTACT_EMAIL?: string
}
export const json = (body: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra } })
/** Fetches with a time limit, and waits once if asked to slow down. */
export async function polite(url: string, env: Env, ms = 9000): Promise<Response> {
  const go = () => fetch(url, { headers: { 'user-agent': `Errata/1.0 (research paper checker${env.CONTACT_EMAIL ? `; mailto:${env.CONTACT_EMAIL}` : ''})`, accept: 'application/json' }, signal: AbortSignal.timeout(ms), cf: { cacheTtl: 86400, cacheEverything: true } } as RequestInit)
  const r = await go(); if (r.status !== 429 && r.status !== 503) return r
  await new Promise(k => setTimeout(k, Math.min(3000, (Number(r.headers.get('retry-after')) || 1) * 1000))); return go()
}
