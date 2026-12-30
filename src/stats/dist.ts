/* Distributions and formulas. Tested against known values in tests/stats.test.ts. */
const LG = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]
export function lgamma(x: number): number {
  if (x < .5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x)
  x -= 1; let a = .99999999999980993; const t = x + 7.5; LG.forEach((c, i) => { a += c / (x + i + 1) })
  return .5 * Math.log(2 * Math.PI) + (x + .5) * Math.log(t) - t + Math.log(a)
}
/** Regularised incomplete beta, by continued fraction. */
export function ibeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0; if (x >= 1) return 1
  const front = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log1p(-x))
  if (x > (a + 1) / (a + b + 2)) return 1 - ibeta(1 - x, b, a)
  const T = 1e-300; let c = 1, d = 1 - ((a + b) * x) / (a + 1); if (Math.abs(d) < T) d = T; d = 1 / d; let h = d
  for (let m = 1; m <= 400; m++) {
    for (const n of [(m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m)), (-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1))]) {
      d = 1 + n * d; if (Math.abs(d) < T) d = T; c = 1 + n / c; if (Math.abs(c) < T) c = T; d = 1 / d; h *= d * c
      if (Math.abs(d * c - 1) < 1e-14 && m > 1) { m = 1e9; break }
    }
  }
  return (front * h) / a
}
/** Upper regularised incomplete gamma. */
export function qgamma(a: number, x: number): number {
  if (x <= 0) return 1
  if (x < a + 1) { let s = 1 / a, t = s; for (let n = 1; n < 2000; n++) { t *= x / (a + n); s += t; if (t < s * 1e-16) break } return 1 - s * Math.exp(-x + a * Math.log(x) - lgamma(a)) }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d
  for (let i = 1; i < 2000; i++) { const n = -i * (i - a); b += 2; d = n * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + n / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const q = d * c; h *= q; if (Math.abs(q - 1) < 1e-15) break }
  return Math.exp(-x + a * Math.log(x) - lgamma(a)) * h
}
export const pT = (t: number, df: number) => ibeta(df / (df + t * t), df / 2, .5)
export const pF = (f: number, d1: number, d2: number) => (f <= 0 ? 1 : ibeta(d2 / (d2 + d1 * f), d2 / 2, d1 / 2))
export const pChi = (x: number, df: number) => qgamma(df / 2, x / 2)
export const pZ = (z: number) => qgamma(.5, (z * z) / 2)
export const rToT = (r: number, df: number) => (r * Math.sqrt(df)) / Math.sqrt(1 - r * r)
export const pR = (r: number, df: number) => (Math.abs(r) >= 1 ? 0 : pT(rToT(r, df), df))
export const pooledSD = (s1: number, n1: number, s2: number, n2: number) => Math.sqrt(((n1 - 1) * s1 * s1 + (n2 - 1) * s2 * s2) / (n1 + n2 - 2))
export const dFromT = (t: number, n1: number, n2: number) => t * Math.sqrt(1 / n1 + 1 / n2)
export const etaP = (f: number, d1: number, d2: number) => (f * d1) / (f * d1 + d2)
export const oddsRatio = (a: number, b: number, c: number, d: number) => (a * d) / (b * c)
export const riskRatio = (a: number, n1: number, c: number, n2: number) => a / n1 / (c / n2)
export const maxSD = (lo: number, hi: number, m: number, n: number) => Math.sqrt(((m - lo) * (hi - m) * n) / (n - 1))

/** A printed number: its text, value, and the range that rounds to it. */
export interface Num { s: string; v: number; dp: number; lo: number; hi: number }
export function num(s: string): Num {
  const t = s.replace(/[−–]/g, '-').replace(/,(?=\d{3}(\D|$))/g, '').replace(/^\+/, ''), v = Number(t), dp = (t.split('.')[1] ?? '').length, h = .5 * 10 ** -dp
  return { s, v, dp, lo: v - h, hi: v + h }
}
/** Could this exact value have been printed as p? Allows both ways of rounding an exact half. */
export const prints = (x: number, p: Num, slack = 1e-9) => x >= p.lo - slack && x <= p.hi + slack
export const overlaps = (lo: number, hi: number, p: Num) => hi >= p.lo - 1e-12 && lo <= p.hi + 1e-12
/** GRIM: which printed means are possible for whole numbers? */
export function grim(mean: Num, n: number): { ok: boolean; near: [number, number]; decides: boolean } {
  const f = Math.floor(mean.v * n + 1e-9); let ok = false
  for (let k = f - 1; k <= f + 2; k++) if (prints(k / n, mean)) ok = true
  return { ok, near: [f / n, (f + 1) / n], decides: n < 10 ** mean.dp }
}
/** How a journal prints a p-value. */
export function showP(p: number): string {
  if (p < .001) return '< .001'
  const d = p < .01 ? 4 : 3; return p.toFixed(d).replace(/^0/, '').replace(/^(\.\d\d\d*?)0+$/, (_, a: string) => (a.length < 3 ? a + '0' : a))
}
