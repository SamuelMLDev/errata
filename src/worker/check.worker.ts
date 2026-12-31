/* Reading, matching and arithmetic all happen here, away from the page, so it never freezes. */
import { check, type AiReply, type Log, type Services, type Step } from '../checks/run'
import type { PageIn } from '../pdf/types'
import type { Report } from '../findings/types'
import type { RefOut, TrialRecord } from '../lookups/lookups'
import type { AiRequest } from '../ai/tasks'
import { context } from '../checks/context'
import { readPaper } from '../pdf/layout'
import { deep } from '../checks/deep'
import { VERSION } from '../config'
export interface Job { deep?:Report; pages: PageIn[]; file: { id: string; name: string; date: number }; ai: boolean; lookups: boolean; stored?: Record<string, { answer: unknown; model: string; prompts: string }>; madeUp?: boolean }
export type Note = { t:'progress'; done:number; total:number } | { t:'late'; r:Report } | { t: 'step'; x: Step } | { t: 'early'; r: Report; log: Log } | { t: 'done'; r: Report; log: Log } | { t: 'failed' }
const say = (n: Note) => postMessage(n)
const later = (ms: number) => new Promise(r => setTimeout(r, ms))
async function post<T>(path: string, body: unknown, ms: number): Promise<{ ok: boolean; status: number; body: T }> { const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) }); return { ok: r.ok, status: r.status, body: (await r.json()) as T } }
async function ask(req: AiRequest): Promise<AiReply> {
  const once = req.task==='section'||req.task==='defence' // these are never paid for twice, but being asked to slow down costs nothing
  for (let i = 0; i < 4; i++) { const r = await post<AiReply & { error?: string }>('/api/ai', req, i ? 30000 : 45000).catch(() => null); if (!r) { if (i || once) break; await later(800); continue } if (r.ok) return r.body; if (r.body.error === 'used-up') return { error: 'used-up' }; if (r.body.error === 'slow-down') { await later(12000); continue } return { error: 'failed' } } return { error: 'failed' }
}
onmessage = async (e: MessageEvent<Job>) => {
  const j = e.data, s: Services = {}
  if (j.deep) {
    if(!j.ai) return say({t:'failed'})
    try { say({t:'late',r:await deep(context(readPaper(j.pages)),j.deep,ask,(done,total)=>say({t:'progress',done,total}))}) }
    catch { say({t:'failed'}) }
    return
  }
  if (j.ai) s.ask = j.stored ? async r => { const x = j.stored![r.task]; return x ? { ...x, usage: { input: 0, output: 0 } } : { error: 'failed' } } : ask
  if (j.lookups && !j.madeUp) { s.refs = async items => { for (let i = 0; i < 2; i++) { const r = await post<RefOut>('/api/references', { items }, 45000).catch(() => null); if (r?.ok) return r.body; if (r?.status === 429) await later(15000) } return null }; s.list = async () => { const r = await fetch('/retracted.bin', { signal: AbortSignal.timeout(20000) }); if (!r.ok) return null; const b = new Uint8Array(await r.arrayBuffer()); return b.length > 1000 && b.length % 5 === 0 ? b : null }; s.listIds = async n => { const r = await fetch(`/retracted/${n}.json`, { signal: AbortSignal.timeout(15000) }); return r.ok ? ((await r.json()) as Record<string, string[]>) : null }; s.trial = async id => { const r = await fetch('/api/trial?id=' + id, { signal: AbortSignal.timeout(15000) }); return r.ok ? ((await r.json()) as TrialRecord) : null } }
  try { const d = await check(j.pages, j.file, s, { step: x => say({ t: 'step', x }), early: (r, log) => say({ t: 'early', r, log }), madeUp: j.madeUp }, VERSION); say({ t: 'done', r: d.report, log: d.log }) } catch { say({ t: 'failed' }) }
}
