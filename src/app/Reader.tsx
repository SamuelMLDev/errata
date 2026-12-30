/* The paper and the note beside it. Used on the results page and in the sample on the home page. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { Anchor, Finding, Progress, Reader as Who, Rect, Report } from '../findings/types'
import { active, claimVerdict, restsOnError, serious, minor } from '../findings/summary'
import { copy, labels, verdicts } from '../copy/copy'
import { PAGE, SamplePage } from '../sample/paper'
import { onward, route, toMargin, wobble } from '../design/line'
import { PenCaret, PenStrike, PenWord } from '../design/Art'
import { Note } from './Note'
import { scrollTo, still } from './motion'

export interface ReaderProps {
  report: Report; who: Who; progress: Progress; selected: string | null; hover: string | null; ready: boolean; aiOff: boolean; embedded?: boolean
  onSelect(id: string): void; onHover(id: string | null): void; onFix(id: string): void; onAside(id: string, why: string | null): void; onNext(): void
}
const STEP = PAGE.h + PAGE.gap
const seen = new Set<string>()
const union = (r: Rect[]): Rect => { const x = Math.min(...r.map(a => a.x)), y = Math.min(...r.map(a => a.y)); return { x, y, w: Math.max(...r.map(a => a.x + a.w)) - x, h: Math.max(...r.map(a => a.y + a.h)) - y } }
const lastOf = (a: Anchor) => a.rects[a.rects.length - 1]!
const small = () => innerWidth < 860

export function Reader(p: ReaderProps) {
  const { report, progress } = p
  const root = useRef<HTMLDivElement>(null), view = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null), frame = useRef<HTMLSpanElement>(null)
  const [geo, setGeo] = useState<Map<string, Anchor>>(new Map())
  const [fit, setFit] = useState({ s: 1, x: 0, margin: 25, w: 640 })
  const [phase, setPhase] = useState(0) // 0 nothing, 1 marked, 2 line drawing, 3 arrived
  const [quick, setQuick] = useState(false)
  const [followed, setFollowed] = useState(false)
  const [claimsMode, setClaimsMode] = useState(false)
  const [climb, setClimb] = useState(0) // in the claims view: 1 number, 2 result, 3 claim
  const [assemble, setAssemble] = useState<'wait' | 'go' | 'done'>('done')
  const timers = useRef<number[]>([]), flights = useRef<HTMLElement[]>([]), stopScroll = useRef(() => {}), rested = useRef(false)

  const maskId = p.embedded ? 'veil-sample' : 'veil'
  const live = active(report.findings, progress), all = report.findings
  const current = all.find(f => f.id === p.selected) ?? null

  // Positions of every quoted phrase, once the type has loaded.
  useLayoutEffect(() => {
    const measure = () => {
      const b = body.current; if (!b) return
      const o = b.getBoundingClientRect(), s = o.width / PAGE.w || 1, m = new Map<string, Anchor>()
      b.querySelectorAll<HTMLElement>('[data-a]').forEach(el => {
        const rects: Rect[] = []
        for (const r of el.getClientRects()) {
          const q = { x: (r.left - o.left) / s, y: (r.top - o.top) / s, w: r.width / s, h: r.height / s }, l = rects[rects.length - 1]
          if (l && Math.abs(l.y - q.y) < 5) { const right = Math.max(l.x + l.w, q.x + q.w); l.x = Math.min(l.x, q.x); l.w = right - l.x } else if (q.w > .5) rects.push(q)
        }
        if (rects.length) m.set(el.dataset.a!, { id: el.dataset.a!, page: Math.floor(rects[0]!.y / STEP) + 1, rects })
      })
      setGeo(m)
    }
    const size = () => {
      const v = view.current; if (!v) return
      const w = v.clientWidth, crop = w < 560 ? 37 : 0, s = Math.min(1.12, w / (PAGE.w - crop * 2))
      setFit({ s, x: crop ? -crop * s : (w - PAGE.w * s) / 2, margin: crop ? 10 : 25, w })
    }
    size(); measure()
    document.fonts.ready.then(measure)
    const ro = new ResizeObserver(size); ro.observe(view.current!); return () => ro.disconnect()
  }, [])

  // The part of the paper a visitor can actually see.
  const zone = () => {
    const v = view.current!.getBoundingClientRect(); let bottom = Math.min(innerHeight, v.bottom); const top = Math.max(v.top, 66)
    const n = root.current!.querySelector<HTMLElement>('.note.is-sheet'); if (n && small()) bottom = Math.min(bottom, innerHeight - 250)
    return { top: top - v.top, h: Math.max(160, bottom - top) }
  }
  const show = (rects: Rect[], ms = 460): number => {
    const v = view.current!, u = union(rects), z = zone(), y = u.y * fit.s - v.scrollTop, h = u.h * fit.s
    if (y > z.top + 34 && y + h < z.top + z.h - 40) return 0
    const want = h < z.h - 90 ? u.y * fit.s - z.top - (z.h - h) * .42 : rects[0]!.y * fit.s - z.top - z.h * .36
    const to = Math.max(0, Math.min(v.scrollHeight - v.clientHeight, want)); if (Math.abs(to - v.scrollTop) < 3) return 0
    stopScroll.current(); stopScroll.current = scrollTo(v, to, ms); return still() ? 0 : ms
  }
  const rectsOf = (ids: string[]) => ids.flatMap(i => geo.get(i)?.rects ?? [])
  const visible = (id: string) => { const r = geo.get(id)?.rects[0]; if (!r) return false; const z = zone(), y = r.y * fit.s - view.current!.scrollTop; return y > z.top && y < z.top + z.h }
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; flights.current.forEach(e => e.remove()); flights.current = []; stopScroll.current() }
  const at = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms)) }

  // Which place of a repeated mistake to show: the first one.
  const far = (f: Finding) => { const a = geo.get(f.marks[0]!), b = geo.get(f.evidence[f.evidence.length - 1]!); return !!a && !!b && a.page !== b.page }

  /** Copies of the numbers lift from the paper and settle into the working. */
  const fly = (f: Finding) => {
    const el = root.current?.querySelector('.working'); const b = body.current?.getBoundingClientRect()
    if (!el || !b) return setAssemble('done')
    const label = root.current!.querySelector('.go-proof.on')?.getBoundingClientRect(); let sent = 0
    el.querySelectorAll<HTMLElement>('[data-from]').forEach((t, i) => {
      const r = geo.get(t.dataset.from!)?.rects[0]; if (!r) return
      const to = t.getBoundingClientRect(), from = visible(t.dataset.from!) ? { left: b.left + r.x * fit.s, top: b.top + r.y * fit.s, height: r.h * fit.s } : label
      if (!from || to.bottom > innerHeight || to.top < 60) return
      const c = document.createElement('span'); c.className = 'flying'; c.textContent = t.textContent; c.setAttribute('aria-hidden', 'true')
      c.style.left = `${to.left}px`; c.style.top = `${to.top}px`; document.body.append(c); flights.current.push(c); sent++
      const k = Math.min(1, from.height / to.height)
      c.animate([{ transform: `translate(${from.left - to.left}px,${from.top - to.top}px) scale(${k})`, opacity: .2 }, { opacity: 1, offset: .15 }, { transform: 'none', opacity: 1 }], { duration: 600, delay: i * 50, easing: 'cubic-bezier(.22,.8,.24,1)', fill: 'both' })
    })
    setAssemble('go')
    at(sent ? 640 : 10, () => { flights.current.forEach(e => e.remove()); flights.current = []; setAssemble('done') })
    void f
  }

  const play = (f: Finding, claims: boolean) => {
    clear(); setFollowed(false); setClimb(0); setPhase(0)
    const first = !seen.has(f.id + (claims ? '+' : '') + (p.embedded ? 'e' : '')), calm = still(); seen.add(f.id + (claims ? '+' : '') + (p.embedded ? 'e' : ''))
    if (claims && f.chain) {
      setAssemble('done'); setQuick(!first)
      const { number, result } = f.chain, claim = report.claims.find(c => c.id === f.verdict.claim)
      if (calm || !claim) { setClimb(3); show(rectsOf([f.marks[0]!])); return }
      const d = show(rectsOf([number, result]), 480), k = first ? 1 : .4
      at(d * .7, () => setClimb(1))
      at(d * .7 + 420 * k, () => setClimb(2))
      at(d * .7 + 1250 * k, () => { setClimb(3); show(rectsOf([claim.anchor]), 1100 * k) })
      return
    }
    if (calm) { show(rectsOf([f.marks[0]!])); setQuick(true); setPhase(3); setAssemble('done'); return }
    setQuick(!first); setAssemble(first && f.working ? 'wait' : 'done')
    const d = show(far(f) ? rectsOf([f.marks[0]!]) : rectsOf([f.marks[0]!, ...f.evidence])) * .6
    if (!first) { at(d, () => setPhase(3)); return }
    at(d, () => setPhase(1)); at(d + 220, () => setPhase(2)); at(d + 860, () => setPhase(3)); at(d + 940, () => f.working && fly(f))
  }
  useEffect(() => {
    if (!geo.size || !current) return
    const start = () => play(current, claimsMode)
    if (rested.current || !p.embedded) { const w = rested.current ? 0 : 380; rested.current = true; const t = window.setTimeout(start, w); return () => { clearTimeout(t); clear() } }
    const io = new IntersectionObserver(([e]) => { if (e!.isIntersecting) { io.disconnect(); rested.current = true; start() } }, { threshold: .55 }); io.observe(root.current!)
    return () => { io.disconnect(); clear() }
  }, [p.selected, geo, claimsMode, fit.margin])
  useEffect(() => { if (!report.claims.length) setClaimsMode(false) }, [report.claims.length])

  const follow = () => { if (!current) return; setFollowed(true); show(rectsOf(current.evidence), 760) }
  const goTo = (id: string) => { if (current && geo.get(id)?.page !== geo.get(current.marks[0]!)?.page && current.evidence.includes(id)) setFollowed(true); show(rectsOf([id]), 560) }

  // The slim map.
  const H = STEP * report.pages
  const track = () => { const v = view.current, o = frame.current; if (!v || !o) return; const k = v.scrollTop / Math.max(1, v.scrollHeight - v.clientHeight), m = o.parentElement!, wide = m.clientWidth > m.clientHeight, size = v.clientHeight / v.scrollHeight
    if (wide) { o.style.width = `${size * 100}%`; o.style.height = '100%'; o.style.transform = `translateX(${k * (m.clientWidth * (1 - size))}px)` } else { o.style.height = `${size * 100}%`; o.style.width = '100%'; o.style.transform = `translateY(${k * (m.clientHeight * (1 - size))}px)` } }
  useEffect(track, [fit, geo])

  const pages = useMemo(() => Array.from({ length: report.pages }, (_, i) => i + 1), [report.pages])
  const line = useMemo(() => all.map((f, i) => {
    const a = geo.get(f.marks[0]!), b = geo.get(f.evidence[f.evidence.length - 1]!); if (!a || !b) return null
    const from = lastOf(a), to = b.rects[0]!
    if (a.page === b.page) return { f, main: route(from, to, PAGE.right, fit.margin, i + 3), rest: '', label: null }
    const y = from.y + from.h + (fit.margin < 20 ? 25 : 30), x = PAGE.right + (fit.margin < 20 ? 0 : 6)
    return { f, main: toMargin(from, PAGE.right + fit.margin, y, PAGE.right, fit.margin, i + 3), rest: onward(PAGE.right + fit.margin, y + (fit.margin < 20 ? 18 : 36), to, PAGE.right, fit.margin, i + 5), label: { x, y, page: b.page } }
  }), [geo, fit.margin, all])
  const chains = useMemo(() => all.map((f, i) => {
    const c = report.claims.find(k => k.id === f.verdict.claim); if (!f.chain || !c) return null
    const n = geo.get(f.chain.number), r = geo.get(f.chain.result), cl = geo.get(c.anchor); if (!n || !r || !cl) return null
    return { f, one: route(lastOf(n), r.rects[0]!, PAGE.right, fit.margin * .7, i + 9), two: route(lastOf(r), lastOf(cl), PAGE.right, fit.margin, i + 12) }
  }), [geo, fit.margin, all, report.claims])
  const threads = useMemo(() => report.claims.map((c, i) => { const a = geo.get(c.anchor), b = geo.get(c.result); return a && b ? route(lastOf(a), lastOf(b), PAGE.right, fit.margin * (.35 + i * .28), i + 21) : '' }), [geo, fit.margin, report.claims])
  const holes = useMemo(() => {
    const ids = report.claims.flatMap(c => [c.anchor, c.result]).concat(['t45', 'ci'], current?.marks ?? [])
    return rectsOf(ids).map(r => `M${r.x - 4} ${r.y - 4}v${r.h + 12}h${r.w + 8}v${-r.h - 12}z`).join('')
  }, [geo, report.claims, current])

  const lit = (f: Finding) => f.id === p.selected
  const ticks = live.flatMap(f => f.marks.map(m => ({ f, r: geo.get(m)?.rects[0] }))).filter((t): t is { f: Finding; r: Rect } => !!t.r)

  return <div class={'reader' + (p.embedded ? ' embedded' : '')} ref={root}>
    <div class="paper-side">
      <div class="paper-bar">
        <span class="paper-name">{copy.results.paper}</span>
        {report.claims.length > 0 && <label class="switch"><input type="checkbox" role="switch" checked={claimsMode} onChange={e => setClaimsMode(e.currentTarget.checked)} id={p.embedded ? 'claims-sample' : 'claims'} /><i aria-hidden="true" /><span>{copy.results.claimsSwitch}</span></label>}
      </div>
      <div class="paper-row">
        <div class="map">
          {pages.map(n => { const here = ticks.filter(t => Math.floor(t.r.y / STEP) + 1 === n); return <button type="button" class="map-page" aria-label={copy.results.mapPage(n, here.length)} onClick={e => {
            const b = e.currentTarget.getBoundingClientRect(), wide = b.width > b.height && b.width > 50, k = e.detail === 0 ? 0 : wide ? (e.clientX - b.left) / b.width : (e.clientY - b.top) / b.height
            const near = here.map(t => ({ t, d: Math.abs((t.r.y % STEP) / STEP - k) })).sort((a, z) => a.d - z.d)[0]
            if (near && (near.d < .16 || e.detail === 0)) { if (near.t.f.id === p.selected) show([near.t.r]); else p.onSelect(near.t.f.id) } else show([{ x: 0, y: (n - 1) * STEP + k * (PAGE.h - 40), w: 9, h: 20 }])
          }}>{here.map(t => <i class={(lit(t.f) ? 'on ' : '') + (progress.fixed.includes(t.f.id) ? 'fixed' : '')} style={{ '--k': `${((t.r.y % STEP) / STEP) * 100}%` }} />)}</button> })}
          <span class="map-view" ref={frame} />
        </div>
        <div class="paper-view" ref={view} onScroll={track} tabIndex={0} role="region" aria-label={copy.results.paper} style={p.embedded ? undefined : { viewTransitionName: 'paper' }}>
          <div class="paper-size" style={{ height: `${H * fit.s}px` }}>
            <div class={'paper-body' + (quick ? ' quick' : '') + (claimsMode ? ' claims' : '')} ref={body} style={{ width: `${PAGE.w}px`, height: `${H}px`, transform: `translateX(${fit.x}px) scale(${fit.s})`, '--s': fit.s }}>
              <div class="washes" aria-hidden="true">{all.map(f => <>
                {rectsOf(f.marks).map(r => <i class={!claimsMode && lit(f) && phase >= 1 ? 'on' : ''} style={{ left: `${r.x - 3}px`, top: `${r.y - 3}px`, width: `${r.w + 6}px`, height: `${r.h + 7}px` }} />)}
                {rectsOf(f.evidence).map(r => <i class={!claimsMode && lit(f) && (far(f) ? followed && phase >= 3 : phase >= 3) ? 'on' : ''} style={{ left: `${r.x - 5}px`, top: `${r.y - 3}px`, width: `${r.w + 10}px`, height: `${r.h + 7}px` }} />)}
                {claimsMode && f.chain && [f.chain.number, f.chain.result].map((id, k) => rectsOf([id]).map(r => <i class={lit(f) && climb > k ? 'on' : ''} style={{ left: `${r.x - 3}px`, top: `${r.y - 3}px`, width: `${r.w + 6}px`, height: `${r.h + 7}px` }} />))}
              </>)}</div>
              <div class="pages">{pages.map(n => <SamplePage n={n} />)}</div>
              <svg class="veil" viewBox={`0 0 ${PAGE.w} ${H}`} aria-hidden="true"><mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={PAGE.w} height={H}><rect width={PAGE.w} height={H} fill="#fff" /><path d={holes} fill="#000" /></mask><rect width={PAGE.w} height={H} mask={`url(#${maskId})`} /></svg>
              <svg class="over" viewBox={`0 0 ${PAGE.w} ${H}`} aria-hidden="true">
                <g class="threads">{threads.map(d => <path d={d} pathLength={1} />)}
                  {report.claims.map((c, i) => { const bad = restsOnError(c, live); return rectsOf([c.anchor]).map(r => bad
                    ? <><path class="claim-u" d={wobble(r.x, r.x + r.w * .56, r.y + r.h + 2, i + 2)} /><path class="claim-u" d={wobble(r.x + r.w * .56 + 7, r.x + r.w, r.y + r.h + 5.5, i + 4)} /></>
                    : <path class="claim-u" d={wobble(r.x, r.x + r.w, r.y + r.h + 2, i + 2)} />) })}</g>
                {live.map((f, i) => <g class={`mark-u ${f.label}${lit(f) ? ' on' : ''}${p.hover === f.id ? ' hover' : ''}`}>{rectsOf(f.marks).map((r, k) => <path d={wobble(r.x - 1, r.x + r.w + 1, r.y + r.h + 2, i * 3 + k + 1)} />)}</g>)}
                {line.map(l => l && <g class={'proof' + (!claimsMode && lit(l.f) && phase >= 2 ? ' on' : '')}><path pathLength={1} d={l.main} />{l.rest && <path pathLength={1} class={'rest' + (followed ? ' on' : '')} d={l.rest} />}</g>)}
                {chains.map(c => c && <g class={'climb' + (claimsMode && lit(c.f) ? '' : ' off')}><path pathLength={1} class={climb >= 2 ? 'on' : ''} d={c.one} /><path pathLength={1} class={'long' + (climb >= 3 ? ' on' : '')} d={c.two} /></g>)}
                {live.map((f, i) => { const on = progress.fixed.includes(f.id); return (f.replaces ?? f.marks).map((m, k) => { const r = geo.get(m)?.rects[0]; if (!r) return null
                  return f.correction ? <><PenStrike r={r} seed={i + k} on={on} /><PenWord text={f.correction} x={r.x + r.w / 2 - f.correction.length * 7 + 1} y={r.y - 21} on={on} delay={240} /></> : <PenCaret x={r.x + r.w + 4} y={r.y + r.h + 1} on={on} /> }) })}
              </svg>
              <div class="hits">
                {live.map(f => f.marks.flatMap(m => (geo.get(m)?.rects ?? []).map((r, k) => <button type="button" tabIndex={k ? -1 : 0} aria-label={copy.results.mark(labels[f.label], f.name)} aria-pressed={lit(f)} onClick={() => { if (lit(f)) show([r]); p.onSelect(f.id) }} onMouseEnter={() => p.onHover(f.id)} onMouseLeave={() => p.onHover(null)} onFocus={() => p.onHover(f.id)} onBlur={() => p.onHover(null)}
                  style={{ left: `${r.x - 4}px`, top: `${r.y - 5}px`, width: `${r.w + 8}px`, height: `${r.h + 12}px` }} />)))}
                {line.map(l => l?.label && <button type="button" class={'go-proof' + (!claimsMode && lit(l.f) && phase >= 3 && !followed ? ' on' : '')} tabIndex={lit(l.f) && !followed && !claimsMode ? 0 : -1} aria-hidden={!lit(l.f) || claimsMode} onClick={follow} style={{ left: `${l.label.x}px`, top: `${l.label.y}px` }}>{l.f.evidenceName},{' '}<br />page {l.label.page}</button>)}
              </div>
              <div class="claim-tags">{claimsMode && report.claims.map(c => { const r = geo.get(c.anchor)?.rects[0]; if (!r) return null; const v = claimVerdict(c, live), hot = current?.verdict.claim === c.id && climb >= 3
                return <span class={v + (hot ? ' hot' : '')} style={{ top: `${r.y - 1}px` }}>{verdicts[v]}</span> })}</div>
            </div>
          </div>
        </div>
      </div>
      {claimsMode && <p class="claims-hint">{copy.results.claimsHint}</p>}
    </div>
    <Note finding={current} report={report} who={p.who} progress={progress} ready={p.ready} aiOff={p.aiOff} embedded={!!p.embedded} assemble={assemble} claims={claimsMode} climb={climb} quick={quick}
      onQuote={goTo} onFix={p.onFix} onAside={p.onAside} onNext={p.onNext} hasNext={serious(live).length + minor(live).length > 1} />
  </div>
}
