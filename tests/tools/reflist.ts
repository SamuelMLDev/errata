/* How many references in real papers does the list flag, against the answers from the official records? */
import { readFileSync } from 'node:fs'
import { load } from './load'
import { readRefs } from '../../src/lookups/lookups'
import { listed } from '../../src/lookups/list'
const d = new Uint8Array(readFileSync('public/retracted.bin')), root = '/home/claude/src/PeterMR_openVirus/', key = JSON.parse(readFileSync('/home/claude/key/retracted-all.json', 'utf8')) as Record<string, string[]>, split = JSON.parse(readFileSync('/home/claude/src/split.json', 'utf8')) as Record<string, { k: string; p: string }[]>
let refs = 0, hits = 0, papers = 0; for (const o of process.argv[2] === 'key' ? Object.keys(key).map(k => ({ k, p: process.env['P_' + k] ?? '' })) : Object.values(split).flat()) { let P; try { P = await load((o.p.startsWith('/') ? '' : root) + o.p) } catch { continue } papers++; const R = readRefs(P); refs += R.length; const h = R.filter(r => listed(d, r.text)); hits += h.length; if (h.length || key[o.k]) console.log(o.k, key[o.k] ?? '-', h.map(r => `${r.doi ?? 'no doi'} ${r.text.slice(0, 110)}`)) }
console.log(papers, 'papers', refs, 'references', hits, 'on the list')
