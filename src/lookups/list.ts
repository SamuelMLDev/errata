/* The public list of retracted papers (Retraction Watch, published by Crossref), as short fingerprints of titles.
   References are compared with it on the visitor's device. A match is always confirmed against the live record. */
const words = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^\x00-\x7f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
function print(ws: string[]): number {
  let a = 2166136261, b = 5381; const s = ws.join(' ')
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = (Math.imul(b, 33) + c) >>> 0 }
  return a * 256 + ((b ^ (b >>> 11)) & 255)
}
const at = (d: Uint8Array, i: number) => (d[i * 5]! * 16777216 + d[i * 5 + 1]! * 65536 + d[i * 5 + 2]! * 256 + d[i * 5 + 3]!) * 256 + d[i * 5 + 4]!
const has = (d: Uint8Array, x: number) => { let lo = 0, hi = d.length / 5 - 1; while (lo <= hi) { const m = (lo + hi) >> 1, v = at(d, m); if (v === x) return true; if (v < x) lo = m + 1; else hi = m - 1 } return false }
/** Is the title of a listed paper in this reference? A long title is known by its first eight words. A short one has to fill a whole sentence, because short phrases are common. */
export function listed(d: Uint8Array, text: string): boolean {
  const w = words(text); for (let i = 0; i + 8 <= w.length; i++) if (has(d, print(w.slice(i, i + 8)))) return true
  return text.split(/[.?!]["”’]?\s+|["“”]|[.?!]$/).some(k => { const x = words(k); return x.length > 4 && x.length < 8 && has(d, print(x)) })
}
