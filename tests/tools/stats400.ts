import { readFileSync } from 'node:fs'
import { load } from './load'
import { runNumbers } from '../../src/checks/numbers'
const truth = JSON.parse(readFileSync('tests/fixtures/stats-truth.json', 'utf8')) as { st: string; bad: boolean; k: string }[]
for (const f of ['tests/fixtures/stats-one-column.pdf', 'tests/fixtures/stats-two-columns.pdf']) { const P = await load(f), r = runNumbers(P), hit = new Set<number>(); for (const x of r.found.filter(f => f.check === 'p')) { const m = [...P.text.slice(0, x.marks[0]!.a).matchAll(/Measure (\d+) /g)].at(-1); if (m) hit.add(Number(m[1]) - 1) }
  const n = truth.filter(t => t.bad).length, got = truth.filter((t, i) => t.bad && hit.has(i)).length, wrong = [...hit].filter(i => !truth[i]!.bad); console.log(f, 'tests read', r.results.find(q => /P-values/.test(q.what))?.looked, 'of', truth.length, '| planted', n, 'caught', got, '| false', wrong.length, wrong.slice(0, 4).map(i => truth[i])); console.log(truth.filter((t, i) => t.bad && !hit.has(i)).slice(0, 5)) }
