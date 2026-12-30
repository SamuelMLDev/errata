/* Lists everything called missing, with the nearest thing a loose search finds, so each can be judged by eye. */
import { readFileSync } from 'node:fs'
import { load } from './load'
import { context } from '../../src/checks/context'
import { kindOf, manyTests, missing } from '../../src/checks/paperwork'
const root = '/home/claude/src/PeterMR_openVirus/', set = Object.values(JSON.parse(readFileSync('/home/claude/src/split.json', 'utf8'))).flat() as { k: string; p: string }[], t: Record<string, number> = {}; let n = 0
const loose: Record<string, RegExp> = { ethics: /approv|committee|animal care|consent|welfare|protocol n|regulations/gi, funding: /fund|grant|support|sponsor|financ/gi, conflicts: /interest|disclos|conflict|compet/gi, data: /availab|request|deposit|repositor|supplement|accession|shared|download/gi, size: /sample|power|enrol|recruit|calculat/gi, registration: /regist|protocol|NCT|trial n/gi }
for (const o of set) { let P; try { P = await load(root + o.p) } catch { continue } if (!P.looksLikePaper) continue; n++; const c = context(P), k = kindOf(c); console.log(`${o.k} KIND ${k} ${P.text.slice(...P.title).replace(/\n/g, ' ').slice(0, 130)}`)
  for (const f of manyTests(c).found) console.log(`${o.k} many ${k} ${P.text.slice(f.marks[0]!.a - 60, f.marks[0]!.b + 60).replace(/\n/g, ' ')}`)
  for (const f of missing(c, k).found) { const id = f.key.slice(2); t[id] = (t[id] ?? 0) + 1; const h = [...P.text.matchAll(loose[id]!)].slice(-400).map(m => P.text.slice(Math.max(0, m.index - 45), m.index + 55).replace(/\n/g, ' ')); console.log(`${o.k} ${id} ${k} p${P.pages.length} [${h.length}] ${h.slice(0, 3).join(' | ')} || ${h.slice(-2).join(' | ')}`) } }
console.log(n, t)
