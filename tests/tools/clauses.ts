/* Prints how each abstract's conclusion would be worded after "The paper doesn't show that". */
import { readFileSync } from 'node:fs'
import { load } from './load'
import { context } from '../../src/checks/context'
import { plainClaims } from '../../src/checks/claims'
const set = JSON.parse(readFileSync('/home/claude/src/split.json', 'utf8'))[process.argv[2] ?? 'dev'] as { k: string; p: string }[]
for (const o of set.slice(0, 60)) try { const c = context(await load('/home/claude/src/PeterMR_openVirus/' + o.p)); console.log(`## ${o.k} ${c.T.slice(...c.P.title).slice(0, 90).replace(/\n/g, ' ')}`); for (const m of plainClaims(c)) console.log(m.clause ? '   ' : ' - ', (m.clause || m.text).slice(0, 170)) } catch { /* not readable */ }
