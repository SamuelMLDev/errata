/* Compares the number of references read with the number in the publisher's own file. */
import { readFileSync } from 'node:fs'
import { load } from './load'
import { readRefs } from '../../src/lookups/lookups'
const root = '/home/claude/src/PeterMR_openVirus/', split = JSON.parse(readFileSync('/home/claude/src/split.json', 'utf8')) as Record<string, { k: string; p: string; x: string }[]>; let ok = 0, n = 0, got = 0, all = 0
for (const o of (process.argv[2] ? split[process.argv[2]]! : Object.values(split).flat())) { let P; const t = (readFileSync(root + o.x, 'utf8').match(/<ref[ >]/g) ?? []).length; if (t < 5) continue; try { P = await load(root + o.p) } catch { continue } const r = readRefs(P).length; n++; all += t; got += Math.min(r, t); if (r >= t * .7 && r <= t * 1.5) ok++; else console.log(o.k, 'read', r, 'of', t, P.refs.length, P.sections.map(s => s.name + ':' + (s.b - s.a)).slice(-5).join(' ')) }
console.log(ok, 'of', n, 'papers about right;', got, 'of', all, 'references')
