/* Round 1. Ordinary arithmetic only. Each check allows for rounding, and stays quiet when there is an everyday explanation in the paper. */
import { cellNum, context, dataRows, DEC, INT, int, match, NUMWORD, PEOPLE, round, val, type Ctx, type Raw, type Result, type Span, type Tok } from './context'
import { etaP, grim, oddsRatio, riskRatio, maxSD, num, overlaps, pChi, pF, pR, prints, pT, pZ, showP, type Num } from '../stats/dist'
import type { Paper, Sentence } from '../pdf/types'

const P_VAL = '[pP](?:\\s?-?\\s?[Vv]alues?)?\\s*(=|<|>|≤|≥)\\s*(1\\.0+|0?\\.\\d+)(?!\\.?\\d|\\s?[×x*·]\\s?10|\\s?[eE]\\s?[-−–+]?\\d)'
const correctionsUsed = (c: Ctx) => c.has(/bonferroni|holm|false discovery|benjamini|tukey|scheff|greenhouse|huynh|sidak|šid|adjusted p|corrected p|multiple comparisons? (was|were|correction)|permutation|bootstrap|family-?wise|\bFWE|\bFDR/i)
const oneSided = (c: Ctx) => c.has(/one[- ]?(tail|side)|1[- ]?(tail|side)|single[- ](tail|side)|directional (test|hypothes)/i)

/** In a table that wasn't laid out clearly, a count can sit beside a percentage from the next column. Words in a sentence sit close together. */
const together = (c: Ctx, a: Span, b: Span) => {
  const P = c.P, from = Math.min(a.a, b.a), to = Math.max(a.b, b.b); let last = -1
  for (let i = from; i < to; i++) { if (/\s/.test(P.text[i]!)) continue; if (last >= 0) { if (Math.abs(P.y[i]! - P.y[last]!) < 1.5 ? P.x0[i]! - P.x1[last]! > P.fs[last]! * .75 : P.x0[i]! > P.x0[last]! - 40) return false } last = i }
  return true
}
/** 1b. Works out each p-value again from its test. */
export function pValues(c: Ctx): Result {
  const found: Raw[] = []; let looked = 0; const S = '\\s*', gap = '(?:(?!\\b[tFzr]\\s?\\(|\\bp\\b|χ|;\\s?[tFz])[^]){0,90}?'
  const forms: { r: RegExp; f(m: RegExpMatchArray): { stat: Num; p(x: number): number; df?: number } | null; i: number }[] = [
    { r: new RegExp(`\\bt${S}\\(${S}(\\d+(?:\\.\\d+)?)${S}\\)${S}=${S}${DEC}${gap}\\b${P_VAL}`, 'i'), i: 2, f: m => ({ stat: val(m[2]!), p: x => pT(x, Number(m[1])) }) },
    { r: new RegExp(`\\bF${S}\\(${S}(\\d+(?:\\.\\d+)?)${S},${S}(\\d[\\d,]*(?:\\.\\d+)?)${S}\\)${S}=${S}(\\d*\\.?\\d+)${gap}\\b${P_VAL}`), i: 3, f: m => ({ stat: val(m[3]!), p: x => { const a = Number(m[1]), b = Number(m[2]!.replace(/,/g, '')); return b === 1 && a > 5 ? pF(x, b, a) : pF(x, a, b) } }) },
    { r: new RegExp(`(?:χ|\\bchi|\\bX)${S}(?:\\^?2|²|-?squared?)?${S}\\(${S}(\\d+)${S}(?:,${S}N${S}=${S}[\\d,]+${S})?\\)${S}=${S}(\\d*\\.?\\d+)${gap}\\b${P_VAL}`, 'i'), i: 2, f: m => ({ stat: val(m[2]!), p: x => pChi(x, Number(m[1])) }) },
    { r: new RegExp(`(?<![.\\w])[zZ]${S}=${S}${DEC}${gap}\\b${P_VAL}`), i: 1, f: m => ({ stat: val(m[1]!), p: x => pZ(x) }) },
    { r: new RegExp(`\\br${S}\\(${S}(\\d+)${S}\\)${S}=${S}${DEC}${gap}\\b${P_VAL}`), i: 2, f: m => (Math.abs(val(m[2]!).v) < 1 ? { stat: val(m[2]!), p: x => pR(x, Number(m[1])) } : null) },
  ]
  forms.forEach(({ r, f, i }, k) => { for (const h of match(c, r)) {
    // "F(2, 25) = 3.05; Day 5: p = .11" gives a p-value that belongs to something else.
    if (/[;:]/.test(c.T.slice(h.at(i).b, h.at(h.m.length - 2).a).replace(/^[\s;,:)\]]+/, ''))) continue
    const lead = c.T.slice(Math.max(0, h.a - 34), h.a), between = c.T.slice(h.at(i).b, h.at(h.m.length - 2).a)
    // "(p = .46, t(7) = 0.78) but … (p = .01, t(7) = 3.48)": here each p-value comes before its test. In a table, several tests can share a line.
    if (/correct|adjust|FWE|FDR/i.test(between) || /^\.\d|^\s?(\^|[×x*·]\s?10|[eE][-−–]?\d|\(?\s?(±|s\.?\s?[de]\b))/i.test(between) || /^\s?[)\]]?\s?;[^=<>]*[a-z]{2}[^]*\S/i.test(between.replace(/;\s*[*#†‡^]*\s*$/, '')) || (k === 3 && /fisher|kolmogorov|smirnov|rayleigh|\bK-?S\b|moran|runs test/i.test(c.T.slice(Math.max(0, h.a - 70), h.a))) || (k === 1 && (/pillai|wilks|hotelling|\broy/i.test(lead) || (/\./.test(h.m[2]!) && Number(h.m[2]) < 10))) || (/p\s?[=<>≤≥]\s?[\d.]+\s?[,;]?\s?$/i.test(lead) && /[a-z]{2}/i.test(between)) || /[tFχz]\s?\^?2?\s?\([^()]*\)\s?=\s?[-−–]?[\d.]+\s?[;,]?\s?$/.test(lead)) continue
    const got = f(h.m); if (!got || !Number.isFinite(got.stat.v)) continue; const { stat } = got; if (stat.dp < 1 && stat.v < 10) continue
    looked++; const sign = h.m[h.m.length - 2]!, printed = val(h.m[h.m.length - 1]!), A = Math.abs(stat.v), h2 = .5 * 10 ** -stat.dp, hi = got.p(Math.max(0, A - h2)), lo = got.p(A + h2), mid = got.p(A)
    const fits = (l: number, u: number) => (sign === '=' ? (printed.v === 0 ? l <= .0005 + 1e-9 || l < 10 ** -printed.dp : overlaps(l, u, printed)) : sign === '<' || sign === '≤' ? l < printed.v + 1e-12 : u > printed.v - 1e-12)
    if (fits(lo, hi) || (printed.v <= .001 && mid < .001 && sign !== '>' && sign !== '≥')) continue
    if (k === 1 && Number(h.m[1]) > Number(h.m[2]!.replace(/,/g, '')) && fits(pF(A + h2, Number(h.m[2]!.replace(/,/g, '')), Number(h.m[1])), pF(Math.max(0, A - h2), Number(h.m[2]!.replace(/,/g, '')), Number(h.m[1])))) continue // the two numbers are printed the other way round
    // Some papers print the number of people in the brackets of a chi-squared test. With one degree of freedom it fits.
    if (k === 2 && Number(h.m[1]) > 4 && fits(pChi(A + h2, 1), pChi(Math.max(0, A - h2), 1))) continue
    const tails = (k !== 1 || Number(h.m[1]) === 1) && (k !== 2 || Number(h.m[1]) === 1), half = tails && (fits(lo / 2, hi / 2) || fits(1 - hi / 2, 1 - lo / 2)), oneHere = /(one|1|single)[- ]?(tail|side)/i.test(c.T.slice(h.a, h.at(h.m.length - 1).b + 45)); if (half && (oneHere || oneSided(c))) continue
    // A difference too small to matter to anyone, on the same side of the cut-off.
    if ((printed.v < c.alpha) === (mid < c.alpha) && Math.abs(mid - printed.v) <= Math.max(.15 * printed.v, sign === '=' ? 0 : .0002)) continue
    if (sign === '=' && printed.v > hi && correctionsUsed(c)) continue // an adjusted p-value is always larger
    if (sign === '=' && Math.abs(printed.v - mid) <= 10 ** -printed.dp && (printed.v < c.alpha) === (mid < c.alpha)) continue // off by one in the last figure
    const statAt = { a: h.a, b: h.at(i).b }, n = h.m.length, pAt = { a: h.at(n - 2).a, b: h.at(n - 1).b }; while (pAt.a > h.a && !/[pP]/.test(c.T[pAt.a]!)) pAt.a--
    const says = sign === '=' ? printed.v < c.alpha : sign === '<' || sign === '≤' ? printed.v <= c.alpha : false, crossed = says !== mid < c.alpha && lo < c.alpha === hi < c.alpha && !(sign === '>' && printed.v < c.alpha)
    const ci = intervalNear(c, h.s, h.a), agrees = ci && (ci.lo.v <= 0 && ci.hi.v >= 0) === (mid >= .05), clash = ci && !agrees
    const show = showP(mid), eq = show.startsWith('<') ? `p ${show}` : `p = ${show}`, was = c.T.slice(pAt.a, pAt.b).replace(/\s+/g, ' '), name = c.T.slice(statAt.a, statAt.b).replace(/\s+/g, ' ')
    const adj = correctionsUsed(c), soft = (k === 1 && Number(h.m[1]) > 1 && printed.v > mid && c.has(/repeated[- ]measures|within[- ]subject|\bRM[- ]ANOVA|mixed ANOVA/i)) || (k === 1 && Number(h.m[1]) > 5 && Number(h.m[2]) === 1) || (k === 0 && c.has(/\bwelch/i)) || (k === 3 && /wilcoxon|mann|rank|sign test|exact/i.test(c.T.slice(Math.max(0, h.a - 90), h.a))), label = half || adj || soft || clash || oneHere || k === 4 ? 'likely' : 'proven'
    found.push({
      key: `p${pAt.a}`, check: 'p', half, label, size: Math.abs(Math.log10(Math.max(mid, 1e-6)) - Math.log10(Math.max(printed.v, 1e-6))), marks: [pAt], evidence: ci && agrees ? [statAt, ci.at] : [statAt], evidenceName: ci && agrees ? c.where(ci.at.a) : c.where(statAt.a),
      working: [{ t: name, kind: 'num', at: statAt }, { t: 'gives', kind: 'op' }, { t: eq, kind: 'ans' }], name: 'A p-value that doesn’t match its test',
      headline: { they: `The paper says ${was}. Its own test gives ${show}.`, you: `You wrote ${was}. Your own test gives ${show}.` },
      explain: `A p-value says how surprising a result would be if nothing were really going on. ${crossed ? (mid >= c.alpha ? `This paper counts anything below ${String(c.alpha).replace(/^0/, '')}, and ${show} is above it.` : `This paper counts anything below ${String(c.alpha).replace(/^0/, '')}, and the corrected value is below it.`) : `Both values are on the same side of the usual cut-off, so the result reads the same way.`}${ci && agrees ? ` The 95% interval${c.where(ci.at.a) !== c.where(statAt.a) ? ` in ${c.where(ci.at.a)}` : ''} ${mid >= .05 ? 'includes zero' : 'leaves out zero'}, which agrees.` : ''}`,
      innocent: half ? `A one-sided test would give ${showP(fits(lo / 2, hi / 2) ? mid / 2 : 1 - mid / 2)}, which matches. The paper doesn't mention using one.` : tails ? `A one-sided test would give ${showP(mid / 2)}, so ${prints(Number(showP(mid / 2)), printed) ? 'that is close' : "it doesn't match either"}. The mistake could also be in the test value, with the p-value right.` : 'The mistake could be in the test value or its degrees of freedom, with the p-value right.',
      action: { they: `Check the test output. If ${name} is right, correct the p-value${crossed ? ' and reword the conclusion' : ''}.`, ask: `Ask for the test output${crossed ? `, and whether the conclusion still holds with ${eq}` : ''}.` },
      correction: label === 'proven' && agrees && !show.startsWith('<') ? show : null, replaces: [h.at(n - 1)], effect: { kind: 'p', now: mid, range: [lo, hi], was, alpha: c.alpha, crossed, backed: !!agrees }, numberText: `${was}, which should be ${show}`, resultText: clip(h.s.text, 90), weight: crossed ? 'trust' : 'minor', slight: !crossed,
    })
  } })
  // When three or more match a one-sided test, that is simply how this paper reports them.
  const oneSidedHere = found.filter(f => f.half).length >= 3
  return { found: dedupe(found.filter(f => !(oneSidedHere && f.half))), looked, what: 'P-values against their tests' }
}
/** A 95% interval for a difference, in the same sentence or in a table row with the same difference. */
function intervalNear(c: Ctx, s: Sentence, _a: number): { lo: Num; hi: Num; at: Span } | null {
  for (const h of match(c, new RegExp(`95\\s?%\\s?(?:CI|confidence interval|interval)[^\\d−–-]{0,12}${DEC}\\s?%?\\s?(?:to|,|–|-|;)\\s?${DEC}`, 'i'), [s])) {
    const lo = val(h.m[1]!), hi = val(h.m[2]!); if (lo.v >= hi.v || /ratio|\bOR\b|\bRR\b|\bHR\b/.test(s.text)) continue
    const text = c.T.slice(h.at(1).a, h.at(2).b).replace(/\s/g, '')
    for (const t of c.P.tables) for (const r of t.rows) for (const k of r.cells) if (k.text.replace(/\s/g, '').includes(text)) return { lo, hi, at: { a: k.a, b: k.b } }
    return { lo, hi, at: { a: h.at(1).a, b: h.at(2).b } }
  }
  return null
}
const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') + ' …')
const dedupe = (f: Raw[]) => f.filter((x, i) => f.findIndex(y => y.marks[0]!.a === x.marks[0]!.a) === i)

/** 1a. Percentages printed beside their own counts. */
export function percentages(c: Ctx): Result {
  const found: Raw[] = []; let looked = 0; const weighted = c.has(/\bweighted (percent|proportion|prevalence|estimate)|survey weights?|age-(adjusted|standardi[sz]ed)/i)
  const forms = [{ r: new RegExp(`${INT}\\s?(/|of|out of)\\s?(?:the |a total of |all )?${INT}([^.;()%\\d]{0,45})[(\\[]\\s?(\\d+(?:\\.\\d+)?)\\s?%\\s?(?=[)\\],;:])`), x: 1, n: 3, p: 5 }, { r: new RegExp(`(\\d+(?:\\.\\d+)?)\\s?%\\s?[(\\[]\\s?(?:n\\s?=\\s?)?${INT}\\s?(/|of|out of)\\s?(?:the )?${INT}\\s?[)\\],;]`), x: 2, n: 4, p: 1 }]
  for (const { r, x, n, p } of forms) for (const h of match(c, r)) {
    const X = int(h.m[x]!), N = int(h.m[n]!), pct = num(h.m[p]!); if (!N || X > N || N < 4 || pct.v > 100 || (X > 1899 && N < 2100 && N - X < 40) || (N <= 100 && /scale|score|point|visual/i.test(h.m[0])) || /[<>≥≤]\s?$/.test(c.T.slice(h.a - 2, h.a)) || /\b(almost|about|nearly|around|approximately|roughly|over|more than|less than|up to|at least|circa|some|~)\s?$/i.test(c.T.slice(Math.max(0, h.at(p).a - 16), h.at(p).a)) || /[-–.\d]$/.test(c.T.slice(h.a - 1, h.a))) continue
    if (!together(c, n < p ? h.at(n) : h.at(p), n < p ? h.at(p) : h.at(x))) continue
    if (/(±|\+\/[-−–])\s?\d*\.?\d*$/.test(c.T.slice(Math.max(0, h.at(p).a - 12), h.at(p).a)) || /^\s?%?\s?(±|\+\/[-−–])/.test(c.T.slice(h.at(p).b, h.at(p).b + 6))) continue // an average across people, not a count
    looked++; const real = (100 * X) / N, u = 10 ** -pct.dp; if (/\d\s?\/\s?\d+\s*[;,]?\s*$/.test(c.T.slice(Math.max(0, h.a - 14), h.a)) || (p === 5 && /^\s?%?\s?[)\]]\s?[(\[]\s?\d+(\.\d+)?\s?%/.test(c.T.slice(h.at(p).b, h.at(p).b + 18)))) continue // counts in one row and percentages in the next
    if (Math.abs((100 * X) / (X + N) - pct.v) <= Math.max(.5, u)) continue // "19/31 (38%)" can mean 19 of one kind and 31 of the other
    if (Math.abs(real - pct.v) <= Math.max(.15, u) + 1e-9 || weighted) continue
    // The percentage may leave out people with no answer. That can only make it larger.
    const missing = pct.v > real && (100 * X) / pct.v > N * .8, d = Math.abs(real - pct.v), good = round(real, pct.dp), at = { a: h.at(p).a, b: h.at(p).b + 1 }
    found.push(shareFinding(c, { X, N, was: pct, good, at, xAt: h.at(x), nAt: h.at(n), label: missing || Math.abs(100 - real - pct.v) <= Math.max(.15, u) ? 'likely' : 'proven', slight: d < 2 && d / real < .1, evidenceName: c.where(h.at(x).a), extra: '' }))
  }
  // Tables: a cell that gives the count, the total and the percentage together.
  if (!weighted) for (const t of c.P.tables) for (const r of t.rows) for (const cell of r.cells) { const m = cell.text.match(/^(?:=\s?)?(\d[\d,]*)\s?\/\s?(\d[\d,]*)\s?[(\[]\s?(\d+(?:\.\d+)?)\s?%?\s?[)\]]/); if (!m || (!/%/.test(cell.text) && !/%/.test(t.heads.join(' ') + c.T.slice(...t.caption) + (r.cells[0]?.text ?? '')))) continue; const X = int(m[1]!), N = int(m[2]!), pct = num(m[3]!); if (!N || X > N || N < 4 || pct.v > 100) continue; looked++; const real = (100 * X) / N; if (Math.abs((100 * X) / (X + N) - pct.v) <= .5 || Math.abs(real - pct.v) <= Math.max(.15, 10 ** -pct.dp) + 1e-9) continue
    const d = Math.abs(real - pct.v), p0 = cell.a + cell.text.indexOf(m[3]!, m[0].search(/[(\[]/)), n0 = cell.a + cell.text.indexOf(m[2]!, cell.text.indexOf('/')), x0 = cell.a + cell.text.indexOf(m[1]!); found.push(shareFinding(c, { X, N, was: pct, good: round(real, pct.dp), at: { a: p0, b: p0 + m[3]!.length }, xAt: { a: x0, b: x0 + m[1]!.length }, nAt: { a: n0, b: n0 + m[2]!.length }, label: pct.v > real && (100 * X) / pct.v > N * .8 ? 'likely' : 'proven', slight: d < 2 && d / Math.max(.01, real) < .1, evidenceName: t.id, extra: '' })) }
  // Tables: "24 (53.3)" under a heading that gives the size of the group.
  for (const t of c.P.tables) { if (!t.sure) continue
    for (let k = 1; k < t.cols; k++) {
      const m = t.heads[k]!.match(/\bn\s?=\s?(\d{1,3}(?:,\d{3})+|\d+)/i); if (!m || (t.heads[k]!.match(/\bn\s?=/gi) ?? []).length > 1) continue; const N = int(m[1]!); let good = 0; const bad: { X: number; p: Num; at: Span; xAt: Span; row: string }[] = []
      for (const r of dataRows(t)) { const cell = r.cells.find(q => q.c === k); if (!cell || !r.sure || r.cells.some(q => q.c === 0 && /\bn\s?=|median|mean|IQR|SD|range|years|week/i.test(q.text))) continue
        const q = cell.text.match(/^(\d{1,3}(?:,\d{3})+|\d+)\s?\(\s?(\d+(?:\.\d+)?)\s?%?\s?\)/); if (!q) continue; const X = int(q[1]!), p = num(q[2]!); if (X > N || p.v > 100) continue; looked++
        if (Math.abs((100 * X) / N - p.v) <= Math.max(.15, 10 ** -p.dp) + 1e-9) good++; else bad.push({ X, p, at: { a: cell.a + q[0].indexOf('(') + 1, b: cell.a + q[0].lastIndexOf(q[2]!) + q[2]!.length }, xAt: { a: cell.a, b: cell.a + q[1]!.length }, row: r.cells.find(q => q.c === 0)?.text ?? '' }) }
      if (good < 5 || bad.length > Math.max(2, good * .25)) continue // the heading isn't the total for these rows
      for (const b of bad) if (b.p.v < (100 * b.X) / N - 10 ** -b.p.dp) found.push(shareFinding(c, { X: b.X, N, was: b.p, good: round((100 * b.X) / N, b.p.dp), at: b.at, xAt: b.xAt, nAt: null, label: 'likely', slight: true, evidenceName: t.id, extra: ` This is the row "${clip(b.row, 50)}".` }))
    } }
  return { found: dedupe(found), looked, what: 'Percentages against their counts' }
}
function shareFinding(c: Ctx, o: { X: number; N: number; was: Num; good: string; at: Span; xAt: Span; nAt: Span | null; label: 'proven' | 'likely'; slight: boolean; evidenceName: string; extra: string }): Raw {
  const real = o.X / o.N
  return {
    key: `s${o.at.a}`, check: 'share', label: o.label, size: Math.abs(real * 100 - o.was.v) / 100, marks: [o.at], evidence: o.nAt ? [o.xAt, o.nAt] : [o.xAt], evidenceName: o.evidenceName,
    working: [{ t: o.X.toLocaleString('en'), kind: 'num', at: o.xAt }, { t: '÷', kind: 'op' }, { t: o.N.toLocaleString('en'), kind: 'num', at: o.nAt ?? undefined }, { t: '=', kind: 'op' }, { t: real.toFixed(o.was.dp + 2), kind: 'ans' }],
    name: 'A percentage that doesn’t match its count', headline: { they: `The paper says ${o.was.s}%. Its own count gives ${o.good}%.`, you: `You wrote ${o.was.s}%. Your own count gives ${o.good}%.` },
    explain: `${o.X.toLocaleString('en')} out of ${o.N.toLocaleString('en')} is ${o.good}%, not ${o.was.s}%.${o.extra}`, innocent: o.label === 'likely' ? 'Some people may have no answer for this question, which would change the total. The paper doesn’t say so here.' : 'One of the two counts could be the mistake, with the percentage right.',
    action: { they: `Check the count and the percentage, and correct the one that's wrong.`, ask: `Ask which is right, the count or the percentage.` }, correction: null, effect: { kind: 'share', now: real * 100, was: o.was.v, close: Math.abs(real * 100 - o.was.v) < 5 }, numberText: `${o.was.s}%, against ${o.X} of ${o.N}`, resultText: `${o.X} of ${o.N}`, slight: o.slight, weight: 'minor',
  }
}
/** 1a, continued. A percentage in the text against a table that counts the same thing. */
export function shareAgainstTable(c: Ctx): Result {
  const found: Raw[] = []; let looked = 0; const groups = new Map<string, Raw>()
  for (const h of match(c, new RegExp(`(\\d+(?:\\.\\d+)?)\\s?%\\s+of\\s+(?:the |all |all the )?(${PEOPLE})\\s+(?:had |were |was |showed |have )?([a-z]{5,})`, 'i'))) {
    const p = num(h.m[1]!), stem = h.m[3]!.toLowerCase().replace(/(ing|ed|es|e|s|ment)$/, ''); if (stem.length < 4) continue
    for (const t of c.P.tables) { if (!t.sure) continue
      const yes = t.heads.findIndex((x, i) => i > 0 && x.toLowerCase().includes(stem)), all = t.heads.findIndex((x, i) => i > 0 && i !== yes && new RegExp(`^\\s*(${PEOPLE}|n|total|number)\\b`, 'i').test(x)); if (yes < 0 || all < 0) continue
      const rows = dataRows(t).filter(r => r.sure).map(r => ({ name: r.cells.find(k => k.c === 0)?.text ?? '', x: r.cells.find(k => k.c === yes), n: r.cells.find(k => k.c === all) })).filter(r => r.x && r.n && cellNum(r.x.text) !== null && cellNum(r.n.text) !== null), tot = rows.find(r => /^(total|all|overall)\b/i.test(r.name)); if (!tot) continue
      looked++; const X = cellNum(tot.x!.text)!, N = cellNum(tot.n!.text)!; if (!N || Math.abs((100 * X) / N - p.v) <= 10 ** -p.dp) continue
      const others = rows.filter(r => r !== tot).map(r => ({ name: r.name, v: (100 * cellNum(r.x!.text)!) / cellNum(r.n!.text)! })); if (others.some(o => Math.abs(o.v - p.v) <= 1) || others.some(o => o.name.split(' ').some(w => w.length > 4 && new RegExp(`\\b${w.replace(/[^\w]/g, '')}`, 'i').test(h.s.text.slice(0, h.a - h.s.a + 60))) && !/^(total|all)/i.test(o.name))) continue
      const good = round((100 * X) / N, p.dp), at = { a: h.at(1).a, b: h.at(1).a + h.m[0].indexOf('%') + 1 }, key = `${t.id}|${p.s}|${stem}`, old = groups.get(key); if (old) { old.marks.push(at); continue }
      const f = shareFinding(c, { X, N, was: p, good, at, xAt: { a: tot.x!.a, b: tot.x!.b }, nAt: { a: tot.n!.a, b: tot.n!.b }, label: others.length ? 'proven' : 'likely', slight: Math.abs((100 * X) / N - p.v) < 2, evidenceName: t.id, extra: '' })
      f.name = `How many people ${h.m[3]!.toLowerCase()}`; f.headline = { they: `The paper says ${p.s}%. Its own table says ${good}%.`, you: `You wrote ${p.s}%. Your own table says ${good}%.` }
      f.explain = `${t.id} has ${X} out of ${N}.${others.length === 2 ? ` Neither group reaches ${p.s}% either: ${others.map(o => `${lower(o.name)} come${/s$/.test(o.name) ? '' : 's'} to ${round(o.v, 0)}%`).join(' and ')}.` : ''}`; if (others.length === 2 && !others.every(o => o.v < p.v)) f.explain = `${t.id} has ${X} out of ${N}.`
      f.innocent = `${p.s}% could describe a smaller group or a different date. The paper doesn't mention one.`; f.action = { they: `Change ${p.s}% to ${good}%, wherever it appears.`, ask: `Ask which people the ${p.s}% describes, and whether it should be ${good}%.` }; f.correction = f.label === 'proven' ? `${good}%` : null; f.resultText = `${t.id}: ${X} of ${N}`; f.numberText = `${X} of ${N}`
      groups.set(key, f); found.push(f); break }
  }
  return { found, looked, what: 'Percentages in the text against the tables' }
}
const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s)

/** 1c and 1d. Averages and spreads that whole-number answers can't produce. */
export function scales(c: Ctx): Result {
  const found: Raw[] = []; let looked = 0
  c.body.forEach((s, i) => {
    const win = c.body.slice(Math.max(0, i - 2), i + 2).filter(k => Math.abs(k.a - s.a) < 700), W = win.map(k => k.text).join(' '), scale = W.match(/(?:from|between)\s(\d)\s(?:\([^)]{0,40}\)\s)?(?:to|and)\s(\d{1,2})\b/) ?? W.match(/\b(\d)\s?(?:–|-)\s?(\d{1,2})[- ](?:point )?scale/), whole = /whole numbers?|integers?|single[- ]item/i.test(W); if (!scale) return
    const lo = Number(scale[1]), hi = Number(scale[2]); if (hi <= lo || hi > 20) return
    const sizes = [...new Set([...W.matchAll(new RegExp(`\\b(${NUMWORD}|\\d{1,3})\\s(?:\\w+\\s)?${PEOPLE}`, 'gi'))].map(m => int(m[1]!)).filter(n => n > 2))]
    for (const h of match(c, /\b(?:mean|average|M)\b[^.;\d]{0,40}?(?:of|=|was|were|:)?\s*(\d+\.\d{2,3})\b(?:\s?\(?\s?SD\s?=?\s?(\d+\.\d+))?/, [s])) {
      const m = num(h.m[1]!); if (m.v < lo || m.v > hi) continue
      const n = sizes.length === 1 ? sizes[0]! : null; if (!n) continue; looked++
      const nAt = [...match(c, new RegExp(`\\b(${NUMWORD}|\\d{1,3})\\s(?:\\w+\\s)?${PEOPLE}`, 'i'), win)].find(k => int(k.m[1]!) === n), g = grim(m, n)
      if (whole && g.decides && !g.ok) { const everyone = /\ball (of them|twenty|participants|people|patients)\b|\beveryone\b/i.test(W), sum = m.v * n
        found.push({ key: `g${h.a}`, check: 'grim', label: everyone || sizes.length === 1 ? 'proven' : 'likely', size: .1, marks: [h.at(1)], evidence: nAt ? [{ a: nAt.a, b: nAt.a + nAt.m[0].length }] : [], evidenceName: c.where(h.a), working: [{ t: h.m[1]!, kind: 'num', at: h.at(1) }, { t: '×', kind: 'op' }, { t: String(n), kind: 'num', at: nAt ? { a: nAt.a, b: nAt.a + nAt.m[0].length } : undefined }, { t: '=', kind: 'op' }, { t: String(Number(sum.toFixed(3))), kind: 'ans' }],
          name: 'An average that isn’t possible', headline: `${cap(words(n))} whole-number ratings can't average ${h.m[1]}.`, explain: `Whole numbers must add up to a whole number, and ${Number(sum.toFixed(3))} isn't close enough to one. The nearest averages that work are ${round(g.near[0], m.dp)} and ${round(g.near[1], m.dp)}.`,
          innocent: `If someone had skipped the question, ${h.m[1]} might be possible.${everyone ? ' The paper says that everyone answered.' : ''}`, action: { they: 'Check the ratings and correct the average.', ask: 'Ask the authors to check the ratings.' }, correction: null, effect: { kind: 'other' }, numberText: `An average of ${h.m[1]}`, resultText: clip(s.text, 90), weight: 'minor' }) }
      if (h.m[2]) { const sd = num(h.m[2]), top = maxSD(lo, hi, Math.min(hi, Math.max(lo, m.v)), n); if (sd.lo > top * 1.002) found.push({ key: `sd${h.a}`, check: 'spread', label: 'likely', size: .2, marks: [h.at(2)], evidence: [h.at(1)], evidenceName: c.where(h.a), working: [{ t: `Largest possible spread`, kind: 'num' }, { t: '=', kind: 'op' }, { t: top.toFixed(2), kind: 'ans' }], name: 'A spread that isn’t possible', headline: `A spread of ${h.m[2]} is too large for a ${lo} to ${hi} scale.`, explain: `With an average of ${h.m[1]} and ${n} people, the standard deviation (how far answers sit from the average) can't be more than ${top.toFixed(2)}.`, innocent: 'The scores may be sums of several questions, on a longer scale than the one described.', action: { they: 'Check the standard deviation and the scale.', ask: 'Ask which scale the scores are on.' }, correction: null, effect: { kind: 'other' }, numberText: `A standard deviation of ${h.m[2]}`, resultText: clip(s.text, 90), weight: 'minor' }) }
    }
  })
  return { found: dedupe(found), looked, what: 'Averages on whole-number scales' }
}
const words = (n: number) => { const t = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'], o = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']; return n < 20 ? o[n]! : n < 100 ? t[Math.floor(n / 10)]! + (n % 10 ? '-' + o[n % 10] : '') : String(n) }
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1)

export interface Interval { est: Num; lo: Num; hi: Num; ratio: string | null; at: Span; estAt: Span; ciAt: Span; p?: { sign: string; v: Num; at: Span }; s?: Sentence; table?: string }
const RATIO = /\b(a?OR|a?RR|a?HR|IRR|a?PR|SMR|odds ratios?|risk ratios?|relative risks?|hazard ratios?|rate ratios?|prevalence ratios?|incidence ratios?)\b/
/** Every estimate printed with a 95% interval, in the text and in tables. */
export function intervals(c: Ctx): Interval[] {
  const out: Interval[] = []
  const r = new RegExp(`(?<![\\dA-Za-z.,/^])(?<!\\^\\s?[-−–])([-−–]?\\d+(?:\\.\\d+)?)\\s?%?\\s?[,;:]?\\s?[(\\[]?\\s?(?:CI\\s?95\\s?%?|95\\s?%\\s?(?:CI|CIs|confidence intervals?|interval))\\s?[:=,;]?\\s?[(\\[]?\\s?([-−–]?\\d+(?:\\.\\d+)?)\\s?%?\\s?(to|,|;|–|-|−|‒|—)\\s?([-−–]?\\d+(?:\\.\\d+)?)`, 'i')
  for (const h of match(c, r)) {
    const est = val(h.m[1]!), lo = val(h.m[2]!), hi = val(h.m[4]!); if (!(lo.v < hi.v)) continue
    const before = c.T.slice(Math.max(h.s.a, h.a - 90), h.a).replace(/\n\s?[\w(),×*\s]{1,40}\n/g, ' ').replace(/\s+/g, ' '), ratio = [...before.matchAll(new RegExp(RATIO, 'g'))].at(-1)?.[1] ?? null
    if (est.v > hi.v && -est.v >= lo.v && /[-−–]\s?$/.test(before)) { const v = est.v; est.v = -v; [est.lo, est.hi] = [-est.hi, -est.lo] } // a minus sign with a space after it
    if (/number needed|NNT|NNH/i.test(h.s.text.slice(Math.max(0, h.a - h.s.a - 200), h.a - h.s.a)) || /\d\s*$/.test(before) || /(±|\+\/-|\bs\.?d\.?|\bs\.?e\.?(m\.?)?|deviation|error)\s*[=:(]?\s*$/i.test(before) || (/^\d{4}$/.test(h.m[1]!) && est.v > 1899 && est.v < 2100)) continue
    if (/[<>≤≥]\s?$/.test(before) || /error\s*[=:]?\s*$/i.test(before)) continue // a limit, not a result
    if (/[=<>]\s?$/.test(before) && /\bps?\s?[=<>]\s?$/i.test(before)) continue
    if (/\bps?\s?[=<>]\s?[\d.]+,?\s(and|or)\s$/i.test(before) || /(median|SEM|SD)\s?[=:]\s?$/i.test(before)) continue
    // After a test value, or when a test comes just before, the interval usually belongs to the difference and not to this number.
    if (/(\b[tzFWrH]|χ\s?\^?2?|wald\S*(\s[zχ]\S*)?|statistic)\s?(\([^()]*\))?\s?[=:]\s?$/i.test(before) || (!ratio && /\b[tzF]\s?(\([^()]*\))?\s?=\s?[-−–]?\s?[\d.]+/.test(before))) continue
    // After an effect size, the interval often belongs to the difference given earlier.
    if (/(\b(cohen['’]?s?\s?)?(d|g|dz|dav|drm|ds|r|R2|BF10|BF01|BF|V|w|f2?)|[ηωεφϕρχβ][p²2^_]*|eta[- ]squared|effect size|R\^?2|\^2)\s?[=:]\s?$/i.test(before)) continue
    const after = c.T.slice(h.at(4).b, h.at(4).b + 26), pm = after.match(/^[)\]%\s,;]*p\s?(=|<|>)\s?(0?\.\d+)/i), pa = pm ? h.at(4).b + pm.index! : 0
    out.push({ est, lo, hi, ratio, at: { a: h.at(1).a, b: h.at(4).b }, estAt: h.at(1), ciAt: { a: h.at(2).a, b: h.at(4).b }, s: h.s, p: pm ? { sign: pm[1]!, v: num(pm[2]!), at: { a: pa + pm[0].search(/p/i), b: pa + pm[0].length } } : undefined })
  }
  for (const t of c.P.tables) for (const row of dataRows(t)) for (const cell of row.cells) { const m = cell.text.match(/^([-−]?\d+\.\d+)\s?[*†‡]*\s?[(\[]\s?([-−]?\d+\.\d+)\s?(?:to|,|–|-|−|;)\s?([-−]?\d+\.\d+)\s?[)\]]/), hd = t.heads[cell.c] ?? ''; if (!m || !/\bCI\b|confidence/i.test(hd + ' ' + c.T.slice(...t.caption)) || /IQR|range|median|SD\b/i.test(hd + (row.cells[0]?.text ?? ''))) continue
    const est = val(m[1]!), lo = val(m[2]!), hi = val(m[3]!); if (!(lo.v < hi.v) || row.cells.filter(k => k.c === cell.c).length > 1) continue; const e = { a: cell.a, b: cell.a + m[1]!.length }, x = cell.a + cell.text.search(/[(\[]/) + 1; out.push({ est, lo, hi, ratio: (hd + ' ' + c.T.slice(...t.caption)).match(RATIO)?.[1] ?? null, at: { a: cell.a, b: cell.a + m[0].length }, estAt: e, ciAt: { a: x, b: cell.a + m[0].length - 1 }, table: t.id }) }
  return out
}
/** 1e. Does each estimate sit inside its interval, and does the p-value agree? */
export function intervalChecks(c: Ctx, all: Interval[]): Result {
  const found: Raw[] = []
  for (const i of all) {
    const text = `${i.lo.s.trim()} to ${i.hi.s.trim()}`, out = i.est.hi < i.lo.lo || i.est.lo > i.hi.hi
    if (out && i.s && i.est.v > 0 && -i.est.v >= i.lo.v && -i.est.v <= i.hi.v && /declin|decreas|reduc|lower|drop|less|fewer|fell|fall|loss|lost|shorter|smaller/i.test(i.s.text)) continue // "fell by 0.04 (−0.09 to 0.01)"
    if (out) { const flip = prints(-i.est.v, { ...i.est, lo: i.lo.lo, hi: i.hi.hi }) || (i.lo.v > 0 && !i.ratio && i.est.v > -i.lo.v && i.est.v < i.hi.v), far = i.est.v > i.hi.v * 8 && i.est.v > 100
      if (i.s && /^\s?%?\s?(?:and|,|;)\s?[-−–]?\d|respectively/i.test(c.T.slice(i.at.b, i.at.b + 60))) continue
      const width = i.hi.v - i.lo.v, away = i.est.v < i.lo.v ? i.lo.v - i.est.v : i.est.v - i.hi.v
      if (far || (away > width * 1.5 && !i.ratio) || (i.est.dp === 0 && i.lo.dp > 0) || (i.ratio === null && i.table === undefined && /mean|median|age|years|total|n =/i.test(i.s!.text.slice(Math.max(0, i.at.a - i.s!.a - 25), i.at.a - i.s!.a)) && i.est.dp === 0 && i.lo.dp > 0)) continue
      found.push({ key: `ci${i.at.a}`, check: 'interval', label: flip || (!i.ratio && !!i.table) || (!i.ratio && !/[(\[]/.test(c.T.slice(i.estAt.b, i.ciAt.a))) ? 'likely' : 'proven', size: Math.min(1, Math.abs(i.est.v - (i.est.v < i.lo.v ? i.lo.v : i.hi.v)) / (i.hi.v - i.lo.v)), marks: [i.estAt], evidence: [i.ciAt], evidenceName: c.where(i.ciAt.a), working: [{ t: i.est.s.trim(), kind: 'num', at: i.estAt }, { t: 'is outside', kind: 'op' }, { t: text, kind: 'ans', at: i.ciAt }],
        name: 'A result outside its own range', headline: { they: `The paper gives ${i.est.s.trim()}, with a range of ${text}. The result has to be inside it.`, you: `You give ${i.est.s.trim()}, with a range of ${text}. The result has to be inside it.` }, explain: 'A 95% interval is the range of values that fit the data. It is built around the result, so the result can’t sit outside it.', innocent: flip ? 'A minus sign may have been left out.' : 'The result and the interval may come from two different analyses. The paper doesn’t say so here.', action: { they: 'Check both against the original output, and correct the one that’s wrong.', ask: 'Ask which is right, the result or its interval.' }, correction: null, effect: { kind: 'interval', text }, numberText: `${i.est.s.trim()}, outside ${text}`, resultText: i.s ? clip(i.s.text, 90) : `${i.table}`, weight: 'trust' }); continue }
    if (c.has(/meta-analy|heterogeneity|random[- ]effects/i) || (!i.ratio && i.lo.v > 0)) continue
    if (!i.p || (!i.ratio && !/difference|effect|coefficient|β|beta|\bb\b/i.test(i.s?.text ?? ''))) continue
    const L = i.ratio ? Math.log : (x: number) => x, nul = i.ratio ? 1 : 0; if (i.ratio && i.lo.lo <= 0) continue
    const inside = i.lo.hi < nul && i.hi.lo > nul, outside = i.lo.lo > nul || i.hi.hi < nul, z = Math.abs(L(i.est.v) - L(nul || 0 || (i.ratio ? 1 : 0))) / ((L(i.hi.v) - L(i.lo.v)) / 3.92), p = i.ratio ? pZ(Math.abs(Math.log(i.est.v)) / ((Math.log(i.hi.v) - Math.log(i.lo.v)) / 3.92)) : pZ(z), says = i.p.v.v
    const wrong = (inside && i.p.sign !== '>' && says <= .04 && p > .08) || (outside && i.p.sign !== '<' && says >= .07 && p < .035); if (!wrong) continue
    found.push({ key: `cp${i.at.a}`, check: 'interval-p', label: 'likely', size: .4, marks: [i.p.at], evidence: [i.ciAt], evidenceName: c.where(i.ciAt.a), working: [{ t: text, kind: 'num', at: i.ciAt }, { t: 'gives about', kind: 'op' }, { t: `p = ${showP(p)}`.replace('= <', '<'), kind: 'ans' }], name: 'An interval and p-value that disagree', headline: { they: `The interval ${inside ? 'includes' : 'leaves out'} “no effect”, but the paper says p ${i.p.sign} ${i.p.v.s}.`, you: `Your interval ${inside ? 'includes' : 'leaves out'} “no effect”, but you wrote p ${i.p.sign} ${i.p.v.s}.` },
      explain: `The 95% interval runs from ${text}. For this kind of result, “no effect” is ${nul}. An interval that ${inside ? 'includes' : 'leaves out'} it goes with a p-value ${inside ? 'above' : 'below'} .05.`, innocent: 'The two may come from different methods, or one of them may be adjusted for other factors.', action: { they: 'Check both against the original output.', ask: 'Ask whether the interval and the p-value come from the same analysis.' }, correction: null, effect: { kind: 'p', now: p, range: [p, p], was: `p ${i.p.sign} ${i.p.v.s}`, alpha: .05, crossed: true, backed: false }, numberText: `p ${i.p.sign} ${i.p.v.s}`, resultText: clip(i.s!.text, 90), weight: 'trust' })
  }
  return { found: dedupe(found), looked: all.length, what: 'Results against their intervals' }
}
/** 1f. Effect sizes that can be worked out from what is printed beside them. */
export function effects(c: Ctx): Result {
  const found: Raw[] = [], plain = new Set<string>(); let looked = 0, agree = 0
  for (const h of match(c, /\bF\s?\(\s?(\d+)\s?,\s?(\d+)\s?\)\s?=\s?(\d*\.?\d+)((?:(?!\bF\s?\()[^]){0,60}?)(?:partial\s)?(?:η|eta|ŋ|ɳ)\s?(?:p|\^2|2|²|squared|_|\s|\^p|partial){0,5}\s?=\s?(0?\.\d+)/)) {
    const [d1, d2] = [Number(h.m[1]), Number(h.m[2])], F = val(h.m[3]!), e = num(h.m[5]!), at = c.has(/partial (eta|η)|η\s?\^?p|η\s?p|ηp/i); if (!at || F.dp < 1) continue; looked++; const named = /partial|η\s?[_^]?\s?p|η\s?\^?2?\s?_?p/i.test(c.T.slice(h.at(3).b, h.at(5).a))
    const lo = etaP(F.lo, d1, d2), hi = etaP(F.hi, d1, d2); if (hi >= e.lo - .002 && lo <= e.hi + .002) { agree++; continue } if (!named) plain.add(`e${h.at(5).a}`); const good = etaP(F.v, d1, d2), show = good.toFixed(Math.max(2, e.dp)).replace(/^0/, '')
    found.push({ key: `e${h.at(5).a}`, check: 'effect', label: 'likely', size: Math.min(.5, Math.abs(good - e.v)), marks: [h.at(5)], evidence: [{ a: h.a, b: h.at(3).b }], evidenceName: c.where(h.a), working: [{ t: c.T.slice(h.a, h.at(3).b), kind: 'num', at: { a: h.a, b: h.at(3).b } }, { t: 'gives', kind: 'op' }, { t: show, kind: 'ans' }], name: 'An effect size that doesn’t match its test', headline: { they: `The paper gives an effect of ${h.m[5]}. Its own test gives ${show}.`, you: `You give an effect of ${h.m[5]}. Your own test gives ${show}.` }, explain: 'Partial eta squared says how much of the difference between people the test explains. It can be worked out directly from the test value.', innocent: 'The paper may have used a different kind of effect size, such as plain eta squared.', action: { they: 'Check the effect size, or say which kind it is.', ask: 'Ask which kind of effect size this is.' }, correction: null, effect: { kind: 'other' }, numberText: `An effect of ${h.m[5]}`, resultText: clip(h.s.text, 90), weight: 'minor', slight: true })
  }
const more: Raw[] = [], odd = (key: string, at: Span, ev: Span[], was: string, show: string, name: string, working: Tok[], explain: string, innocent: string, sent: string, size: number) => more.push({ key, check: 'effect', label: 'likely', size: Math.min(.5, size), marks: [at], evidence: ev, evidenceName: c.where(ev[0]!.a), working, name, headline: { they: `The paper gives ${was}. Its own numbers give ${show}.`, you: `You give ${was}. Your own numbers give ${show}.` }, explain, innocent, action: { they: 'Check it against the original output, or say how it was worked out.', ask: 'Ask how this was worked out.' }, correction: null, effect: { kind: 'other' }, numberText: `An effect of ${was}`, resultText: clip(sent, 90), weight: 'minor', slight: true })
  // Cohen's d from a t-test. There are several kinds, and the ones for repeated measures can be much smaller, so it is reported only if it is far larger than any of them could be.
  for (const h of match(c, /\bt\s?\(\s?(\d+)\s?\)\s?=\s?[-−–]?\s?(\d+\.\d+)((?:(?!\bt\s?\(|\bd\s?=)[^]){0,60}?)\b(?:cohen['’]?s\s)?d\s?=\s?[-−–]?\s?(\d*\.\d+)/i)) {
    const df = Number(h.m[1]), t = num(h.m[2]!), d = num(h.m[4]!); if (df < 4 || /;/.test(h.m[3]!) || c.has(/mixed[- ](effects?|model)|multilevel/i)) continue; looked++
    const hi = (2 * t.hi) / Math.sqrt(df); if (d.lo <= hi * 2.2 || d.v - hi < .15 || /\bd\s?=\s?[-−–]?\s?[\d.]+\s?,?\s?$/i.test(c.T.slice(Math.max(0, h.a - 14), h.a))) { agree++; continue }
    const a = (t.v / Math.sqrt(df + 1)).toFixed(2), b = ((2 * t.v) / Math.sqrt(df + 2)).toFixed(2)
    odd(`d${h.at(4).a}`, h.at(4), [{ a: h.a, b: h.at(2).b }], `d = ${h.m[4]}`, `${a} to ${b}`, 'An effect size that doesn’t match its test', [{ t: c.T.slice(h.a, h.at(2).b), kind: 'num', at: { a: h.a, b: h.at(2).b } }, { t: 'gives', kind: 'op' }, { t: `${a} to ${b}`, kind: 'ans' }], 'Cohen’s d says how far apart two averages are, measured against how spread out the scores are. It can be worked out from the test value and the number of people. The smaller figure is for one group measured twice, and the larger for two equal groups.', 'There are other kinds of d, and groups of very different sizes give a larger one.', h.s.text, .2)
  }
  // Risk and odds ratios from the two counts beside them.
  for (const h of match(c, new RegExp(`${INT}\\s?(?:/|of|out of)\\s?${INT}\\s?[^.;%\\d]{0,24}\\(?\\d+(?:\\.\\d+)?\\s?%\\)?[^.;\\d]{0,60}?(?:vs\\.?|versus|compared (?:with|to)|and|against)[^.;\\d]{0,40}?${INT}\\s?(?:/|of|out of)\\s?${INT}\\s?[^.;%\\d]{0,24}\\(?\\d+(?:\\.\\d+)?\\s?%\\)?[^.;\\d]{0,40}?\\b(OR|RR|odds ratio|risk ratio|relative risk)\\b[^\\d.;]{0,14}(\\d+\\.\\d+)`))) {
    const [a, n1, b, n2] = [1, 2, 3, 4].map(k => int(h.m[k]!)) as [number, number, number, number], got = num(h.m[6]!); if (a >= n1 || b >= n2 || !a || !b || /adjust|\baOR|\baRR|multivari|model|regress|weight/i.test(h.s.text) || c.has(/adjusted (odds|risk)|\baOR\b|multivaria(te|ble)|logistic regression/i)) continue; looked++
    const rr = riskRatio(a, n1, b, n2), or = oddsRatio(a, n1 - a, b, n2 - b), all = [rr, 1 / rr, or, 1 / or, (1 - a / n1) / (1 - b / n2), (1 - b / n2) / (1 - a / n1)]; if (all.some(x => Math.abs(x - got.v) <= Math.max(.1 * x, 10 ** -got.dp))) continue
    const isOR = /^o/i.test(h.m[5]!), show = (isOR ? or : rr).toFixed(2)
    odd(`rr${h.at(6).a}`, h.at(6), [h.at(1), h.at(3)], `a ratio of ${h.m[6]}`, show, 'A ratio that doesn’t match its counts', [{ t: `${a} of ${n1}`, kind: 'num', at: { a: h.at(1).a, b: h.at(2).b } }, { t: 'against', kind: 'op' }, { t: `${b} of ${n2}`, kind: 'num', at: { a: h.at(3).a, b: h.at(4).b } }, { t: 'gives', kind: 'op' }, { t: show, kind: 'ans' }], isOR ? 'An odds ratio compares two groups. It can be worked out from the counts in each.' : 'A risk ratio compares how often something happened in two groups. It can be worked out from the counts in each.', 'It may have been adjusted for other differences between the groups.', h.s.text, .3)
  }
  // If most don't fit, the paper is using another kind of effect size.
  const kept = (agree >= found.length ? found.filter(f => !plain.has(f.key) || agree >= 3) : []).concat(more.length > 6 && more.length > agree ? [] : more)
  return { found: dedupe(kept), looked, what: 'Effect sizes against their tests' }
}
/** 1h. Totals in tables. */
export function totals(c: Ctx): Result {
  const found: Raw[] = []; let looked = 0
  for (const t of c.P.tables) { if (!t.sure) continue; const rows = dataRows(t), i = rows.findIndex(r => /^(total|overall|all (patients|participants|groups))\b/i.test(r.cells.find(k => k.c === 0)?.text ?? '')); if (i < 2 || i > 9 || i !== rows.length - 1) continue
    const parts = rows.slice(0, i), cols = Array.from({ length: t.cols - 1 }, (_, k) => { const g = (r: (typeof rows)[0]) => { const q = r.cells.find(z => z.c === k + 1); return q && r.sure ? { q, v: cellNum(q.text) } : null }, a = parts.map(g), b = g(rows[i]!); return b && b.v !== null && a.every(x => x && x.v !== null) ? { k, a: a as { q: { a: number; b: number }; v: number }[], b: b as { q: { a: number; b: number }; v: number }, sum: a.reduce((n, x) => n + x!.v!, 0) } : null }).filter(x => x !== null)
    looked += cols.length; const ok = cols.filter(x => x.sum === x.b.v).length; if (!ok) continue
    for (const x of cols) if (x.sum !== x.b.v && Math.abs(x.sum - x.b.v) < x.b.v * .5) found.push({ key: `t${x.b.q.a}`, check: 'total', label: ok >= 2 && Math.abs(x.sum - x.b.v) > 1 ? 'proven' : 'likely', size: Math.abs(x.sum - x.b.v) / Math.max(1, x.b.v), marks: [{ a: x.b.q.a, b: x.b.q.b }], evidence: x.a.slice(0, 4).map(y => ({ a: y.q.a, b: y.q.b })), evidenceName: t.id, working: [...x.a.slice(0, 5).flatMap((y, n): Tok[] => [...(n ? [{ t: '+', kind: 'op' as const }] : []), { t: String(y.v), kind: 'num', at: { a: y.q.a, b: y.q.b } }]), ...(x.a.length > 5 ? [{ t: '+ …', kind: 'op' as const }] : []), { t: '=', kind: 'op' }, { t: String(x.sum), kind: 'ans' }], name: 'A total that doesn’t add up', headline: { they: `${t.id} says ${x.b.v} in all. The rows add up to ${x.sum}.`, you: `Your ${t.id} says ${x.b.v} in all. The rows add up to ${x.sum}.` }, explain: `The other column${ok === 1 ? ' adds' : 's add'} up to the total printed, and this one doesn't.`, innocent: 'Some people may be counted in the total but not in any row.', action: { they: 'Check the rows and the total, and correct the one that’s wrong.', ask: 'Ask whether anyone is counted in the total but not in a row.' }, correction: null, effect: { kind: 'other' }, numberText: `A total of ${x.b.v}`, resultText: t.id, weight: 'minor' }) }
  return { found, looked, what: 'Totals in tables' }
}
/** 1i. Follows the number of people through the study. */
export function people(c: Ctx): Result {
  const found: Raw[] = []; let looked = 0, joined: { n: number; at: Span } | null = null
  for (const h of match(c, new RegExp(`\\b${INT}\\s(?:\\w+\\s){0,2}?${PEOPLE}\\s(?:were|was)\\s(?:\\w+\\s)?(?:enrolled|recruited|randomi[sz]ed|randomly (?:assigned|allocated))`, 'i'))) if (['methods', 'results', 'abstract'].includes(h.s.section)) { const n = int(h.m[1]!); if (n > 9 && (!joined || (h.s.section === 'methods' && !c.key(joined.at.a) === false))) joined = { n, at: h.at(1) } }
  if (joined) {
    looked++; let end: { n: number; at: Span; name: string } | null = null
    for (const h of match(c, new RegExp(`\\b${INT}\\s(?:\\w+\\s){0,2}?${PEOPLE}?\\s?(?:were|was)\\s(?:included in the (?:final |main |primary )?analys[ie]s|analy[sz]ed)`, 'i'))) end = { n: int(h.m[1]!), at: h.at(1), name: c.where(h.a) }
    if (!end) for (const t of c.P.tables) { if (!t.sure) continue; const k = t.heads.findIndex((x, i) => i > 0 && new RegExp(`^\\s*(${PEOPLE}|n|number)\\s*$`, 'i').test(x)), r = dataRows(t).find(r => /^total\b/i.test(r.cells.find(z => z.c === 0)?.text ?? '')), q = r?.cells.find(z => z.c === k); if (k > 0 && q && cellNum(q.text) !== null) { end = { n: cellNum(q.text)!, at: { a: q.a, b: q.b }, name: t.id }; break } }
    const told = c.has(/drop(ped)?[- ]?outs?|withdr[ae]w|withdrawn|withdrawal|lost to follow|loss to follow|attrition|did not complete|discontinu|excluded|exclusion|missing data|incomplete|non-?respon|declined|refused|(had |was |were )no follow/i), inv = joined.n - (end?.n ?? joined.n)
    if (end && inv > 0 && inv < joined.n * .5 && !told) {
      const rate = shareOf(c, end.n)
      found.push({ key: 'people', check: 'people', label: 'likely', size: inv / joined.n, marks: [joined.at], evidence: [end.at], evidenceName: end.name, working: [{ t: String(joined.n), kind: 'num', at: joined.at }, { t: '−', kind: 'op' }, { t: String(end.n), kind: 'num', at: end.at }, { t: '=', kind: 'op' }, { t: String(inv), kind: 'ans' }], name: `${cap(words(inv))} ${inv === 1 ? 'person goes' : 'people go'} missing`, headline: `${joined.n} people joined. Only ${end.n} were counted.`, explain: `The paper doesn't say what happened to the other ${words(inv)}, or which groups they were in.`,
        innocent: "People often leave a study or miss the last visit. That would be ordinary, but the paper doesn't say so.", action: { they: 'Say how many people left each group, and why.', ask: 'Ask how many people left each group, and why.' }, correction: null, effect: { kind: 'people', missing: inv, of: joined.n, rate: rate === null ? undefined : [(100 * rate.n) / end.n, (100 * rate.n) / joined.n, (100 * (rate.n + inv)) / joined.n], word: rate?.word }, numberText: `${joined.n} joined`, resultText: `${end.n} were counted`, weight: 'trust' })
    }
  }
  return { found, looked, what: 'People enrolled against people counted' }
}
/** The count behind the main share, when a table gives it for everyone. */
function shareOf(c: Ctx, n: number): { n: number; word: string } | null { for (const t of c.P.tables) for (const r of dataRows(t)) if (/^total\b/i.test(r.cells.find(k => k.c === 0)?.text ?? '')) { const v = r.cells.filter(k => k.c > 0).map(k => cellNum(k.text)); const word = (t.heads[t.cols - 1] ?? '').trim().toLowerCase(); if (v.length === 2 && v[0] === n && v[1] !== null && /^[a-z]+ed$/.test(word)) return { n: v[1]!, word } } return null }

/** 1h, continued. The same quantity in the abstract and in the paper. */
export function repeats(c: Ctx, all: Interval[]): Result {
  const found: Raw[] = []; let looked = 0; const inAbs = all.filter(i => i.s?.section === 'abstract'), rest = all.filter(i => i.s?.section !== 'abstract'), eq = (a: Num, b: Num) => a.v === b.v || prints(a.v, b, 1e-9) || prints(b.v, a, 1e-9)
  const everywhere = c.T.slice(0).replace(/[−–]/g, '-')
  for (const i of inAbs) { looked++
    if (rest.some(r => eq(r.est, i.est) && eq(r.lo, i.lo) && eq(r.hi, i.hi))) continue
    const near = rest.filter(r => [eq(r.est, i.est), eq(r.lo, i.lo), eq(r.hi, i.hi)].filter(Boolean).length === 2 && Math.min(i.est.dp, r.est.dp) >= 1 && (i.ratio === null || r.ratio === null || i.ratio[i.ratio.length - 1] === r.ratio[r.ratio.length - 1])); if (new Set(near.map(r => `${r.est.v}|${r.lo.v}|${r.hi.v}`)).size !== 1) continue
    const r = near[0]!, k = !eq(r.est, i.est) ? 'est' : !eq(r.lo, i.lo) ? 'lo' : 'hi', a = i[k].s.trim(), b = r[k].s.trim(), at = k === 'est' ? i.estAt : i.ciAt, bt = k === 'est' ? r.estAt : r.ciAt; if (Math.abs(i[k].v - r[k].v) < 10 ** -Math.min(i[k].dp, r[k].dp) * 1.01) continue
    found.push(clash(c, a, b, at, bt, Math.min(1, Math.abs(i[k].v - r[k].v) / Math.max(1e-9, Math.abs(r[k].v))))); if (k !== 'est') found[found.length - 1]!.label = 'expert' }
  // Percentages and counts of people: the same words around a different number.
  const stop = new Set('the a an of in and or for to with was were is are that this from by at on as than had have has not no who which their its it be been'.split(' ')), bag = (s: string) => new Set((s.toLowerCase().match(/[a-z][a-z-]{2,}/g) ?? []).filter(w => !stop.has(w)))
  const grab = (ss: Sentence[]) => ss.flatMap(s => [...s.text.matchAll(/(?<![\d.,–-])(\d+(?:\.\d+)?)\s?%(?!\s?(CI|confidence))/g)].map(m => ({ s, v: num(m[1]!), at: { a: s.a + m.index, b: s.a + m.index + m[0].length }, w: bag(s.text.slice(Math.max(0, m.index - 70), m.index + 80)) })))
  const A = grab(c.body.filter(s => s.section === 'abstract')), B = grab(c.body.filter(s => s.section === 'results' || s.section === 'discussion'))
  for (const x of A) { looked++; if (new RegExp(`(?<![\\d.])${x.v.s.replace('.', '\\.')}\\d*(?![\\d])`).test(everywhere.slice(c.P.sections.find(s => s.name === 'abstract')!.b)) || B.some(y => prints(y.v.v, x.v) || prints(x.v.v, y.v))) continue
    const best = B.filter(y => y.w.size > 5).map(y => ({ y, j: [...x.w].filter(w => y.w.has(w)).length / Math.max(6, Math.min(x.w.size, y.w.size)) })).filter(k => k.j >= .8).sort((p, q) => q.j - p.j); if (!best.length || x.w.size < 7) continue; const y = best[0]!.y, one = [...x.s.text.matchAll(/%/g)].length === 1 && [...y.s.text.matchAll(/%/g)].length === 1; if (!one) continue
    found.push(clash(c, `${x.v.s}%`, `${y.v.s}%`, x.at, y.at, Math.abs(x.v.v - y.v.v) / 100)) }
  return { found, looked, what: 'Numbers in the abstract against the rest of the paper' }
}
const clash = (c: Ctx, a: string, b: string, at: Span, bt: Span, size: number): Raw => ({ key: `r${at.a}`, check: 'repeat', label: 'likely', size, marks: [at], evidence: [bt], evidenceName: c.where(bt.a), working: [{ t: a, kind: 'num', at }, { t: 'and', kind: 'op' }, { t: b, kind: 'num', at: bt }], name: 'Two versions of the same number', headline: { they: `The abstract says ${a}. ${there(c.where(bt.a))} ${b}.`, you: `Your abstract says ${a}. ${there(c.where(bt.a))} ${b}.` }, explain: 'Both seem to describe the same result, and the rest of the numbers around them match.', innocent: 'They could describe two slightly different analyses. The abstract doesn’t say so.', action: { they: 'Check which is right, and use it in both places.', ask: 'Ask which of the two numbers is right.' }, correction: null, effect: { kind: 'other' }, numberText: `${a} in the abstract`, resultText: `${b} in ${c.where(bt.a)}`, weight: 'trust', slight: size < .02 })
const there = (w: string) => (/^Table/.test(w) ? `${w} says` : /results|methods|discussion/i.test(w) ? `The ${w.toLowerCase()} section says` : 'The rest of the paper says')

/** 1g. An ordinary t-test can't have more degrees of freedom than people. */
export function freedom(c: Ctx): Result {
  const found: Raw[] = []; let looked = 0; const sizes: { n: number; at: Span }[] = []
  for (const h of match(c, new RegExp(`\\b(?:total of |sample of |N\\s?=\\s?)?${INT}\\s(?:\\w+\\s){0,2}?${PEOPLE}\\b|\\bN\\s?=\\s?${INT}`, ''))) { const i = h.m[1] ? 1 : 2; sizes.push({ n: int(h.m[i]!), at: h.at(i) }) }
  const top = Math.max(0, ...sizes.map(s => s.n)); if (!top || (c.T.match(/\b(mice|mouse|rats?|cells?|neurons?|flies|zebrafish|monkeys|animals|cultures?|replicates)\b/gi) ?? []).length > 8 || c.has(/mixed[- ](effects?|model)|multilevel|hierarchical|trials? (were|was)|per trial|observations/i)) return { found, looked, what: 'The number of people against the t-tests' }
  for (const h of match(c, /\bt\s?\(\s?(\d+)\s?\)\s?=\s?[-−]?\s?\d+\.\d+/)) { looked++; const df = Number(h.m[1]); if (df < top || df > top * 3) continue; const big = sizes.find(s => s.n === top)!
    found.push({ key: `df${h.a}`, check: 'freedom', label: 'expert', size: .1, marks: [h.at(1)], evidence: [big.at], evidenceName: c.where(big.at.a), name: 'More people in the test than in the study', headline: `The test uses at least ${df + 1} people, but the most the paper mentions is ${top}.`, explain: `The number in brackets after t depends on how many people were compared. For ${df}, there would have to be at least ${df + 1}.`, innocent: 'The test may have used several measurements for each person.', action: { they: 'Check the number in brackets, or say what was counted.', ask: 'Ask what was counted in this test.' }, correction: null, effect: { kind: 'other' }, numberText: `t(${df})`, resultText: `${top} people`, weight: 'minor' }) }
  return { found: found.slice(0, 2), looked, what: 'The number of people against the t-tests' }
}
/** 1h. Differences and their intervals inside a table. */
export function tableDifferences(c: Ctx): Result {
  const found: Raw[] = []; let looked = 0
  for (const t of c.P.tables) { if (!t.sure || t.cols < 4) continue; const d = t.heads.findIndex((x, i) => i > 2 && /\bdifference\b/i.test(x) && !/%|percent/i.test(x)); if (d !== 3) continue; const ci = t.heads.findIndex(x => /interval|\bCI\b/i.test(x)); let ok = 0; const bad: (() => Raw)[] = []
    for (const r of dataRows(t)) { if (!r.sure) continue; const g = (k: number) => { const q = r.cells.find(z => z.c === k), m = q?.text.match(/^[-−]?\d+(?:\.\d+)?/); return q && m ? { q, n: val(m[0]) } : null }, a = g(1), b = g(2), x = g(3); if (!a || !b || !x) continue; looked++
      const lo = a.n.lo - b.n.hi, hi = a.n.hi - b.n.lo; if (overlaps(lo, hi, x.n) || overlaps(-hi, -lo, x.n)) ok++; else bad.push(() => ({ key: `d${x.q.a}`, check: 'difference', label: 'likely', size: .2, marks: [{ a: x.q.a, b: x.q.b }], evidence: [{ a: a.q.a, b: a.q.b }, { a: b.q.a, b: b.q.b }], evidenceName: t.id, working: [{ t: a.n.s, kind: 'num', at: { a: a.q.a, b: a.q.b } }, { t: '−', kind: 'op' }, { t: b.n.s, kind: 'num', at: { a: b.q.a, b: b.q.b } }, { t: '=', kind: 'op' }, { t: (a.n.v - b.n.v).toFixed(a.n.dp), kind: 'ans' }], name: 'A difference that doesn’t match', headline: `${t.id} gives a difference of ${x.n.s}. The two groups differ by ${(a.n.v - b.n.v).toFixed(a.n.dp)}.`, explain: 'The other rows of the table do match.', innocent: 'The difference may be adjusted for other factors.', action: { they: 'Check the difference in this row.', ask: 'Ask whether this difference is adjusted.' }, correction: null, effect: { kind: 'other' }, numberText: `A difference of ${x.n.s}`, resultText: t.id, weight: 'minor' }))
      const q = ci > 0 ? r.cells.find(z => z.c === ci)?.text.match(new RegExp(`${DEC}\\s?(?:to|,|–|-)\\s?${DEC}`)) : null; if (q) looked++ }
    if (ok >= 2 && bad.length <= ok * .5) found.push(...bad.map(f => f())) }
  return { found, looked, what: 'Differences between groups in tables' }
}
export interface NumberResult { results: Result[]; found: Raw[]; intervals: Interval[]; looked: number }
export function runNumbers(P: Paper, c: Ctx = context(P)): NumberResult {
  const iv = intervals(c), results = [percentages(c), shareAgainstTable(c), pValues(c), freedom(c), intervalChecks(c, iv), effects(c), totals(c), tableDifferences(c), scales(c), people(c), repeats(c, iv)]
  return { results, found: results.flatMap(r => r.found), intervals: iv, looked: results.reduce((n, r) => n + r.looked, 0) }
}
export const countNumbers = (P: Paper) => (P.text.slice(0, P.sections.find(s => s.name === 'references')?.a ?? P.prose).match(/[-−]?\d+(?:[.,]\d+)*/g)?.length ?? 0) + (P.text.slice(P.prose).match(/[-−]?\d+(?:[.,]\d+)*/g)?.length ?? 0)
