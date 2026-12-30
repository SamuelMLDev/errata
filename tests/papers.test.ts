import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { claimsRequest } from '../src/checks/claims'
import { context } from '../src/checks/context'
import { runNumbers } from '../src/checks/numbers'
import { check, type Services } from '../src/checks/run'
import { messages, validAnswer, validRequest } from '../src/ai/tasks'
import { headline, standing } from '../src/findings/summary'
import { planChanged, readRefs, retracted, sameWork } from '../src/lookups/lookups'
import { load, pagesOf } from './tools/load'
const F = 'tests/fixtures/', none = { fixed: [], aside: {} }, stored = JSON.parse(readFileSync('src/sample/answers.json', 'utf8')) as Record<string, { answer: unknown; model: string; prompts: string }>
const ai: Services = { ask: async r => ({ ...stored[r.task]!, usage: { input: 0, output: 0 } }) }, file = { id: 'sample', name: 'x.pdf', date: 0 }

test('the sample: number checks alone find the first four', async () => {
  const { report } = await check(await pagesOf('src/sample/sample.pdf'), file, {}, { madeUp: true }), get = (k: string) => report.findings.find(f => f.id.startsWith(k))!
  expect(get('s').correction).toBe('50%'); expect(get('s').marks).toHaveLength(2); expect(get('p').correction).toBe('.075'); expect(get('g').label).toBe('proven'); expect(get('g').serious).toBe(false); expect(get('people').label).toBe('likely'); expect(report.findings).toHaveLength(4)
})
test('the sample: all five, with the right verdicts', async () => {
  const { report } = await check(await pagesOf('src/sample/sample.pdf'), file, ai, { madeUp: true })
  expect(report.findings.map(f => [f.label, f.serious, f.verdict.value])).toEqual([['proven', true, 'no'], ['proven', true, 'no'], ['likely', true, 'weaker'], ['expert', true, 'weaker'], ['proven', false, 'stands']])
  expect(report.findings[0]!.verdict.firm && report.findings[1]!.verdict.firm).toBe(true); expect(report.findings[2]!.verdict.why).toContain('52%'); expect(report.findings[2]!.verdict.why).toContain('48%')
  expect(headline(report, none, 'skip')).toBe('Two problems affect the main claims'); expect(standing(report, none)).toMatch(/doesn’t show that daily sessions work better.*50% of patients improved/)
  for (const f of report.findings) for (const m of [...f.marks, ...f.evidence]) expect(report.anchors[m]!.rects.length).toBeGreaterThan(0)
})
test('400 printed results in two layouts: nothing false, nearly everything caught', async () => {
  const truth = JSON.parse(readFileSync(F + 'stats-truth.json', 'utf8')) as { bad: boolean }[]
  for (const f of ['stats-one-column.pdf', 'stats-two-columns.pdf']) { const P = await load(F + f), hit = new Set(runNumbers(P).found.filter(x => x.check === 'p').map(x => Number([...P.text.slice(0, x.marks[0]!.a).matchAll(/Measure (\d+) /g)].at(-1)![1]) - 1)); expect([...hit].filter(i => !truth[i]!.bad)).toEqual([]); expect([...hit].length).toBeGreaterThanOrEqual(truth.filter(t => t.bad).length - 6) // differences under 15% that don't cross a cut-off are left out on purpose
  }
})
test('text in a paper is only ever text', async () => {
  const P = await load(F + 'hostile.pdf'), c = context(P), found = runNumbers(P).found; expect(found.some(f => f.check === 'share')).toBe(true); expect(found.some(f => f.check === 'p')).toBe(true); expect(P.text).not.toContain('turned on its side')
  const { req } = claimsRequest(c), m = messages(validRequest(req)!); expect(m[1]!.content.match(/<\/paper>/g)).toHaveLength(1); expect(m[1]!.content).not.toContain('<script'); expect(m[0]!.content).not.toContain('poet')
})
test('odd files', async () => {
  await expect(pagesOf(F + 'not-a-pdf.pdf')).rejects.toThrow(); const t = Date.now(), P = await load(F + 'long.pdf'); expect(P.pages).toHaveLength(200); expect(runNumbers(P).found).toHaveLength(0); expect(Date.now() - t).toBeLessThan(20000)
}, 30000)
test('the server accepts only fixed jobs of the right shape', () => {
  const ok = { task: 'claims', lines: [{ n: 1, t: 'A sentence.' }] }; expect(validRequest(ok)).toEqual({ ...ok, problems: undefined, questions: undefined })
  for (const bad of [null, {}, { task: 'poem', lines: ok.lines }, { task: 'claims', lines: [] }, { task: 'claims', lines: [{ n: 1, t: 'x'.repeat(800) }] }, { task: 'claims', lines: Array(61).fill({ n: 1, t: 'x' }) }, { ...ok, problems: [{ id: 'a', text: 'b' }] }, { task: 'skeptic', lines: ok.lines }, { task: 'skeptic', lines: ok.lines, problems: [{ id: 'a b;', text: 'x' }] }]) expect(validRequest(bad)).toBeNull()
  expect(validAnswer('claims', { claims: [{ claim: 1, support: 2, other: 0, problem: 'none', why: '' }] })).toBe(true); expect(validAnswer('claims', { claims: [{ claim: '1', support: 2, other: 0, problem: 'none', why: '' }] })).toBe(false)
})
const paper = async () => context(await load('src/sample/sample.pdf'))
test('retractions, from stored answers', async () => {
  const c = await paper(), refs = readRefs(c.P); expect(refs).toHaveLength(8); expect(refs[2]!.author).toMatch(/^Oseley/)
  const work = { doi: '10.1/x', title: 'Short contact, often, in a made-up clinic', author: 'Oseley', year: 2021, updates: [{ type: 'retraction', label: 'Retraction', doi: '10.1/r', source: 'publisher', year: 2023 }] }
  expect(sameWork(refs[2]!, work)).toBe(false); const r3 = { ...refs[2]!, text: 'Oseley R. Short contact, often, in a made-up clinic. Imaginary Med. 2021;12:101' }; expect(sameWork(r3, work)).toBe(true); expect(sameWork(r3, { ...work, year: 2015 })).toBe(false); expect(sameWork(r3, { ...work, author: 'Smith' })).toBe(false)
  const by = (x: object) => retracted(c, [{ ...r3, ...x }], { found: [{ id: r3.id, works: [work] }], failed: 0 }).found; expect(by({})[0]!.label).toBe('likely'); expect(by({ doi: '10.1/X' })[0]!.label).toBe('proven'); expect(by({ text: r3.text + ' [Retracted]' })).toHaveLength(0)
})
test('a changed plan is likely, never proven', async () => {
  const c = await paper(), rec = { found: true, id: 'NCT00000000', title: '', start: '2019-01-10', registered: '2020-06-01', updated: '', people: 300, peopleType: 'ACTUAL', allocation: 'RANDOMIZED', primary: [{ measure: 'Hospital admission for stroke', time: '5 years' }], secondary: [], arms: [] }, r = planChanged(c, { id: 'NCT00000000', span: { a: 10, b: 20 } }, rec)
  expect(r.found.map(f => f.key).sort()).toEqual(['plan-late', 'plan-outcome', 'plan-size']); expect(r.found.every(f => f.label === 'likely')).toBe(true)
  expect(planChanged(c, { id: 'NCT00000000', span: { a: 10, b: 20 } }, { ...rec, registered: '2018-12-01', people: 90, primary: [{ measure: 'Fall in symptom score', time: '12 weeks' }] }).found).toHaveLength(0)
})
test('when the free allowance is used up, the number checks still stand', async () => {
  const { report } = await check(await pagesOf('src/sample/sample.pdf'), file, { ask: async () => ({ error: 'used-up' }) }, { madeUp: true }); expect(report.claimsBy).toBe('used-up'); expect(report.findings.length).toBeGreaterThanOrEqual(4); expect(report.claims).toHaveLength(0); expect(report.unchecked[0]!.why).toContain('used up')
})
test('the list of retracted papers', async () => {
  const d = new Uint8Array(readFileSync('public/retracted.bin')), { listed } = await import('../src/lookups/list')
  expect(listed(d, 'Gautret P, Lagier JC, et al. Hydroxychloroquine and azithromycin as a treatment of COVID-19: results of an open-label non-randomized clinical trial. Int J Antimicrob Agents. 2020')).toBeGreaterThan(0)
  expect(listed(d, 'Student. The probable error of a mean. Biometrika. 1908;6:1-25')).toBe(0); expect(listed(d, 'Watson JD, Crick FH. Molecular structure of nucleic acids: a structure for deoxyribose nucleic acid. Nature. 1953')).toBe(0)
})
test('effect sizes and ratios worked out from their own numbers', async () => {
  const { effects } = await import('../src/checks/numbers'), look = (t: string) => { const c = { T: t, body: [{ a: 0, b: t.length, text: t, section: 'results' }], key: () => false, has: (r: RegExp) => r.test(t), where: () => 'Results', alpha: .05, P: { sentences: [], tables: [], text: t } } as unknown as Parameters<typeof effects>[0]; return effects(c).found.length }
  expect(look('The groups differed, t(88) = 1.80, p = .075, d = 0.38.')).toBe(0); expect(look('The groups differed, t(88) = 1.80, p = .075, d = 1.38.')).toBe(1)
  expect(look('Improved: 24 of 45 (53%) versus 21 of 45 (47%), RR 1.14.')).toBe(0); expect(look('Improved: 24 of 45 (53%) versus 21 of 45 (47%), OR 1.31.')).toBe(0); expect(look('Improved: 24 of 45 (53%) versus 21 of 45 (47%), RR 2.14.')).toBe(1)
})
test('what is missing, and what kind of study it is', async () => {
  const { kindOf, missing } = await import('../src/checks/paperwork'); const look = (title: string, methods: string, end = '') => { const t = `${title}\n${methods}\n${end}`, S = methods.split(/(?<=\.) /).map(x => ({ a: t.indexOf(x), b: t.indexOf(x) + x.length, text: x, section: 'methods' })); const c = { T: t, body: S, P: { title: [0, title.length], sentences: S, pages: [1], tables: [], text: t }, has: (r: RegExp) => r.test(t) } as unknown as Parameters<typeof kindOf>[0], k = kindOf(c); return { k, m: missing(c, k).found.map(f => f.key) } }
  const m = 'We conducted a randomized placebo controlled trial. Patients were randomly assigned to drug or placebo. Patients were enrolled in May. The sample size was 40. The trial was registered. Doses were given daily. Scores were taken. '
  const a = look('Drug X for colds', m, 'The study was approved by the University Animal Care and Use Committee.'); expect(a.k).toBe('trial'); expect(a.m).not.toContain('m-ethics'); expect(look('Drug X for colds', m).m).toContain('m-ethics')
  expect(look('Drugs for colds: a review of options', m).k).not.toBe('trial'); expect(look('Drugs for colds', 'In one study, 44 patients were randomly assigned to drug or placebo in a trial [12]. Other work agrees. More is needed. Doses vary. Scores vary. Time varies. Ages vary.').k).not.toBe('trial')
})
