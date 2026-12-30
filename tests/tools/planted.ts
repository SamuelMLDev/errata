/* Changes one number at a time in sound papers, and counts how many changes are caught. */
import { readFileSync } from 'node:fs'
import { pagesOf } from './load'
import { readPaper } from '../../src/pdf/layout'
import { runNumbers } from '../../src/checks/numbers'
import type { PageIn } from '../../src/pdf/types'
const root = '/home/claude/src/PeterMR_openVirus/', set = Object.values(JSON.parse(readFileSync('/home/claude/src/split.json', 'utf8'))).flat() as { k: string; p: string }[]
let seed = 11; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280); const tally: Record<string, [number, number]> = {}, missed: string[] = []
const kinds: { name: string; r: RegExp; f(m: RegExpMatchArray): string | null }[] = [
  { name: 'a percentage beside its count', r: /(\d+)\s?\/\s?(\d+)\s?\((\d+(?:\.\d+)?)\s?%\)/, f: m => { const p = Number(m[3]), ok = Math.abs((100 * Number(m[1])) / Number(m[2]) - p) < .6 && Number(m[2]) > 9; if (!ok) return null; const q = p > 50 ? p - 7 - Math.round(rnd() * 9) : p + 7 + Math.round(rnd() * 9); return m[0].replace(m[3]!, q.toFixed(m[3]!.split('.')[1]?.length ?? 0)) } },
  { name: 'a count beside its percentage', r: /(\d+)\s?\/\s?(\d+)\s?\((\d+(?:\.\d+)?)\s?%\)/, f: m => { const x = Number(m[1]), n = Number(m[2]); if (Math.abs((100 * x) / n - Number(m[3])) > .6 || n < 20) return null; const y = Math.min(n, Math.max(1, x + (rnd() > .5 && x > n * .15 ? -1 : 1) * Math.ceil(n * .08))); return y === x ? null : m[0].replace(String(x), String(y)) } },
  { name: 'a result beside its 95% interval', r: /(\d+\.\d+)\s?[(,;\[]\s?95\s?%\s?CI[\s,:=]*(\d+\.\d+)\s?(?:-|–|to|,)\s?(\d+\.\d+)/, f: m => { const [e, l, h] = [Number(m[1]), Number(m[2]), Number(m[3])]; if (!(l <= e && e <= h)) return null; const d = m[1]!.split('.')[1]!.length, w = h - l; return m[0].replace(m[1]!, (h + w * (.2 + rnd() * .5)).toFixed(d)) } },
]
for (const o of set) { let pages: PageIn[]; try { pages = await pagesOf(root + o.p) } catch { continue } const base = new Set(runNumbers(readPaper(pages)).found.map(f => f.headline && JSON.stringify(f.headline)))
  for (const k of kinds) { const spots: [number, number, RegExpMatchArray][] = []; pages.forEach((p, i) => p.items.forEach((it, j) => { const m = it.s.match(k.r); if (m) spots.push([i, j, m]) })); if (!spots.length) continue
    const [i, j, m] = spots[Math.floor(rnd() * spots.length)]!, now = k.f(m); if (!now) continue; const copy = pages.map((p, a) => (a === i ? { ...p, items: p.items.map((t, b) => (b === j ? { ...t, s: t.s.replace(m[0], now) } : t)) } : p)); const hit = runNumbers(readPaper(copy)).found.some(f => !base.has(JSON.stringify(f.headline))); const t = (tally[k.name] ??= [0, 0]); t[1]++; if (hit) t[0]++; else missed.push(`${o.k} ${m[0]} => ${now} :: ${pages[i]!.items[j]!.s.slice(0, 100)}`) } }
console.log(tally); console.log(missed.slice(0, 24).join('\n'))
