/* PART A ONLY: plays the sample through at a natural pace. Part B drives the same rows from real progress. */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { copy, plural } from '../copy/copy'
import { Field, Roll, Tick } from '../design/Art'
import { countNumbers, PAGE, REF_COUNT, SamplePage } from '../sample/paper'
import { CALCS } from '../sample/report'
import { state } from '../store/store'
import { go, numbersInSample, rememberSample } from './actions'
import { still } from './motion'
const c = copy.checking
const FOUND = [['abs60', 1], ['n347', 2], ['n94', 2], ['p03', 3]] as const
export function Checking() {
  const stack = useRef<HTMLDivElement>(null), [page, setPage] = useState(1), [band, setBand] = useState(0), [step, setStep] = useState(0), [found, setFound] = useState(0), [spots, setSpots] = useState<Record<string, { x: number; y: number }>>({}), [nums, setNums] = useState(0), [scale, setScale] = useState(.7)
  useLayoutEffect(() => {
    const el = stack.current!, fit = () => { const s = el.clientWidth / PAGE.w; setScale(s) }; fit(); const ro = new ResizeObserver(fit); ro.observe(el)
    document.fonts.ready.then(() => {
      const m: typeof spots = {}; el.querySelectorAll<HTMLElement>('.stack-page').forEach(pg => { const o = pg.getBoundingClientRect(); FOUND.forEach(([id]) => { const t = pg.querySelector(`[data-a="${id}"]`)?.getBoundingClientRect(); if (t) m[id] = { x: ((t.right - o.left) / o.width) * 100, y: ((t.bottom - o.top) / o.height) * 100 } }) }); setSpots(m)
      numbersInSample.n = countNumbers(el)
    }); return () => ro.disconnect()
  }, [])
  useEffect(() => {
    let off = false; const wait = (ms: number) => new Promise<void>(r => setTimeout(r, still() ? ms * .5 : ms))
    void (async () => {
      await wait(700)
      for (let n = 1; n <= 4; n++) { if (off) return; setPage(n); setBand(n); await wait(620) }
      if (off) return; setStep(1); await wait(80); setNums(numbersInSample.n); await wait(620)
      if (off) return; setStep(2); await wait(260)
      for (let i = 0; i < FOUND.length; i++) { if (off) return; setPage(FOUND[i]![1]); await wait(i ? 170 : 240); setFound(i + 1); await wait(330) }
      if (off) return; setStep(3); setPage(1); await wait(700)
      if (off) return; rememberSample(); go('results', { selected: 'share', claimsReady: !state.settings.ai })
    })()
    return () => { off = true }
  }, [])
  const rows: [string, preact.ComponentChildren, number][] = [
    ['read', step > 0 ? c.reading(4)[2] + ' ' + plural(4, 'page') : <>{c.reading(4)[0]} {plural(4, 'page')}</>, 0], ['nums', step >= 1 ? <>{c.found} <Roll n={nums} /> {c.numbers}</> : c.finding, 1],
    ['math', step > 2 ? `${c.mathDone[0]} ${CALCS} ${c.mathDone[1]}` : c.math, 2], ...(state.settings.ai ? [['claims', c.claims(3), 3] as [string, string, number]] : []), ...(state.settings.lookups ? [['refs', c.refs(REF_COUNT), 4] as [string, string, number]] : []), ['again', c.again, 5]]
  return <div class="checking"><Field kind="checking" light={Math.min(1, (step + page / 4) / 4)} />
    <div class="wrap">
      <div class="check-list"><h1 class="sr">{c.title}</h1><ol aria-live="polite">{rows.map(([k, t, i]) => <li class={step > i ? 'done' : step === i ? 'now' : 'later'} key={k}><span>{t}</span>{step > i && <Tick />}</li>)}</ol>
        <p class="so-far">{found ? c.soFar(found) : '\u00a0'}</p><button type="button" class="btn line" onClick={() => go('home', { message: c.stopped })}>{c.stop}</button></div>
      <div class="stack" ref={stack} style={{ height: `${PAGE.h * scale}px`, viewTransitionName: 'paper' }} aria-hidden="true">{[1, 2, 3, 4].map(n => <div class={'stack-page' + (n === page ? ' on' : '')}><div style={{ transform: `scale(${scale})` }}><SamplePage n={n} /></div>
        {band === n && step === 0 && <i class="band" />}
        {FOUND.slice(0, found).filter(f => f[1] === n).map(([id]) => spots[id] && <svg class="spot" viewBox="0 0 18 16" style={{ left: `${spots[id].x}%`, top: `${spots[id].y}%` }}><path pathLength={1} d="M2 9.2C3.6 10.6 4.9 12 6 13.8C8 8.6 11.4 4.6 16.4 1.8" /></svg>)}</div>)}</div>
    </div></div>
}
