import { state } from '../store/store'
const mq = matchMedia('(prefers-reduced-motion: reduce)')
export const still = () => state.settings.motion === 'on' || (state.settings.motion === 'device' && mq.matches)
export const onMotionChange = (f: () => void) => mq.addEventListener('change', f)
/** cubic-bezier(.22,.8,.24,1), close enough for scrolling */
const settle = (t: number) => 1 - Math.pow(1 - t, 3.4)
const tokens = new WeakMap<object, number>()
/** Smooth scrolling that starts from where things are, and gives way to the visitor. */
export function scrollTo(el: HTMLElement | Window, top: number, ms: number): () => void {
  const get = () => (el instanceof Window ? el.scrollY : el.scrollTop), put = (y: number) => (el instanceof Window ? el.scrollTo(0, y) : (el.scrollTop = y))
  if (still() || ms <= 0) { put(top); return () => {} }
  const from = get(), t0 = performance.now(), me = (tokens.get(el) ?? 0) + 1; tokens.set(el, me); let on = true
  const stop = () => { on = false; for (const e of EV) removeEventListener(e, stop, true) }
  const EV = ['wheel', 'touchstart'] as const
  for (const e of EV) addEventListener(e, stop, { capture: true, passive: true })
  const step = (t: number) => { if (!on || me !== tokens.get(el)) return; const k = Math.min(1, (t - t0) / ms); put(from + (top - from) * settle(k)); k < 1 ? requestAnimationFrame(step) : stop() }
  requestAnimationFrame(step); return stop
}
interface VT { ready: Promise<void>; finished: Promise<void>; skipTransition(): void }
let current: VT | null = null, pending: (() => void) | null = null
/** Moves between screens. The paper, the note and the background carry through. */
export function transition(change: () => void, kind = 'move') {
  const root = document.documentElement, d = document as Document & { startViewTransition?: (f: () => void) => VT }
  // One movement at a time. If another change arrives while the page is still moving, finish at once and just make the change.
  // Starting a second transition on top of a stopped one can crash Safari.
  if (current) { const old = current; current = null; delete root.dataset.move; pending?.(); old.skipTransition(); change(); return }
  // Safari on a phone can run out of memory while moving a whole page, so there the new page simply fades in.
  const small = innerWidth < 760 && 'GestureEvent' in window || (innerWidth < 760 && /AppleWebKit/.test(navigator.userAgent) && !/Chrom|Android/.test(navigator.userAgent))
  if (!d.startViewTransition || document.hidden || small) {
    change(); if (!still()) document.getElementById('page')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' }); return
  }
  root.dataset.move = kind
  let ran = false; const once = () => { if (!ran) { ran = true; pending = null; change() } }; pending = once
  const v = d.startViewTransition(once); current = v
  v.ready.catch(() => {})
  v.finished.catch(() => {}).finally(() => { if (current === v) { current = null; delete root.dataset.move } })
}
/** Turns off the slow background drift if the device is struggling. */
export function watchFrames() {
  let n = 0; const t0 = performance.now()
  const tick = (t: number) => { n++; if (t - t0 < 3000) requestAnimationFrame(tick); else if (!document.hidden && n / 3 < 40) document.documentElement.classList.add('low') }
  setTimeout(() => requestAnimationFrame(tick), 0)
}
