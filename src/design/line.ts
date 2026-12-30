/* Hand-drawn lines. Everything is a smooth curve through slightly uneven points. */
import type { Anchor, PageSize, Rect } from '../findings/types'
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
export const caret = (x: number, y: number, k = 1) => `M${r1(x - 5 * k)} ${r1(y + 8 * k)}C${r1(x - 3 * k)} ${r1(y + 5 * k)} ${r1(x - k)} ${r1(y + 2 * k)} ${r1(x)} ${r1(y - k)}C${r1(x + 1.4 * k)} ${r1(y + 2 * k)} ${r1(x + 3 * k)} ${r1(y + 5 * k)} ${r1(x + 5.6 * k)} ${r1(y + 7.4 * k)}`

export interface Wire { main: string; rest: string; label: { x: number; y: number; side: 'l' | 'r' } | null }
const last = (a: Anchor) => a.rects[a.rects.length - 1]!
/** Joins two marked phrases without crossing any type: along the space between lines, down a margin or between the columns,
    and, when the second is on another page, across in the gap between pages. */
export function wire(a: Anchor, b: Anchor, pages: PageSize[], inset: number, seed: number, split = false): Wire {
  const n = noise(seed), p: P[] = [], A = last(a), B = b.rects[0]!, ga = Math.min(a.gap, 6), gb = Math.min(b.gap, 6), ay = A.y + A.h, by = B.y + B.h, tiny = Math.min(2.6, ga * .8)
  if (a.page === b.page && Math.abs(ay - by) < 4 && (a.side === b.side || a.side === 'both' || b.side === 'both')) { const [l, r] = A.x + A.w <= B.x ? [A.x + A.w, B.x] : [B.x, A.x + A.w]; return { main: curve([[l, ay + tiny], [l + (r - l) * .3, ay + ga + .8], [l + (r - l) * .7, ay + ga + .8], [r, ay + tiny]]), rest: '', label: null } }
  const pa = pages[a.page - 1]!, pb = pages[b.page - 1]!, same = a.page === b.page, off = (pg: PageSize, s: 'l' | 'r') => Math.min(inset, (s === 'l' ? pg.left : 640 - pg.right) * .48)
  const between = same && a.side !== b.side && a.side !== 'both' && b.side !== 'both' && pa.mid !== null, sa: 'l' | 'r' = a.side === 'both' ? (b.side === 'both' ? 'r' : b.side) : a.side, sb: 'l' | 'r' = b.side === 'both' ? sa : b.side
  const outA: 'l' | 'r' = between ? (a.side === 'l' ? 'r' : 'l') : sa, inB: 'l' | 'r' = between ? (b.side === 'l' ? 'r' : 'l') : same ? sa : sb, xa = between ? pa.mid! : sa === 'r' ? pa.right + off(pa, 'r') : pa.left - off(pa, 'l'), xb = between ? pa.mid! : same ? xa : sb === 'r' ? pb.right + off(pb, 'r') : pb.left - off(pb, 'l')
  const run = (from: number, to: number, y: number) => { const k = Math.max(1, Math.round(Math.abs(to - from) / 46)); for (let i = 1; i <= k; i++) p.push([from + ((to - from) * i) / k, y + n() * Math.min(.6, ga * .22)]) }
  const down = (x: number, y0: number, y1: number) => { if (Math.abs(y1 - y0) < 14) { p.push([x, (y0 + y1) / 2]); return } const k = Math.max(2, Math.round(Math.abs(y1 - y0) / 64)); for (let i = 0; i <= k; i++) p.push([x + n() * 1.6, y0 + ((y1 - y0) * i) / k]) }
  const ra = outA === 'r' ? a.r : a.l, startX = outA === 'r' ? A.x + A.w + 1 : A.x - 1, dir = outA === 'r' ? 1 : -1; p.push([startX, ay + tiny]); if ((ra - startX) * dir > 8) run(startX + 4 * dir, ra, ay + ga)
  const s = Math.sign(same ? by - ay : b.page - a.page) || 1, cx = 15, enter = (y0: number) => { const t = Math.sign(by - y0) || 1; down(xb, y0, by + gb - t * cx); const rb = inB === 'r' ? b.r : b.l; p.push([rb, by + gb]); const near = inB === 'r' ? B.x + B.w : B.x; if (Math.abs(rb - near) > 8) run(rb, near + (inB === 'r' ? 2 : -2), by + gb); p.push([inB === 'r' ? B.x : B.x + B.w, by + Math.min(3, gb)]) }
  if (same) { enter(ay + ga + s * cx); return { main: curve(p), rest: '', label: null } }
  const gap = s > 0 ? pb.top - 5 : pb.top + pb.h + 5, y0 = ay + ga + s * cx, labelY = ay + ga + 24, cut: P[] = []
  if (split) { p.push([xa - dir * 3, ay + ga + 7], [xa, labelY - 2]); cut.push(...p.splice(0)); p.push([xa, s > 0 ? labelY + 34 : ay + ga - cx]) }
  down(xa, split && s > 0 ? labelY + 36 : y0, gap - s * 12); if (Math.abs(xa - xb) > 6) { p.push([xa + Math.sign(xb - xa) * 12, gap]); run(xa + Math.sign(xb - xa) * 12, xb - Math.sign(xb - xa) * 12, gap) } enter(gap + s * 12)
  return split ? { main: curve(cut), rest: curve(p), label: { x: xa, y: labelY, side: sa } } : { main: curve(p), rest: '', label: null }
}
