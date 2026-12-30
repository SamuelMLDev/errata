import { useEffect, useRef, useState } from 'preact/hooks'
import { copy } from '../copy/copy'
import type { Reader as Who } from '../findings/types'
import { active, serious } from '../findings/summary'
import { Chev, Close, Field, Lines, PenStrike, PenWord, Under, Wordmark } from '../design/Art'
import { set, state, type UploadError } from '../store/store'
import { goSection, openSample } from './actions'
import { addFile, checkAnyway, forget, forgetAll, openPaper, samplePreview, startSample, warm } from './job'
import type { Report } from '../findings/types'
import type { PaperDoc } from '../pdf/open'
import { Reader } from './Reader'
import { SamplePage } from '../sample/paper'

const h = copy.home, e = copy.errors
const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

export function Home() {
  const [over, setOver] = useState(false), depth = useRef(0)
  useEffect(() => {
    const has = (x: DragEvent) => !!x.dataTransfer?.types.includes('Files')
    const inn = (x: DragEvent) => { warm(); if (!has(x)) return; x.preventDefault(); depth.current++; setOver(true) }
    const out = (x: DragEvent) => { if (!has(x)) return; if (--depth.current <= 0) { depth.current = 0; setOver(false) } }
    const hold = (x: DragEvent) => { if (has(x)) x.preventDefault() }
    const drop = (x: DragEvent) => { if (!has(x)) return; x.preventDefault(); depth.current = 0; setOver(false); const f = x.dataTransfer!.files[0]; if (f) void addFile(f) }
    addEventListener('dragenter', inn); addEventListener('dragleave', out); addEventListener('dragover', hold); addEventListener('drop', drop)
    return () => { removeEventListener('dragenter', inn); removeEventListener('dragleave', out); removeEventListener('dragover', hold); removeEventListener('drop', drop) }
  }, [])
  return <>
    <div class={'hero' + (state.papers.length ? ' has-papers' : '')} onPointerMove={warm} onPointerDown={warm} onFocusCapture={warm}>
      <Field kind="upload" />
      <div class="wrap">
        <div class="hero-words"><h1><Lines>{h.headline}</Lines></h1><p class="lede rise" style={{ animationDelay: '200ms' }}>{h.sub}</p></div>
        <div class="hero-more"><button type="button" class="text-link" onClick={() => void startSample()}>{h.sample}</button>{state.message && <p role="status" class="said">{state.message}</p>}</div>
        <Sheet over={over} />
      </div>
    </div>
    <Papers />
    <How />
    <section class="wrap what" id="what-we-check"><h2>{copy.what.title}</h2><dl>{copy.what.items.map(([a, b]) => <div><dt>{a}</dt><dd>{b}</dd></div>)}</dl></section>
    <Preview />
    <section class="wrap privacy" id="your-privacy"><h2>{copy.privacy.title}</h2><div class="two">{[copy.privacy.stays, copy.privacy.sent].map(([t, list]) => <div><h3>{t as string}</h3><ul>{(list as string[]).map(x => <li>{x}</li>)}</ul></div>)}<p>{copy.privacy.note} <button type="button" class="text-link inline" onClick={() => set({ settingsOpen: true })}>{h.change}</button></p></div></section>
    <section class="wrap questions" id="questions"><h2>{copy.questions.title}</h2><div>{copy.questions.items.map(([q, a]) => <details><summary>{q}<Chev /></summary><p>{a}</p></details>)}</div></section>
    <Foot />
  </>
}
function Sheet({ over }: { over: boolean }) {
  const err = state.error, name = state.returning ? undefined : 'paper'
  const pick = (ev: Event) => { const i = ev.currentTarget as HTMLInputElement, f = i.files?.[0]; i.value = ''; if (f) void addFile(f) }
  return <div class={'sheet' + (over ? ' over' : '') + (err ? ' failed' : '')} style={{ viewTransitionName: name }}>
    <input type="file" id="file" accept="application/pdf,.pdf" class="sr" onChange={pick} aria-describedby="limits" />
    <div class="sheet-in" key={err ?? 'ready'}>
      {err ? <Failure kind={err} /> : <>
        <p class="sheet-title">{over ? h.dropping : h.drop}</p>
        <label for="file" class="btn">{h.choose}</label>
        <p id="limits" class="limits">{h.limits}</p>
        <p class="private">{h.privacy} <button type="button" class="text-link inline" onClick={() => set({ settingsOpen: true })}>{h.change}</button></p>
        <fieldset><legend>{h.whose}</legend><div>{(['author', 'reviewer', 'skip'] as Who[]).map(k => <label class="choice"><input type="radio" name="whose" checked={state.reader === k} onChange={() => set({ reader: k })} /><span>{h.whoseOptions[k]}</span></label>)}</div></fieldset>
      </>}
    </div>
  </div>
}
export function Failure({ kind }: { kind: UploadError }) {
  const [t, b] = e[kind] as [string, string], soft = kind === 'language' || kind === 'notPaper'
  return <div role="alert"><p class="sheet-title">{t}</p><p class="why">{b}</p>
    {soft ? <button type="button" class="btn" onClick={checkAnyway}>{e.anyway}</button> : <label for="file" class="btn">{e.again}</label>}
    <button type="button" class="quiet" onClick={() => set({ error: null })}>{e.cancel}</button></div>
}
function Papers() {
  const [said, setSaid] = useState('')
  return <section class="wrap papers" id="your-papers"><h2>{copy.papers.title}</h2>
    {state.papers.length ? <div><ul>{state.papers.map(p => <li key={p.id}>
      <span class="mini" style={{ viewTransitionName: state.returning === p.id ? 'paper' : undefined }} aria-hidden="true"><i /><i /><i /><i /></span>
      <span class="p-title">{p.title}</span><span class="p-date">{day(p.date)}</span><span class="p-n">{p.serious ? copy.papers.problems(p.serious) : copy.papers.none}</span>
      <button type="button" class="text-link" aria-label={`${copy.papers.open} ${p.title}`} onClick={() => void openPaper(p.id)}>{copy.papers.open}</button>
      <button type="button" class="x" aria-label={`${copy.papers.remove} ${p.title}`} onClick={() => { forget(p.id); setSaid(copy.papers.removed(p.title)) }}><Close /></button></li>)}</ul>
      <p class="under-list">{copy.papers.kept} <button type="button" class="text-link inline" onClick={forgetAll}>{copy.papers.clear}</button></p></div>
      : <p class="none">{copy.papers.empty}</p>}
    <p class="sr" role="status">{said}</p></section>
}
function useSeen<T extends HTMLElement>(share = .5) { const r = useRef<T>(null), [on, set] = useState(false); useEffect(() => { const io = new IntersectionObserver(([x]) => { if (x!.isIntersecting) { set(true); io.disconnect() } }, { threshold: share }); io.observe(r.current!); return () => io.disconnect() }, []); return [r, on] as const }

function How() {
  const [r, on] = useSeen<HTMLDivElement>(), bits = [<Piece1 />, <Piece2 />, <Piece3 on={on} />]
  return <section class="wrap how" id="how-it-works"><h2>{copy.how.title}</h2>
    <div class={'how-row' + (on ? ' on' : '')} ref={r}>{copy.how.steps.map(([t, b], i) => <div class="how-step"><div class="how-pic" aria-hidden="true">{bits[i]}</div><h3>{t}</h3><p>{b}</p></div>)}</div></section>
}
const Piece1 = () => <div class="pic-page tilt"><div class="crop"><SamplePage n={1} /></div></div>
const Piece2 = () => <div class="pic-page"><div class="crop mid"><SamplePage n={3} /></div><i class="band" /><i class="tickmark" /></div>
const Piece3 = ({ on }: { on: boolean }) => <div class="pic-strip"><p class="q">After twelve weeks, <span>60%</span> of patients improved.<svg viewBox="0 0 60 50"><PenStrike r={{ x: 9, y: 22, w: 32, h: 20 }} seed={1} on={on} /><PenWord text="50%" x={7} y={-2} on={on} delay={1500} /></svg></p><p class="working done"><span><span>45</span><span class="op">÷</span><span>90</span><span class="op">=</span><span class="ans">0.50</span></span></p><p class="v"><b>Proven</b><Under label="proven" w={52} /></p></div>

/** The working sample. It keeps its own marks, separate from the full report. */
function Preview() {
  const [r, near] = useSeen<HTMLDivElement>(.01), [sel, setSel] = useState<string | null>(null), [hover, setHover] = useState<string | null>(null), [prog, setProg] = useState<{ fixed: string[]; aside: Record<string, string> }>({ fixed: [], aside: {} }), [got, setGot] = useState<{ report: Report; doc: PaperDoc } | null>(null), [bad, setBad] = useState(false)
  useEffect(() => { if (!near || got) return; let on = true; samplePreview().then(x => { if (!on) return x.doc.close(); setGot(x); const s = serious(x.report.findings); setSel((s[1] ?? s[0])?.id ?? null) }).catch(() => on && setBad(true)); return () => { on = false } }, [near])
  const rep = got?.report, list = rep ? serious(active(rep.findings, prog)) : [], total = Math.max(1, list.length)
  return <section class="preview" id="sample-preview" ref={r}><Field kind="results" haze={.3 * (1 - prog.fixed.length / total)} /><div class="wrap"><div class="preview-head"><h2>{copy.sample.title}</h2><p>{copy.sample.text}</p></div>
    <div class="panel">{!got && <p class="panel-wait">{bad ? copy.errors.trouble[0] : copy.opening}{!bad && <span class="loading" aria-hidden="true"><i /><i /><i /></span>}</p>}{got && rep && <Reader embedded report={rep} doc={got.doc} who="skip" progress={prog} selected={sel} hover={hover} ready aiOff={false} onSelect={setSel} onHover={setHover}
      onFix={id => setProg(p => ({ ...p, fixed: p.fixed.includes(id) ? p.fixed.filter(x => x !== id) : [...p.fixed, id] }))} onAside={(id, w) => setProg(p => { const a = { ...p.aside }; if (w === null) delete a[id]; else a[id] = w; return { ...p, aside: a } })}
      onNext={() => { const i = list.findIndex(f => f.id === sel); setSel(list[(i + 1) % list.length]?.id ?? sel) }} />}</div>
    <button type="button" class="btn light" onClick={openSample}>{copy.sample.open}</button></div></section>
}
export function Foot() {
  const n = copy.nav
  return <footer class="foot"><div class="wrap"><Wordmark /><nav aria-label="Footer"><button type="button" onClick={() => goSection('how-it-works')}>{n.how}</button><button type="button" onClick={openSample}>{n.sample}</button><button type="button" onClick={() => goSection('your-papers')}>{n.papers}</button><button type="button" onClick={() => goSection('your-privacy')}>{copy.privacy.title}</button><button type="button" onClick={() => goSection('questions')}>{copy.questions.title}</button><button type="button" onClick={() => set({ settingsOpen: true })}>{n.settings}</button></nav>
    <p>{copy.foot.line}</p></div></footer>
}
