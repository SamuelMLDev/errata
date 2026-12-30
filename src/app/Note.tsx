import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Finding, Progress, Reader as Who, Report } from '../findings/types'
import { say } from '../findings/summary'
import { copy, labels, verdicts } from '../copy/copy'
import { wobble } from '../design/line'
import { Under } from '../design/Art'
import { still } from './motion'
interface Props {
  finding: Finding | null; report: Report; who: Who; progress: Progress; ready: boolean; aiOff: boolean; embedded: boolean; assemble: 'wait' | 'go' | 'done'; claims: boolean; climb: number; quick: boolean; hasNext: boolean
  onQuote(id: string): void; onFix(id: string): void; onAside(id: string, why: string | null): void; onNext(): void
}
const c = copy.note
export const Working = ({ f, state }: { f: Finding; state: string }) => f.working ? <p class={'working ' + state}><span class="sr">{f.working.map(t => t.t).join(' ')}</span><span aria-hidden="true">{f.working.map(t => <span class={t.kind} data-from={t.from}>{t.t}</span>)}</span></p> : null

export function Note(p: Props) {
  const f = p.finding, box = useRef<HTMLElement>(null), inner = useRef<HTMLDivElement>(null)
  const [asking, setAsking] = useState(false), [why, setWhy] = useState(''), [snap, setSnap] = useState<'away' | 'peek' | 'up'>('peek'), [near, setNear] = useState(false)
  useLayoutEffect(() => {
    setAsking(false); setWhy(''); const el = inner.current; if (!el) return
    el.parentElement!.scrollTop = 0; setSnap(s => (s === 'away' ? 'peek' : s))
    if (!still()) el.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.22,.8,.24,1)' })
  }, [f?.id, p.claims])
  // On a phone the note rises only while the paper is on screen.
  useEffect(() => {
    if (p.embedded) return; const host = box.current!.parentElement!
    const io = new IntersectionObserver(([e]) => setNear(e!.isIntersecting), { rootMargin: '-45% 0px -30% 0px' }); io.observe(host); return () => io.disconnect()
  }, [])
  const drag = useRef<{ y: number; base: number; moved: number } | null>(null)
  const down = (e: PointerEvent) => { const el = box.current!; drag.current = { y: e.clientY, base: new DOMMatrix(getComputedStyle(el).transform).m42, moved: 0 }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); el.classList.add('drag') }
  const move = (e: PointerEvent) => { const d = drag.current; if (!d) return; d.moved = e.clientY - d.y; box.current!.style.transform = `translateY(${Math.max(0, d.base + d.moved)}px)` }
  const up = () => { const d = drag.current; if (!d) return; drag.current = null; const el = box.current!; el.classList.remove('drag'); el.style.transform = ''
    if (Math.abs(d.moved) < 6) return
    const order = ['away', 'peek', 'up'] as const, i = order.indexOf(snap); setSnap(order[Math.max(0, Math.min(2, i + (d.moved < 0 ? 1 : -1)))]!) }
  if (!f) return <aside class="note" ref={box} aria-label={c.panel}><div class="note-scroll"><div ref={inner}><p class="note-headline">{copy.results.nothing(p.who)}</p></div></div></aside>

  const fixed = p.progress.fixed.includes(f.id), aside = f.id in p.progress.aside, v = f.verdict, claim = p.report.claims.find(k => k.id === v.claim)
  const known = p.ready && !p.aiOff
  return <aside class={`note ${p.embedded ? '' : 'is-sheet'} ${snap}${near ? ' near' : ''}`} ref={box} aria-label={c.panel} style={p.embedded ? undefined : { viewTransitionName: 'note' }}>
    {!p.embedded && <button type="button" class="note-grip" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={() => { if (!drag.current) setSnap(s => (s === 'up' ? 'peek' : 'up')) }} aria-expanded={snap === 'up'}><i /><span class="sr">{snap === 'up' ? c.down : c.up}</span></button>}
    <div class="note-scroll" tabIndex={-1}><div ref={inner}>
      <p class="note-label"><span class="lab"><b>{labels[f.label]}</b><Under label={f.label} w={{ proven: 53, likely: 42, expert: 103 }[f.label]} /></span>{known ? c.affects[f.affects](p.who) : ''}</p>
      <h2 class="note-headline">{say(f.headline, p.who)}</h2>
      {p.claims && f.chain && claim ? <Ladder f={f} claim={claim.text} climb={p.climb} quick={p.quick} /> : <Working f={f} state={p.assemble} />}
      {p.claims && !f.chain && <p class="no-claim">{c.noClaim}</p>}
      <p>{f.explain}</p>
      <h3>{c.stands}</h3>
      {!p.ready ? <p class="pending">{c.working}</p> : p.aiOff && f.affects !== 'minor' ? <p>{c.notWorked}</p>
        : p.aiOff ? <p>{say(v.why, p.who)}</p> : <p class="fade-in"><b>{v.value === 'no' && !v.firm ? c.mayNot : verdicts[v.value]}.</b> {say(v.why, p.who)}</p>}
      <h3>{c.innocent}</h3><p>{f.innocent}</p>
      <h3>{c.todo[p.who]}</h3><p>{say(f.action, p.who)}</p>
      {f.quotes.length > 0 && <h3>{c.quotes}</h3>}
      <ul class="quotes">{f.quotes.map(q => <li><button type="button" onClick={() => { if (innerWidth < 860) setSnap('peek'); p.onQuote(q.anchor) }}><q>{q.text}</q><span>{copy.results.whereNext(q.where, q.page)}</span></button></li>)}</ul>
    </div></div>
    <div class="note-do">
      {aside ? <><p>{c.asideDone}. {p.progress.aside[f.id] ? <q>{p.progress.aside[f.id]}</q> : c.kept}</p><button type="button" class="btn" onClick={() => p.onAside(f.id, null)}>{c.putBack}</button></>
        : asking ? <form onSubmit={e => { e.preventDefault(); p.onAside(f.id, why.trim()) }}><label for={'why' + f.id}>{c.reason}</label><input id={'why' + f.id} value={why} onInput={e => setWhy(e.currentTarget.value)} maxLength={200} autocomplete="off" /><div><button class="btn">{c.aside}</button><button type="button" class="quiet" onClick={() => setAsking(false)}>{c.cancel}</button></div></form>
          : <><button type="button" class="btn" onClick={() => p.onFix(f.id)}>{fixed ? c.undo : c.fix[p.who]}</button>{p.hasNext && <button type="button" class="btn line" onClick={p.onNext}>{c.next}</button>}<button type="button" class="quiet" onClick={() => setAsking(true)}>{c.not}</button></>}
    </div>
  </aside>
}
/** The claim, the result beneath it, and the problem at the foot. The line climbs. */
function Ladder({ f, claim, climb, quick }: { f: Finding; claim: string; climb: number; quick: boolean }) {
  const t = [claim, f.chain!.resultText, f.chain!.numberText]
  return <ol class={'ladder' + (quick ? ' quick' : '')}>{t.map((x, i) => <li class={climb >= 3 - i ? 'on' : ''}>
    <span class="rung">{c.ladder[i]}</span><span class="words">{x}{i === 0 && <b>{verdicts[f.verdict.value]}</b>}</span>
    {i < 2 && <svg viewBox="0 0 10 60" preserveAspectRatio="none" aria-hidden="true"><path pathLength={1} d={`M5 60${wobble(0, 60, 0, i + 5, 1.4).slice(1).replace(/^[^C]*/, '').replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, a: string, b: string) => `${5 + Number(b)} ${60 - Number(a)}`)}`} /></svg>}
  </li>)}</ol>
}
