/* Hand-drawn lines. Everything is a smooth curve through slightly uneven points. */
import type { Rect } from '../findings/types'
type P = [number, number]
const noise = (seed: number) => { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280) * 2 - 1 }
const r1 = (n: number) => Math.round(n * 10) / 10
export function curve(p: P[]): string {
  if (p.length < 2) return ''
  let d = `M${r1(p[0]![0])} ${r1(p[0]![1])}`
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] ?? p[i]!, b = p[i]!, c = p[i + 1]!, e = p[i + 2] ?? c, k = 6
    d += `C${r1(b[0] + (c[0] - a[0]) / k)} ${r1(b[1] + (c[1] - a[1]) / k)} ${r1(c[0] - (e[0] - b[0]) / k)} ${r1(c[1] - (e[1] - b[1]) / k)} ${r1(c[0])} ${r1(c[1])}`
  }
  return d
}
export function wobble(x1: number, x2: number, y: number, seed: number, amp = .7): string {
  const n = noise(seed), k = Math.max(2, Math.round(Math.abs(x2 - x1) / 26)); const p: P[] = []
  for (let i = 0; i <= k; i++) p.push([x1 + ((x2 - x1) * i) / k, y + n() * amp])
  return curve(p)
}
/** A strike-through with the slant of a quick pen. */
export const strike = (r: Rect, seed: number) => curve([[r.x - 4, r.y + r.h * .66], [r.x + r.w * .4, r.y + r.h * .5 + (seed % 2)], [r.x + r.w + 5, r.y + r.h * .34]])
export const caret = (x: number, y: number) => `M${r1(x - 5)} ${r1(y + 8)}C${r1(x - 3)} ${r1(y + 5)} ${r1(x - 1)} ${r1(y + 2)} ${r1(x)} ${r1(y - 1)}C${r1(x + 1.4)} ${r1(y + 2)} ${r1(x + 3)} ${r1(y + 5)} ${r1(x + 5.6)} ${r1(y + 7.4)}`
/** From the end of one marked phrase, out to the margin, and back in to another. Stays between lines of type. */
export function route(a: Rect, b: Rect, textRight: number, margin: number, seed: number): string {
  const n = noise(seed), ax = a.x + a.w, ay = a.y + a.h, by = b.y + b.h
  if (Math.abs(ay - by) < 6) { // same line: a shallow dip beneath the words
    const [l, r] = ax < b.x ? [ax, b.x] : [a.x, b.x + b.w]
    return curve([[l, ay + 3], [l + (r - l) * .3, ay + 7], [l + (r - l) * .7, ay + 7], [r, ay + 3]])
  }
  const p: P[] = [[ax + 1, ay + 2.6]]
  const run = (from: number, to: number, y: number) => { const k = Math.max(1, Math.round(Math.abs(to - from) / 46)); for (let i = 1; i <= k; i++) p.push([from + ((to - from) * i) / k, y + n() * .6]) }
  if (ax < textRight - 6) run(ax + 4, textRight, ay + 6)
  const s = Math.sign(by - ay), mx = textRight + margin, y0 = ay + 6 + s * 15, y1 = by + 6 - s * 15
  if (Math.abs(by - ay) > 40) {
    const k = Math.max(2, Math.round(Math.abs(y1 - y0) / 64))
    for (let i = 0; i <= k; i++) p.push([mx + n() * 1.7, y0 + ((y1 - y0) * i) / k])
  } else p.push([mx, (ay + by) / 2 + 6])
  p.push([textRight, by + 6])
  if (b.x + b.w < textRight - 8) run(textRight, b.x + b.w + 2, by + 5)
  p.push([b.x, by + 3])
  return curve(p)
}
/** From a phrase to a note in the margin of the same page. */
export function toMargin(a: Rect, x: number, y: number, textRight: number, margin: number, seed: number): string {
  const n = noise(seed), ax = a.x + a.w, ay = a.y + a.h; const p: P[] = [[ax + 1, ay + 2.6]]
  const k = Math.max(1, Math.round((textRight - ax) / 46)); if (ax < textRight - 6) for (let i = 1; i <= k; i++) p.push([ax + 4 + ((textRight - ax - 4) * i) / k, ay + 6 + n() * .6])
  p.push([textRight + margin * .8, ay + 12], [x, y]); return curve(p)
}
/** Continues down (or up) the margin to the proof on another page. */
export function onward(x: number, y: number, b: Rect, textRight: number, margin: number, seed: number): string {
  const n = noise(seed), by = b.y + b.h, s = Math.sign(by - y), mx = textRight + margin, y1 = by + 6 - s * 15; const p: P[] = [[x, y]]
  const k = Math.max(2, Math.round(Math.abs(y1 - y) / 80)); for (let i = 1; i <= k; i++) p.push([mx + n() * 1.8, y + ((y1 - y) * i) / k])
  p.push([textRight, by + 6]); if (b.x + b.w < textRight - 8) p.push([b.x + b.w + 2, by + 5]); p.push([b.x, by + 3]); return curve(p)
}
