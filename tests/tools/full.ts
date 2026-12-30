/* One paper, start to finish, with no services unless answers are given. */
import { existsSync, readFileSync } from 'node:fs'
import { pagesOf } from './load'
import { check, type Services } from '../../src/checks/run'
import { say, standing, headline } from '../../src/findings/summary'
const f = process.argv[2]!, a = process.argv[3], stored = a && existsSync(a) ? JSON.parse(readFileSync(a, 'utf8')) : null
const s: Services = stored ? { ask: async r => (stored[r.task] ? { ...stored[r.task], usage: { input: 0, output: 0 } } : { error: 'failed' }) } : {}
const d = await check(await pagesOf(f), { id: 'x', name: f, date: 0 }, s, { madeUp: f.includes('sample') }), r = d.report, p = { fixed: [], aside: {} }
console.log(r.title, '|', r.pages.length, 'pages', r.numbers, 'numbers', r.calculations, 'calculations', r.references, 'refs', r.claimsBy); console.log('#', headline(r, p, 'skip')); console.log('#', standing(r, p))
for (const x of r.findings) console.log(`\n[${x.serious ? 'SERIOUS' : 'minor'}] ${x.label} / ${x.affects} / ${x.name}\n  ${say(x.headline, 'skip')}\n  working: ${x.working?.map(t => t.t).join(' ')}\n  ${x.explain}\n  verdict ${x.verdict.value}${x.verdict.firm ? ' (firm)' : ''} on ${x.verdict.claim}: ${x.verdict.why}\n  innocent: ${x.innocent}\n  do: ${say(x.action, 'skip')} ${x.correction ? '→ ' + x.correction : ''}\n  quotes: ${x.quotes.map(q => `“${q.text}” ${q.where} p${q.page}`).join(' | ')}\n  chain: ${x.chain ? x.chain.numberText + ' -> ' + x.chain.resultText : ''}`)
console.log('\nclaims', r.claims.map(c => c.text + ' <- ' + c.resultText)); console.log('checked', JSON.stringify(r.checked)); console.log('not', JSON.stringify(r.unchecked)); console.log('dropped', d.log.dropped)
