import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { copy, labels } from '../copy/copy'
import type { Finding } from '../findings/types'
import { active, headline, minor, say, serious, standing } from '../findings/summary'
import { Chev, Field, Lines, Tick, Under } from '../design/Art'
import { progressOf, set, state } from '../store/store'
import { go, rememberSample, report as getReport, setAside, toggleFixed } from './actions'
import { Reader } from './Reader'
import { Working } from './Note'
import { scrollTo } from './motion'
import { countNumbers, SamplePage } from '../sample/paper'
import { numbersInSample } from './actions'
const c = copy.results, n = copy.note
export function Results() {
  const report = getReport(), who = state.reader, progress = progressOf(report.paperId), ready = state.claimsReady, aiOff = !state.settings.ai
  const [hover, setHover] = useState<string | null>(null), [all, setAll] = useState(false), panel = useRef<HTMLDivElement>(null)
  const ser = serious(report.findings), min = minor(report.findings), live = serious(active(report.findings, progress)), fixed = live.filter(f => progress.fixed.includes(f.id)).length
  const select = (id: string, move = false) => {
    set({ selected: id })
    if (!move || !panel.current) return
    const r = panel.current.getBoundingClientRect(), phone = innerWidth < 860
    if (phone || r.top < 20 || r.top > innerHeight * .62 || r.bottom < innerHeight * .5) scrollTo(window, scrollY + r.top - (phone ? 66 : 84), 520)
  }
  const order = [...live, ...active(min, progress)]
  const step = (d: number) => { const pool = live.length ? live : order; if (!pool.length) return; const i = pool.findIndex(f => f.id === state.selected); select(pool[(i + d + pool.length) % pool.length]!.id, innerWidth >= 860) }
  useEffect(() => { // Part A: the remaining checks finish a little after the page opens
    if (ready) return; const t = setTimeout(() => { set({ claimsReady: true }); rememberSample() }, 5200); return () => clearTimeout(t) }, [ready])
  useEffect(() => { if (!state.papers.some(p => p.id === report.paperId)) rememberSample() }, [])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { const t = e.target as HTMLElement; if (state.settingsOpen || e.metaKey || e.ctrlKey || e.altKey || t.matches('textarea, select, input:not([type=checkbox])') || (t.classList.contains('paper-view') && e.key.startsWith('ArrowU')) || (t.classList.contains('paper-view') && e.key === 'ArrowDown')) return
      if (e.key === 'j' || e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); step(1) } else if (e.key === 'k' || e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); step(-1) } }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  })
  const cur = report.findings.find(f => f.id === state.selected), answer = !ready ? c.stillAnswer : aiOff ? report.overall.codeOnly : standing(report, progress)
  const Row = ({ f }: { f: Finding }) => { const done = progress.fixed.includes(f.id), off = f.id in progress.aside
    return <li key={f.id} class={(f.needs ? 'joined' : '')}><button type="button" class={`row${f.id === state.selected ? ' on' : ''}${hover === f.id ? ' hover' : ''}${done || off ? ' quieter' : ''}`} aria-current={f.id === state.selected ? 'true' : undefined} onClick={() => select(f.id, true)} onMouseEnter={() => setHover(f.id)} onMouseLeave={() => setHover(null)}>
      <span class="row-name">{f.name}{done && <Tick />}</span><span class="row-label">{off ? n.asideRow : <>{labels[f.label]}<Under label={f.label} w={{ proven: 46, likely: 38, expert: 88 }[f.label]} /></>}</span></button></li> }
  return <div class="results">
    <div class="wrap head">
      <div class="file"><span>{report.fileName}</span><span>{c.pages(report.pages)}</span><button type="button" class="text-link" onClick={() => go('report')}>{c.save}</button>{!ready && <span class="still-checking" role="status"><i />{c.still}</span>}</div>
      <div class="head-words"><h1 key={headline(report, progress, who)}><Lines>{[headline(report, progress, who)]}</Lines></h1>
        <div class="answer"><h2>{c.question}</h2><p key={answer} class="fade-in">{answer}</p></div></div>
      <div class="head-list"><h2>{c.list}</h2><ul>{(all ? ser : ser.slice(0, 8)).map(f => Row({ f }))}{!ready && <li class="wait" aria-hidden="true"><i /></li>}</ul>{ser.length > 8 && !all && <button type="button" class="text-link" onClick={() => setAll(true)}>{c.rest}</button>}
        <p class="next-line">{fixed ? c.done(fixed, live.length, who) : live.length ? c.next : c.nextNone}</p></div>
    </div>
    <div class="stagebox"><Field kind="results" haze={live.length ? .42 * (1 - fixed / live.length) : 0} />
      <div class="wrap"><div class="panel" ref={panel}><Reader report={report} who={who} progress={progress} selected={state.selected} hover={hover} ready={ready} aiOff={aiOff} onSelect={id => select(id)} onHover={setHover} onFix={id => toggleFixed(report.paperId, id)} onAside={(id, w) => setAside(report.paperId, id, w)} onNext={() => step(1)} /></div></div></div>
    <div class="wrap below">
      <details class="minor"><summary><h2>{copy.minor.title}</h2><span>{min.length}</span><Chev /></summary><p class="lead">{copy.minor.text}</p><ul>{min.map((f, i) => <li style={{ animationDelay: `${i * 30}ms` }}><div><h3>{say(f.headline, who)}</h3><p>{f.explain}</p></div><Working f={f} state="done" /><button type="button" class="text-link" onClick={() => select(f.id, true)}>{copy.minor.show}</button></li>)}</ul></details>
      <div class="ledger">
        <section><h2>{copy.checked.title}</h2><div>{report.checked.map(k => <details><summary><span>{k.name}</span><span class="n">{k.summary}</span><Chev /></summary><ul>{k.items.map(x => <li>{x}</li>)}</ul></details>)}</div></section>
        <section class="gaps"><h2>{copy.unchecked.title}</h2><dl>{report.unchecked.map(u => <div><dt>{u.what}</dt><dd>{u.why}</dd></div>)}</dl></section>
      </div>
      <p class="caution">{c.foot}</p>
    </div>
    <p class="sr" aria-live="polite">{c.announce(live.length)}. {cur ? `${labels[cur.label]}. ${say(cur.headline, who)}` : ''}</p>
    <Count />
  </div>
}
/** Counts the sample's numbers when the report is opened without the checking screen. */
function Count() {
  const r = useRef<HTMLDivElement>(null), [need] = useState(() => !numbersInSample.n)
  useLayoutEffect(() => { if (r.current) numbersInSample.n = countNumbers(r.current) }, [])
  return need ? <div hidden ref={r}>{[1, 2, 3, 4].map(k => <SamplePage n={k} />)}</div> : null
}
