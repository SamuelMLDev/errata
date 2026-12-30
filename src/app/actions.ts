import { flushSync } from './flush'
import { copy } from '../copy/copy'
import { progressOf, set, setProgress, state, type Screen } from '../store/store'
import { transition } from './motion'
import { SAMPLE_ID, openPaper, stopJob } from './job'
const HASH: Record<Screen, string> = { home: '', checking: '', results: '', report: '', missing: '' }
export const SECTIONS = ['how-it-works', 'what-we-check', 'sample-preview', 'your-privacy', 'questions', 'your-papers']
let ignoreHash = false
const writeHash = (h: string) => { if (location.pathname !== '/') history.replaceState(null, '', '/'); if (location.hash.slice(1) !== h) { ignoreHash = true; location.hash = h; setTimeout(() => { ignoreHash = false }, 60) } }
const hashFor = (s: Screen) => (s === 'results' ? (state.report?.paperId === SAMPLE_ID ? 'sample' : 'results') : s === 'report' ? 'report' : HASH[s])
export function go(screen: Screen, extra: Partial<typeof state> = {}, after?: () => void) {
  const from = state.screen; if (from === 'checking' && screen === 'home') stopJob()
  transition(() => { flushSync(() => set({ screen, settingsOpen: false, ...extra })); if (after) after(); else scrollTo(0, 0) }, `${from}-${screen}`)
  setTimeout(() => { if (screen !== 'missing' && screen !== 'checking') writeHash(hashFor(screen)); document.title = copy.title[screen]; if (screen !== from) document.getElementById('page')?.focus({ preventScroll: true }) }, 0)
}
export function goSection(id: string) {
  const jump = () => { const el = document.getElementById(id); if (el) scrollTo({ top: el.getBoundingClientRect().top + scrollY - 88, behavior: document.documentElement.classList.contains('still') ? 'instant' : 'smooth' }) }
  if (state.screen === 'home') { set({ settingsOpen: false }); jump() } else go('home', { returning: null }, () => { const el = document.getElementById(id); scrollTo(0, el ? el.getBoundingClientRect().top + scrollY - 88 : 0) })
  setTimeout(() => writeHash(id), 10)
}
/** Back to the start. The paper settles into its own row in the list. */
export function checkAnother() { go('home', { returning: state.report?.paperId ?? null, error: null }) }
export function route() {
  if (ignoreHash) return
  const h = location.hash.slice(1), have = !!state.report && !!state.doc
  if (h === '') { if (state.screen !== 'home') go('home', { returning: null }) } else if (h === 'sample') openSample()
  else if (h === 'results' || h === 'report') { if (have) go(h as Screen); else go('home') } else if (SECTIONS.includes(h)) goSection(h); else go('missing')
}
export function openSample() { void openPaper(SAMPLE_ID) }
export function toggleFixed(paper: string, id: string) { const p = progressOf(paper); setProgress(paper, { ...p, fixed: p.fixed.includes(id) ? p.fixed.filter(x => x !== id) : [...p.fixed, id] }) }
export function setAside(paper: string, id: string, why: string | null) { const p = progressOf(paper), aside = { ...p.aside }; if (why === null) delete aside[id]; else aside[id] = why; setProgress(paper, { fixed: p.fixed.filter(x => x !== id), aside }) }
