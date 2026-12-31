import { folder } from './folder'
import { writeFileSync } from 'node:fs'
import { pagesOf } from './load'
import { check } from '../../src/checks/run'
const out: unknown[] = []; await check(await pagesOf(process.argv[2]!), { id: 'x', name: 'x', date: 0 }, { ask: async r => { out.push(r); return { error: 'failed' } } }); writeFileSync(folder + 'req.json', JSON.stringify(out)); const r = out[0] as { lines: { t: string }[] }; console.log(out.length, r.lines.length, r.lines.reduce((n, l) => n + l.t.length, 0)); for (const l of (out[0] as { lines: { n: number; t: string }[] }).lines) console.log(l.n, l.t.slice(0, 200))
