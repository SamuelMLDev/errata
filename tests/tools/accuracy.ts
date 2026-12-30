/* Compares numbers read from each PDF with the publisher's own structured text (JATS XML). */
import { readFileSync } from 'node:fs'
import { load } from './load'
const root = process.env.CORPUS ?? '/home/claude/src/PeterMR_openVirus/', split = JSON.parse(readFileSync('/home/claude/src/split.json', 'utf8')), set = split[process.argv[2] ?? 'dev'] as { k: string; p: string; x: string }[], n = Number(process.argv[3] ?? 40)
const dec = (s: string) => s.replace(/<(sup|sub)\b[^>]*>/g, '^').replace(/<[^>]+>/g, '').replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const plain = (s: string) => s.replace(/[−–‐‑]/g, '-').replace(/[·]/g, '.').replace(/[\s\u2009\u202f]+/g, ' ')
const norm = (s: string) => plain(dec(s))
/** Each number, with the text just before it, so a number in the wrong place counts as an error. Citations are left out. */
const keys = (t: string) => { const u = t.replace(/\[[\d,\s-]+\]|\^[\d,-]+/g, ''); return [...u.matchAll(/(?<![\w.^,\/-])-?\d+(?:[.,]\d+)*%?(?![\w])/g)].map(m => u.slice(Math.max(0, m.index - 16), m.index).replace(/[^A-Za-z0-9.%=<>]/g, '').slice(-5) + '|' + m[0]) }
let T = [0, 0], C = [0, 0]; const worst: [number, string, number][] = []
for (const o of set.slice(0, n)) {
  const xml = readFileSync(root + o.x, 'utf8'); let P; try { P = await load(root + o.p) } catch (e) { console.log(o.k, 'failed', String(e).slice(0, 80)); continue }
  const body = xml.match(/<body[\s\S]*<\/body>/)?.[0] ?? '', noT = body.replace(/<table-wrap[\s\S]*?<\/table-wrap>/g, ' ').replace(/<fig[ >][\s\S]*?<\/fig>/g, ' ').replace(/<xref[\s\S]*?<\/xref>/g, ' ')
  const have = new Set(keys(plain(P.text)))
  const prose = noT.replace(/<\/(p|title)>/g, '\u0001').split('\u0001').flatMap(p => keys(norm(p))); const miss = prose.filter(x => !have.has(x)), hit = prose.length - miss.length; if (process.argv[4] === o.k) console.log(miss.slice(0, 50).join('\n'))
  T = [T[0]! + hit, T[1]! + prose.length]
  let ch = 0, cn = 0
  for (const tw of body.match(/<table-wrap[\s\S]*?<\/table-wrap>/g) ?? []) { const rows = (tw.match(/<tr[\s\S]*?<\/tr>/g) ?? []).map(r => (r.match(/<t[dh][\s\S]*?<\/t[dh]>|<t[dh][^>]*\/>/g) ?? []).map(c => norm(c).replace(/\^.*$/, '').replace(/\s/g, '').replace(/[*†‡§a-z]+$/, '')).filter(c => /\d/.test(c) && c.length < 40)).filter(r => r.length > 1)
    const mine = P.tables.flatMap(t => t.rows).map(r => r.cells.map(c => plain(c.text).replace(/\^.*$/, '').replace(/\s/g, '').replace(/[*†‡§a-z]+$/, '')))
    for (const r of rows) { cn += r.length; const best = Math.max(0, ...mine.map(m => { let i = 0, k = 0; for (const c of r) { const j = m.indexOf(c, i); if (j >= 0) { k++; i = j + 1 } } return k })); ch += best } }
  C = [C[0]! + ch, C[1]! + cn]; worst.push([hit / Math.max(1, prose.length), o.k, cn ? ch / cn : 1])
}
console.log(`running text ${T[0]}/${T[1]} = ${(100 * T[0]! / T[1]!).toFixed(2)}%   table cells ${C[0]}/${C[1]} = ${(100 * C[0]! / C[1]!).toFixed(2)}%`)
console.log('lowest', worst.sort((a, b) => a[0] - b[0]).slice(0, 8).map(w => `${w[1]} ${w[0].toFixed(2)}/${w[2].toFixed(2)}`).join('  ')); console.log('tables', worst.sort((a, b) => a[2] - b[2]).slice(0, 10).map(w => `${w[1]} ${w[0].toFixed(2)}/${w[2].toFixed(2)}`).join('  '))
