/* Runs one paper from file to results. */
import { VERSION } from '../config'
import type { Report } from '../findings/types'
import { MAX_MB } from '../config'
import { serious } from '../findings/summary'
import { dropAll, dropRow, readRow, saveRow } from '../store/db'
import { set, state, type Job, type UploadError } from '../store/store'
import type { PaperDoc } from '../pdf/open'
import type { Note } from '../worker/check.worker'
import type { PageIn } from '../pdf/types'
import { go } from './actions'
import sampleUrl from '../sample/sample.pdf?url'
import stored from '../sample/answers.json'
export const SAMPLE_ID = 'sample'
let run = 0, worker: Worker | null = null, waiting: { file: File; data: ArrayBuffer; skip: boolean } | null = null
const fail = (error: UploadError) => { stopJob(); if (state.screen === 'home') set({ error, job: null }); else go('home', { error, job: null, returning: null }) }
export function stopJob() { run++; worker?.terminate(); worker = null }
const hash = async (d: ArrayBuffer) => { try { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', d))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('') } catch { return `f${Date.now()}` } }
export async function addFile(file: File) {
  set({ error: null, message: '' })
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) return fail('type')
  if (file.size > MAX_MB * 1024 * 1024) return fail('size')
  let data: ArrayBuffer; try { data = await file.arrayBuffer() } catch { return fail('damaged') }
  if (!new TextDecoder('latin1').decode(data.slice(0, 1024)).includes('%PDF-')) return fail('damaged')
  const id = await hash(data), old = await readRow(id); if (old?.report && old.file && old.report.claimsBy !== 'used-up' && old.report.claimsBy !== 'failed' && (old.report.claimsBy === 'checked') === state.settings.ai && old.report.version.site === VERSION) return openPaper(id)
  void start(file, data, id, false)
}
/** Carries on with a paper that didn't look right. */
export function checkAnyway() { const w = waiting; if (w) void hash(w.data).then(id => start(w.file, w.data, id, true)) }
/** Fetches the reading code. If the site has been updated since this page was opened, the old files are gone, so the page is loaded again. */
async function reading() {
  try { const [a, b] = await Promise.all([import('../pdf/open'), import('../pdf/items')]); return { openPdf: a.openPdf, readItems: b.readItems } } catch { try { if (!sessionStorage.getItem('fresh')) { sessionStorage.setItem('fresh', '1'); location.reload(); return null } } catch { /* carry on */ } fail('trouble'); return null }
}
let warmed = false
/** Called when someone reaches for the upload sheet or the sample. */
export function warm() { if (warmed) return; warmed = true; void import('../pdf/open').then(m => m.ready()).catch(() => { warmed = false }); void import('../pdf/items').catch(() => {}) }
async function start(file: File, data: ArrayBuffer, id: string, skip: boolean) {
  stopJob(); const me = run, s = { ai: state.settings.ai, lookups: state.settings.lookups }, job: Job = { id, name: file.name, doc: null, pages: 0, read: 0, numbers: null, calculations: null, claims: null, refs: null, again: false, spots: [], settings: s, sample: id === SAMPLE_ID }, on = () => me === run, up = (p: Partial<Job>) => { if (on() && state.job) set({ job: { ...state.job, ...p } }) }
  if (state.screen !== 'results' || state.report?.paperId !== id) go('checking', { job, error: null, selected: null, message: '', returning: null })
  let doc: PaperDoc, pages: PageIn[]
  const code = await reading(); if (!code) return; const { openPdf, readItems } = code
  try { doc = await openPdf(data.slice(0)); if (!on()) return doc.close(); up({ doc, pages: doc.pages }); pages = await readItems(doc.doc as never, n => up({ read: n }), () => !on()) } catch (e) { if (!on()) return; const k = (e as { kind?: UploadError }).kind; return fail(k ?? 'damaged') }
  if (!on()) return
  const letters = pages.reduce((n, p) => n + p.items.reduce((k, i) => k + i.s.trim().length, 0), 0); if (letters < 60 * pages.length && letters < 1500) return fail('scan')
  if (!skip) { const t = pages.slice(0, 8).flatMap(p => p.items.map(i => i.s)).join(' ').toLowerCase(), w = t.match(/\p{L}+/gu) ?? [], common = w.filter(k => /^(the|of|and|in|to|a|was|were|with|for|that|is|we|on|this|are|by|as)$/.test(k)).length, all = pages.flatMap(p => p.items.map(i => i.s)).join(' '), signs = [/abstract|summary/i, /\bmethods?\b|methodology/i, /\bresults\b|findings/i, /references|bibliography/i, /discussion|conclusion/i].filter(r => r.test(all)).length
    waiting = { file, data, skip: true }; if (w.length > 150 && common / w.length < .16) return fail('language'); if (signs < 3) return fail('notPaper') }
  waiting = null; worker = new Worker(new URL('../worker/check.worker.ts', import.meta.url), { type: 'module' }); const date = Date.now(), blob = new Blob([data], { type: 'application/pdf' })
  const keep = (r: Report, log: unknown) => { const row = { id, title: r.title, date, serious: serious(r.findings).length, sample: id === SAMPLE_ID, report: r, file: blob, log }; void saveRow(row); return { papers: [{ id, title: row.title, date, serious: row.serious, sample: row.sample }, ...state.papers.filter(p => p.id !== id)] } }
  const first = (r: Report) => serious(r.findings)[0]?.id ?? r.findings[0]?.id ?? null
  worker.onmessage = (e: MessageEvent<Note>) => { if (!on()) return; const n = e.data
    if (n.t === 'failed') return fail('trouble')
    if (n.t === 'step') { const x = n.x; up(x.step === 'numbers' ? { numbers: x.n } : x.step === 'math' ? { calculations: x.n, spots: x.at } : x.step === 'claims' ? { claims: x.n } : x.step === 'refs' ? { refs: x.n } : { again: true }) }
    if (n.t === 'early') { if (n.r.stage !== 'numbers') set(keep(n.r, n.log)); if (state.screen === 'results' && state.report?.paperId === id) set({ report: n.r, selected: n.r.findings.some(f => f.id === state.selected) ? state.selected : first(n.r) }); else if (state.screen === 'checking' && (n.r.findings.length || n.r.stage !== 'numbers')) go('results', { report: n.r, doc, selected: first(n.r) }); else if (state.report?.paperId === id) set({ report: n.r }) }
    if (n.t === 'done') { worker?.terminate(); worker = null; const extra = keep(n.r, n.log)
      if (state.screen === 'results' && state.report?.paperId === id) set({ report: n.r, job: null, ...extra, selected: n.r.findings.some(f => f.id === state.selected) ? state.selected : first(n.r) }); else if (state.screen === 'checking') go('results', { report: n.r, doc, job: null, ...extra, selected: first(n.r) }); else set({ job: null, ...extra, ...(state.report?.paperId === id ? { report: n.r } : {}) }) } }
  worker.onerror = () => { if (on()) fail('trouble') }
  worker.postMessage({ pages, file: { id, name: file.name, date }, ai: s.ai, lookups: s.lookups, ...(id === SAMPLE_ID ? { stored, madeUp: true } : {}) })
}
export async function startSample() { set({ error: null }); try { const data = await (await fetch(sampleUrl)).arrayBuffer(); await start(new File([data], 'daily-and-weekly-sessions.pdf', { type: 'application/pdf' }), data, SAMPLE_ID, true) } catch { fail('trouble') } }
export async function openPaper(id: string) {
  if (state.report?.paperId === id && state.doc) return go('results', { selected: state.selected ?? state.report.findings[0]?.id ?? null })
  const row = await readRow(id); if (!row?.report || !row.file) return id === SAMPLE_ID ? startSample() : set({ papers: state.papers.filter(p => p.id !== id) })
  if (row.report.version.site!==VERSION || row.report.stage!=='done') {
    const data=await row.file.arrayBuffer()
    return start(new File([data],row.report.fileName,{type:'application/pdf'}),data,id,true)
  }
  set({ opening: true }); try { const code = await reading(); if (!code) return; const doc = await code.openPdf(await row.file.arrayBuffer()); go('results', { opening: false, report: row.report, doc, job: null, selected: serious(row.report.findings)[0]?.id ?? row.report.findings[0]?.id ?? null }) } catch { set({ opening: false }); fail('damaged') }
}
export function forget(id: string) { void dropRow(id); const progress = { ...state.progress }; delete progress[id]; set({ papers: state.papers.filter(p => p.id !== id), progress, returning: null, ...(state.report?.paperId === id && state.screen !== 'results' ? { report: null, doc: null } : {}) }) }
export function forgetAll() { void dropAll(); set({ papers: [], progress: {}, returning: null, ...(state.screen !== 'results' && state.screen !== 'report' ? { report: null, doc: null } : {}) }) }
/** The working sample on the home page: the same file through the same checks. */
export async function samplePreview(): Promise<{ report: Report; doc: PaperDoc }> {
  const [{ openPdf }, { readItems }, data] = await Promise.all([import('../pdf/open'), import('../pdf/items'), fetch(sampleUrl).then(r => r.arrayBuffer())]), doc = await openPdf(data), pages = await readItems(doc.doc as never), w = new Worker(new URL('../worker/check.worker.ts', import.meta.url), { type: 'module' })
  return new Promise((ok, no) => { w.onmessage = (e: MessageEvent<Note>) => { if (e.data.t === 'done') { w.terminate(); ok({ report: e.data.r, doc }) } else if (e.data.t === 'failed') no(new Error('failed')) }; w.postMessage({ pages, file: { id: SAMPLE_ID, name: 'daily-and-weekly-sessions.pdf', date: Date.now() }, ai: true, lookups: true, stored, madeUp: true }) })
}
