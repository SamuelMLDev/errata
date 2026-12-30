/* Runs the number checks over a list of PDFs (a JSON list with ids, and the folder that holds them). */
import { readFileSync } from 'node:fs'
import { load } from './load'
import { runNumbers } from '../../src/checks/numbers'
const [, , list, dir, from = '0', to = '9999'] = process.argv, set = (JSON.parse(readFileSync(list!, 'utf8')) as { id: string }[]).slice(+from, +to); const tally: Record<string, number> = {}; let n = 0, looked = 0
for (const o of set) { let P; try { P = await load(`${dir}/${o.id}.pdf`) } catch { continue } const r = runNumbers(P); looked += r.looked; n++
  for (const f of r.found) { const k = `${f.check} ${f.label}${f.slight ? ' slight' : ''}`; tally[k] = (tally[k] ?? 0) + 1; const h = typeof f.headline === 'string' ? f.headline : f.headline.they; console.log(`${o.id} [${k}] ${h} >>${P.text.slice(Math.max(0, f.marks[0]!.a - 130), f.marks[0]!.b + 60).replace(/\n/g, ' ¶ ')}<<`) } }
console.log(n, 'papers', looked, 'calculations', tally)
