/* Shows the work as it happens. Every row and figure comes from the job itself. */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { copy, plural } from '../copy/copy'
import { Field, Roll, Tick } from '../design/Art'
import { state } from '../store/store'
import { go } from './actions'
const c = copy.checking
export function Checking() {
  const j = state.job, stack = useRef<HTMLDivElement>(null), hosts = useRef<[HTMLDivElement | null, HTMLDivElement | null]>([null, null]), [ratio, setRatio] = useState(1.294), [face, setFace] = useState(0), [band, setBand] = useState(0), busy = useRef(false), shown = useRef(0)
  const spot = j?.spots[0], want = j?.calculations !== null && spot ? spot.page : Math.max(1, j?.read ?? 1)
  // The page on show follows the reading, as fast as pages can be drawn.
  useEffect(() => {
    if (!j?.doc || busy.current || shown.current === want) return; busy.current = true; const next = shown.current ? 1 - face : 0, host = hosts.current[next]!
    void j.doc.doc.getPage(want).then(p => { const v = p.getViewport({ scale: 1 }); setRatio(v.height / v.width) }).catch(() => {})
    j.doc.draw(want, host, stack.current?.clientWidth ?? 470, true).catch(() => {}).then(() => { shown.current = want; setFace(next); setBand(b => b + 1); setTimeout(() => { busy.current = false; setFace(f => f) ; tick(x => x + 1) }, 650) })
  })
  const [, tick] = useState(0), [w, setW] = useState(470); useLayoutEffect(() => { const el = stack.current!, f = () => setW(el.clientWidth); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect() }, [])
  if (!j) return null
  const step = !j.pages || j.read < j.pages ? 0 : j.numbers === null ? 1 : j.calculations === null ? 2 : j.again ? 5 : 3
  const rows: { k: string; t: preact.ComponentChildren; done: boolean; now: boolean }[] = [
    { k: 'read', t: !j.pages ? c.opening : <>{step > 0 ? c.read : c.reading} {plural(j.pages, 'page')}</>, done: step > 0, now: step === 0 },
    { k: 'nums', t: j.numbers !== null ? <>{c.found} <Roll n={j.numbers} /> {c.numbers}</> : c.finding, done: j.numbers !== null, now: step === 1 },
    { k: 'math', t: j.calculations !== null ? `${c.mathDone[0]} ${j.calculations} ${c.mathDone[1]}` : c.math, done: j.calculations !== null, now: step === 2 },
    ...(j.settings.ai ? [{ k: 'claims', t: j.claims ? c.claimsDone(j.claims) : c.claims, done: j.claims !== null, now: step === 3 && j.claims === null }] : []),
    ...(j.settings.lookups ? [{ k: 'refs', t: j.refs !== null ? c.refsN(j.refs) : c.refs, done: j.again, now: step === 3 && j.refs !== null }] : []),
    { k: 'again', t: c.again, done: false, now: j.again }]
  return <div class="checking"><Field kind="checking" light={Math.min(1, (step + (j.pages ? j.read / j.pages : 0)) / 5)} />
    <div class="wrap">
      <div class="check-list"><h1 class="sr">{c.title}</h1><ol aria-live="polite">{rows.map(r => <li class={r.done ? 'done' : r.now ? 'now' : 'later'} key={r.k}><span>{r.t}</span>{r.done && <Tick />}</li>)}</ol>
        <p class="so-far">{j.spots.length ? c.soFar(j.spots.length) : '\u00a0'}</p><button type="button" class="btn line" onClick={() => go('home', { message: c.stopped, job: null })}>{c.stop}</button></div>
      <div class="stack" ref={stack} style={{ height: `${w * ratio}px`, viewTransitionName: 'paper' }} aria-hidden="true">{[0, 1].map(i => <div class={'stack-page' + (face === i ? ' on' : '')}><div ref={el => { hosts.current[i as 0 | 1] = el }} /></div>)}
        {step === 0 && band > 0 && <i class="band" key={band} />}
        {j.spots.filter(s => s.page === shown.current).map(s => <svg class="spot" viewBox="0 0 18 16" style={{ left: `${(s.x / 640) * 100}%`, top: `${(s.y / (640 * ratio)) * 100}%` }}><path pathLength={1} d="M2 9.2C3.6 10.6 4.9 12 6 13.8C8 8.6 11.4 4.6 16.4 1.8" /></svg>)}</div>
    </div></div>
}
