import { flushSync } from './flush'
import { copy } from '../copy/copy'
import { MAX_MB, PREVIEW } from '../config'
import { SAMPLE_ID, sampleReport } from '../sample/report'
import { serious } from '../findings/summary'
import { progressOf, set, setProgress, state, type Screen, type UploadError } from '../store/store'
import { transition } from './motion'

export const HASH: Record<Screen, string> = { home: '', checking: '', results: 'sample', report: 'report', missing: '', states: 'messages' }
export const SECTIONS = ['how-it-works', 'what-we-check', 'sample-preview', 'your-privacy', 'questions', 'your-papers']
export const numbersInSample = { n: 0 }
let ignoreHash = false
const writeHash = (h: string) => { try { if (location.hash.slice(1) !== h) { ignoreHash = true; location.hash = h; setTimeout(() => { ignoreHash = false }, 60) } } catch { /* the address bar is out of reach in some previews */ } }

export function go(screen: Screen, extra: Partial<typeof state> = {}, after?: () => void) {
  const from = state.screen
  transition(() => { flushSync(() => set({ screen, settingsOpen: false, ...extra })); if (after) after(); else scrollTo(0, 0) }, `${from}-${screen}`)
  if (screen !== 'missing' && screen !== 'checking') writeHash(HASH[screen])
  setTimeout(() => { document.title = copy.title[screen]; if (screen !== from) document.getElementById('page')?.focus({ preventScroll: true }) }, 0)
}
export function goSection(id: string) {
  const jump = () => { const el = document.getElementById(id); if (el) scrollTo({ top: el.getBoundingClientRect().top + scrollY - 88, behavior: document.documentElement.classList.contains('still') ? 'instant' : 'smooth' }) }
  if (state.screen === 'home') { set({ settingsOpen: false }); jump() } else go('home', { returning: null }, () => { const el = document.getElementById(id); scrollTo(0, el ? el.getBoundingClientRect().top + scrollY - 88 : 0) })
  writeHash(id)
}
/** Back to the start. The paper settles into its own row in the list. */
export function checkAnother() { go('home', { returning: SAMPLE_ID, error: null }) }
export function route() {
  if (ignoreHash) return
  const h = location.hash.slice(1)
  if (h === '') { if (state.screen !== 'home') go('home') } else if (h === 'sample') openSample()
  else if (h === 'report') go('report', { claimsReady: true }); else if (h === 'messages') go('states')
  else if (SECTIONS.includes(h)) goSection(h); else go('missing')
}
let made: { key: string; report: ReturnType<typeof sampleReport> } | null = null
export function report() {
  const { ai, lookups } = state.settings, key = [ai, lookups, state.claimsReady, numbersInSample.n].join()
  if (made?.key !== key) made = { key, report: sampleReport({ ai, lookups, claimsReady: state.claimsReady, numbers: numbersInSample.n }) }
  return made.report
}
export function rememberSample() {
  const r = report(), row = { id: SAMPLE_ID, title: r.title, date: Date.now(), serious: serious(r.findings).length, sample: true }
  set({ papers: [row, ...state.papers.filter(p => p.id !== SAMPLE_ID)] })
}
export function openSample() { go('results', { claimsReady: true, selected: 'share' }) }
export function startSample() { go('checking', { claimsReady: false, selected: null, error: null, message: '' }) }

export async function addFile(file: File) {
  const fail = (error: UploadError) => set({ error })
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) return fail('type')
  if (file.size > MAX_MB * 1024 * 1024) return fail('size')
  try { const head = new TextDecoder('latin1').decode(await file.slice(0, 1024).arrayBuffer()); if (!head.includes('%PDF-')) return fail('damaged') } catch { return fail('damaged') }
  if (PREVIEW) return fail('notConnected')
}
export function toggleFixed(paper: string, id: string) {
  const p = progressOf(paper); setProgress(paper, { ...p, fixed: p.fixed.includes(id) ? p.fixed.filter(x => x !== id) : [...p.fixed, id] })
}
export function setAside(paper: string, id: string, why: string | null) {
  const p = progressOf(paper), aside = { ...p.aside }; if (why === null) delete aside[id]; else aside[id] = why
  setProgress(paper, { fixed: p.fixed.filter(x => x !== id), aside })
}
