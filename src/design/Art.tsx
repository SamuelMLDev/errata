import { useEffect, useRef } from 'preact/hooks'
import type { ComponentChildren } from 'preact'
import mark from './wordmark.json'
import grain from './img/grain.png'
import far from './img/hill-far.webp'
import mid from './img/hill-mid.webp'
import near from './img/hill-near.webp'
import { wobble, caret, strike } from './line'
import { write } from './pen'
import type { Label, Rect } from '../findings/types'
import { NAME } from '../config'

/** The wordmark. The second r carries a proofreader's caret. */
export function Wordmark({ draw }: { draw?: boolean }) {
  const r = mark.glyphs[2]!, cx = r.x + 15
  return <svg class={'wordmark' + (draw ? ' draw' : '')} viewBox={`0 0 ${mark.width} 98`} role="img" aria-label={NAME}>
    {mark.glyphs.map(g => <path d={g.d} />)}
    <path class="wm-caret" pathLength={1} d={`M${cx - 10} 94.5C${cx - 6} 90 ${cx - 2.4} 85.6 ${cx} 80.6C${cx + 2.6} 86 ${cx + 6} 90 ${cx + 11} 93.6`} />
  </svg>
}
/** The landscape behind everything. */
export function Field({ kind, haze = 0, light }: { kind: 'upload' | 'checking' | 'results' | 'strip'; haze?: number; light?: number }) {
  const box = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const b = box.current!, el = inner.current!
    el.style.setProperty('--at', `${-((performance.now() / 1000) % 120)}s`)
    const io = new IntersectionObserver(([e]) => b.classList.toggle('away', !e!.isIntersecting)); io.observe(b)
    const hide = () => b.classList.toggle('hidden-tab', document.hidden); document.addEventListener('visibilitychange', hide)
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0
    const step = () => { x += (tx - x) * .025; y += (ty - y) * .025; el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`; raf = Math.abs(tx - x) + Math.abs(ty - y) > .05 ? requestAnimationFrame(step) : 0 }
    const move = (e: PointerEvent) => {
      const c = document.documentElement.classList; if (e.pointerType !== 'mouse' || c.contains('still') || c.contains('low') || b.classList.contains('away')) return
      tx = (e.clientX / innerWidth - .5) * -12; ty = (e.clientY / innerHeight - .5) * -8; if (!raf) raf = requestAnimationFrame(step)
    }
    addEventListener('pointermove', move, { passive: true })
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', hide); removeEventListener('pointermove', move); cancelAnimationFrame(raf) }
  }, [])
  return <div class={'field f-' + kind} ref={box} aria-hidden="true">
    <div class="field-in" ref={inner}>
      <img class="hill far" src={far} alt="" /><img class="hill mid" src={mid} alt="" /><img class="hill near" src={near} alt="" />
      {light !== undefined && <i class="sun" style={{ transform: `translate3d(${-60 + light * 110}%,0,0)` }} />}
    </div>
    <i class="haze" style={{ opacity: haze }} />
    <i class="grain" style={{ backgroundImage: `url(${grain})` }} />
  </div>
}
/** A correction in red pen. Writes itself when `on`. */
export function PenWord({ text, x, y, scale = .92, on, delay = 0 }: { text: string; x: number; y: number; scale?: number; on: boolean; delay?: number }) {
  const { strokes } = write(text)
  return <g class={'pen' + (on ? ' on' : '')} transform={`translate(${x} ${y}) scale(${scale}) skewX(-7) rotate(-2)`}>
    {['halo', 'ink'].map(k => strokes.map(s => <path class={k} d={s.d} transform={`translate(${s.x} ${(s.i * 7) % 3 - 1})`} pathLength={1} style={{ transitionDelay: on ? `${delay + s.i * 95}ms` : '0ms' }} />))}
  </g>
}
export function PenStrike({ r, seed, on }: { r: Rect; seed: number; on: boolean }) { return <path class={'pen-line' + (on ? ' on' : '')} pathLength={1} d={strike(r, seed)} /> }
export function PenCaret({ x, y, on, k }: { x: number; y: number; on: boolean; k?: number }) { return <path class={'pen-line' + (on ? ' on' : '')} pathLength={1} d={caret(x, y, k)} /> }
/** The proofreader's marks, used where other sites use icons. */
export const Tick = () => <svg class="mk" viewBox="0 0 18 16" aria-hidden="true"><path pathLength={1} d="M2 9.2C3.6 10.6 4.9 12 6 13.8C8 8.6 11.4 4.6 16.4 1.8" /></svg>
export function Under({ label, w = 56 }: { label: Label; w?: number }) { return <svg class={'under ' + label} viewBox={`0 0 ${w} 6`} width={w} height={6} aria-hidden="true"><path d={wobble(1, w - 1, 3, w + label.length)} /></svg> }
export const Close = () => <svg class="ln" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3L13 13M13 3L3 13" /></svg>
export const Bars = () => <svg class="ln" viewBox="0 0 18 16" aria-hidden="true"><path d="M1 5H17M1 11H17" /></svg>
export const Chev = () => <svg class="ln chev" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 5L7 9.4L11 5" /></svg>
/** Figures that turn over digit by digit. */
export function Roll({ n }: { n: number }) {
  return <span class="roll"><span class="sr">{n}</span>{String(n).split('').map((d, i, a) => <span class="roll-d" aria-hidden="true" key={a.length - i}><span style={{ transform: `translateY(${-Number(d) * 10}%)` }}>{'0123456789'.split('').map(x => <i>{x}</i>)}</span></span>)}</span>
}
export const Lines = ({ children }: { children: ComponentChildren[] }) => <>{children.map((c, i) => <span class="rise" style={{ animationDelay: `${i * 90}ms` }}>{c}</span>)}</>
