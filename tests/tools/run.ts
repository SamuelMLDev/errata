/* Runs the number checks over the corpus and prints what they report. */
import { readFileSync } from 'node:fs'
import { load } from './load'
import { runNumbers } from '../../src/checks/numbers'
const root = '/home/claude/src/PeterMR_openVirus/', split = JSON.parse(readFileSync('/home/claude/src/split.json', 'utf8')), set = split[process.argv[2] ?? 'dev'] as { k: string; p: string }[]; const tally: Record<string, number> = {}; let n = 0, looked = 0
for (const o of set) { let P; try { P = await load(root + o.p) } catch { continue } const r = runNumbers(P); looked += r.looked; n++
  for (const f of r.found) { tally[`${f.check} ${f.label}${f.slight ? ' slight' : ''}`] = (tally[`${f.check} ${f.label}${f.slight ? ' slight' : ''}`] ?? 0) + 1; const h = typeof f.headline === 'string' ? f.headline : f.headline.they; console.log(`${o.k} [${f.check} ${f.label}${f.slight ? ' slight' : ''}] ${h}\n     …${P.text.slice(Math.max(0, f.marks[0]!.a - 110), f.marks[0]!.b + 70).replace(/\n/g, ' ¶ ')}…`) } }
console.log(n, 'papers', looked, 'calculations', tally)
