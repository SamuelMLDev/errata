import { json, polite, type Env } from './env'
type Any = Record<string, any>
export interface RefIn { id: number; doi?: string; text?: string; author?: string; year?: number }
const SELECT = 'select=DOI,title,author,issued,updated-by', BASE = 'https://api.crossref.org/v1/works'
const slim = (w: Any) => ({ doi: String(w.DOI ?? '').toLowerCase(), title: String(w.title?.[0] ?? '').slice(0, 400), author: String(w.author?.[0]?.family ?? '').slice(0, 80), year: Number(w.issued?.['date-parts']?.[0]?.[0]) || null, updates: (Array.isArray(w['updated-by']) ? w['updated-by'] : []).slice(0, 8).map((u: Any) => ({ type: String(u.type ?? '').slice(0, 60), label: String(u.label ?? '').slice(0, 60), doi: String(u.DOI ?? '').slice(0, 120), source: String(u.source ?? '').slice(0, 30), year: Number(u.updated?.['date-parts']?.[0]?.[0]) || null })) })
/** Looks references up in Crossref. DOIs go together in one request. Titles go one at a time. */
export async function references(req: Request, env: Env): Promise<Response> {
  let b: { items?: RefIn[] }; try { b = (await req.json()) as typeof b } catch { return json({ error: 'shape' }, 400) }
  const items = b.items; if (!Array.isArray(items) || !items.length || items.length > 20 || !items.every(i => i && Number.isInteger(i.id) && (i.doi === undefined ? typeof i.text === 'string' && i.text.length <= 320 : typeof i.doi === 'string' && /^10\.\d{4,9}\/\S{1,160}$/.test(i.doi)))) return json({ error: 'shape' }, 400)
  const out: { id: number; works: ReturnType<typeof slim>[] }[] = []; let failed = 0
  const dois = items.filter(i => i.doi); if (dois.length) { const r = await polite(`${BASE}?filter=${dois.map(i => 'doi:' + encodeURIComponent(i.doi!)).join(',')}&rows=${dois.length}&${SELECT}`, env).catch(() => null); if (r?.ok) { const w = (((await r.json()) as Any).message?.items ?? []).map(slim); for (const i of dois) out.push({ id: i.id, works: w.filter((k: Any) => k.doi === i.doi!.toLowerCase()) }) } else failed += dois.length }
  // One at a time without a contact address, three at a time with one. Those are Crossref's own limits.
  const queue = items.filter(k => !k.doi).slice(0, 6), one = async (i: RefIn) => { const r = await polite(`${BASE}?query.bibliographic=${encodeURIComponent(i.text!)}&rows=2&${SELECT}`, env, 7000).catch(() => null); if (r?.ok) out.push({ id: i.id, works: (((await r.json()) as Any).message?.items ?? []).map(slim) }); else failed++ }
  await Promise.all(Array.from({ length: env.CONTACT_EMAIL ? 3 : 1 }, async () => { for (let i = queue.shift(); i; i = queue.shift()) await one(i) }))
  return json({ found: out, failed })
}
