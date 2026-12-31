/* Rounds 2 and 3, the second look, and what each mistake does to the main claims.
   The AI points at sentences. This code decides what may be shown, and does every calculation. */
import { screen, aiOrigin, grounded } from './gate'
import type { Claim, Finding, Label, Verdict } from '../findings/types'
import type { Sentence } from '../pdf/types'
import type { AiRequest, Line, Problem } from '../ai/tasks'
import { CHECKLIST, type Kind } from './paperwork'
import type { Ctx, Raw, Span } from './context'

export interface ClaimAnswer { claims: { claim: number; support: number; other: number; problem: string; why: string }[] }
export interface DesignAnswer { type: string; answers: { id: string; answer: 'yes' | 'no' | 'unclear'; line: number }[] }
export interface SkepticAnswer { answers: { id: string; explained: number; plausible: 'yes' | 'no' | 'unclear'; explanation: string }[] }
export interface Main { id: string; s: Sentence; span: Span; support: Sentence | null; other: Sentence | null; text: string; clause: string; ai: boolean }
type Book = Map<number, Sentence>

const STATS = /\d+(\.\d+)?\s?%|\bp\s?[=<>]|\bCI\b|\bt\s?\(|\bF\s?\(|ratio|significan|mean|difference|versus|\bvs\b|compared|higher|lower|more|fewer|improv|reduc|increas|associat/i
const bag = (s: string) => new Set((s.toLowerCase().match(/[a-z][a-z-]{3,}/g) ?? []).filter(w => !STOP.has(w)).map(w => w.replace(/(ations?|ings?|ed|es|s)$/, '')))
const STOP = new Set('that this with from were have been they their than then these those which when where while into onto over under after before between among about also only more most less such very each both other there here study studies result results found show shows showed shown significant significantly patients participants people group groups using used based data analysis'.split(' '))
export const overlap = (a: string, b: string) => { const A = bag(a), B = bag(b); if (!A.size || !B.size) return 0; return [...A].filter(w => B.has(w)).length / Math.min(A.size, B.size) }
const clean = (s: string) => s.replace(/\^\[?[\d,–\-\s]+\]?/g, '').replace(/\s\[[\d,\s–-]+\]/g, '').replace(/\s+/g, ' ').trim()
const strip = (s: string) => clean(s).replace(/^(conclusions?|results|findings|interpretation)\s+(?=[A-Z])/i, m => (/^[A-Z]/.test(m) ? '' : m)).replace(/^(background|objectives?|aims?|methods?|results?|findings?|conclusions?|interpretation|discussion|significance|importance)\s?[:.—–-]\s*/i, '')
const lines = (ss: Sentence[], max: number, room: number): { book: Book; lines: Line[] } => { const book: Book = new Map(), out: Line[] = []; let used = 0; for (const s of ss) { const t = clean(s.text).slice(0, 520); if (t.length < 15 || used + t.length > room || out.length >= max) continue; used += t.length; const n = out.length + 1; book.set(n, s); out.push({ n, t }) } return { book, lines: out } }

/** Publishing details that sit inside or beside an abstract. */
const DETAILS = /^(article (history|info)|received|accepted|available online|keywords?|editors?:|citation:|copyright|©|e-?mail|corresponding)|creativecommons|open access article|@/i
/** Chooses what to send for the claims: title, abstract, conclusion, and the results most like them. */
export function claimsRequest(c: Ctx): { req: AiRequest; book: Book } {
  const S = c.body, title: Sentence = { a: c.P.title[0], b: c.P.title[1], text: c.T.slice(...c.P.title), section: 'title' }, abs = S.filter(s => s.section === 'abstract' && !DETAILS.test(s.text)).slice(0, 16), con = S.filter(s => s.section === 'conclusion').slice(0, 5), end = con.length ? [] : S.filter(s => s.section === 'discussion').slice(-3), key = [...abs, ...con].map(s => s.text).join(' ')
  const res = S.filter(s => s.section === 'results' && STATS.test(s.text) && s.text.length < 520).map(s => ({ s, k: overlap(s.text, key) + (/\bp\s?[=<>]|\bCI\b/i.test(s.text) ? .35 : 0) + (/\d/.test(s.text) ? .15 : 0) })).sort((a, b) => b.k - a.k).slice(0, 12).map(x => x.s).sort((a, b) => a.a - b.a)
  const made = lines([title, ...abs, ...con, ...end, ...res], 40, 8200); return { req: { task: 'claims', lines: made.lines }, book: made.book }
}
export function designRequest(c: Ctx, kind: Kind): { req: AiRequest; book: Book } | null {
  const qs = CHECKLIST[kind]; if (!qs.length) return null; const R = /random|assign|allocat|conceal|blind|mask|unaware|did not know|baseline|at the start|alike|control|comparison|intention|analy[sz]ed|group they|primary|outcome|sample size|power|adjust|confound|missing|exclu|recruit|consecutive|eligib|enrol|respon|valid|questionnaire|reference standard|search|databases|quality|heterogene|publication bias|withdr|lost to|drop/i
  const made = lines(c.body.filter(s => ['methods', 'results', 'abstract'].includes(s.section) && R.test(s.text)).sort((a, b) => (a.section === 'methods' ? 0 : 1) - (b.section === 'methods' ? 0 : 1) || a.a - b.a).slice(0, 26), 24, 4600); if (made.lines.length < 3) return null
  return { req: { task: 'design', lines: made.lines, questions: qs.map(q => ({ id: q.id, text: q.q })) }, book: made.book }
}
const near = (c: Ctx, a: number, n: number) => { const i = c.body.findIndex(s => s.a <= a && s.b >= a); return i < 0 ? [] : c.body.slice(Math.max(0, i - n), i + n + 1) }
export function skepticRequest(c: Ctx, raws: Raw[]): { req: AiRequest; book: Book } | null {
  const list = raws.slice(0, 8); if (!list.length) return null; const pick = new Set<Sentence>(); for (const r of list) { for (const m of r.marks.slice(0, 2)) near(c, m.a, 1).forEach(s => pick.add(s)); if (r.evidence[0]) near(c, r.evidence[0].a, 0).forEach(s => pick.add(s)) }
  for(const r of list) for(const m of [...r.marks,...r.evidence]) {
    if(m.a>=c.P.prose) {
      const t=c.P.tables.find(t=>t.rows.some(k=>k.cells.some(q=>q.a<=m.a && q.b>m.a)))
      const row=t?.rows.find(k=>k.cells.some(q=>q.a<=m.a && q.b>m.a))
      const a=row?.cells[0]?.a,b=row?.cells.at(-1)?.b
      if(t && a!==undefined && b!==undefined)pick.add({a,b,text:c.T.slice(a,b),section:t.id})
    }
  }
  const clues = [...pick].map(s=>s.text).join(' ')
  const extra = c.P.tables.flatMap(t=>t.rows.flatMap(row=>{ const a=row.cells[0]?.a,b=row.cells.at(-1)?.b
    return a && b ? [{a,b,section:t.id,text:c.T.slice(a,b)}] : [] }))
  const relevant=[...c.body,...extra].filter(s=>!pick.has(s)).map(s=>({s,score:overlap(s.text,clues)+(/adjust|subgroup|excluded|denominator|rounding|one.sided|control|missing|weight/i.test(s.text)?.4:0)})).sort((a,b)=>b.score-a.score)
  for(const {s,score} of relevant.slice(0,10)) if(score>.2) pick.add(s)
  for (const s of c.body) if (pick.size < 26 && /(one|two)[- ](sided|tailed)|rounded|rounding|missing|not all|excluded|withdr|adjusted|welch|subgroup|denominator|did not (answer|complete)|more than one|weighted/i.test(s.text)) pick.add(s)
  const made = lines([...pick], 26, 4800); if (!made.lines.length) return null
  return { req: { task: 'skeptic', lines: made.lines, problems: list.map((r): Problem => ({ id: r.key.slice(0, 24), text: r.check==='deep'?'deep-'+r.key.split('-')[1]:r.check })) }, book: made.book }
}

/** Without the AI: the sentences that state a conclusion in the abstract. */
const NOT_CLAIM = /^(article (history|info)|editors?:|highlights|trial registration|registration|keywords?|funding|data availability|competing|conflicts?|copyright|doi|received|accepted|published|available online|e-?mail|abbreviations?|the (authors?|funders?)|this is an open access)|creativecommons|open access article|reports? grants|competing interests|no specific funding|\bdoi[:.]|@|resource centre|\b(aimed|aims|sought|objectives? (was|were|is)) to\b/i
export function plainClaims(c: Ctx): Main[] {
  const fit = (s: Sentence) => s.text.length > 40 && s.text.length < 400 && !NOT_CLAIM.test(s.text), tail = c.body.filter(s => s.section === 'abstract').filter(fit).slice(-3), con = c.body.filter(s => s.section === 'conclusion').filter(fit).slice(0, 1); return [...tail, ...con].map((s, i) => main(c, `c${i + 1}`, s, null, null, false))
}
const SAYS = '(?:show(?:s|ed|n)?|f(?:ind|inds|ound)|suggest(?:s|ed)?|indicate[sd]?|demonstrate[sd]?|reveal(?:s|ed)?|confirm(?:s|ed)?|conclude[sd]?|highlight(?:s|ed)?|observed?|report(?:ed)?|noted?|support(?:s|ed)?|provide[sd]?)'
/** The claim as it reads after "The paper doesn't show that". Empty if the sentence can't be turned into one safely. */
export function clauseOf(t: string, c: Pick<Ctx, 'T'>): string {
  let cl = t.replace(/[.;]\s*$/, '').replace(/^(what this study adds|the new|new findings?|key points?)\s?:\s*/i, '').replace(/^(in (conclusion|summary)|overall|therefore|thus|taken together|to conclude|importantly|finally|additionally|moreover|furthermore|in addition|however|also|notably|more important(ly)?),?\s+/i, '')
  const that = cl.match(new RegExp(`^(?:[^.;:]{0,90}?\\b)?${SAYS}(?: \\w+ly)?(?: \\w+){0,2}? that (?!was|were|is|are|had|have|has)\\s*`, 'i')), lead = /^(we|our|these|this|the|their|it|results?|findings?|data|analys[ie]s|here)\b/i.test(cl)
  if (that && lead) cl = cl.slice(that[0].length)
  else if (/^(we|our|here,? we)\b/i.test(cl) || new RegExp(`^(the |these |this |present |current )*(present |current )?(results?|study|findings?|data|analys[ie]s|evidence)\\b[^,;]{0,40}\\b${SAYS}\\b`, 'i').test(cl)) return ''
  if (!/\b(is|are|was|were|has|have|had|can|may|might|could|does|did|do|appears?|seems?|remains?|leads?|led|causes?|works?|worked|shows?|showed|differs?|differed|declined|fell|rose|[a-z]{3,}(ed|es))\b/i.test(cl) && !/\b(improves?|reduces?|increases?|decreases?|affects?|predicts?|protects?|prevents?)\b/i.test(cl)) return ''
  const w = cl.split(/[\s,]/)[0]!; if (/^[A-Z][a-z]*$/.test(w) && (new RegExp(`[a-z,] ${w.toLowerCase()}\\b`).test(c.T) || /^(The|A|An|In|After|Among|There|Of|No|Most|More|Compared|Both|All|Patients|Participants|People|This|These)$/.test(w))) cl = cl[0]!.toLowerCase() + cl.slice(1)
  return cl
}
function main(c: Ctx, id: string, s: Sentence, support: Sentence | null, other: Sentence | null, ai: boolean): Main {
  const t = strip(s.text), off = Math.max(0, s.text.length - s.text.replace(/^(background|objectives?|aims?|methods?|results?|findings?|conclusions?|interpretation|discussion|significance|importance)\s?[:.—–-]\s*/i, '').length), cl = clauseOf(t, c)
  return { id, s, span: { a: s.a + off, b: s.b - (/[.]$/.test(s.text) ? 1 : 0) }, support, other, text: t.replace(/\.$/, ''), clause: cl, ai }
}
/** Accepts only claims that point at real sentences in the right part of the paper. */
export function readClaims(c: Ctx, a: ClaimAnswer, book: Book): { claims: Main[]; problems: Raw[] } {
  const claims: Main[] = [], problems: Raw[] = [], used = new Set<Sentence>()
  for (const x of a.claims) {
    let s = book.get(x.claim), from: Sentence | null = null
    // Pointed at a result instead of the claim it supports: use the closest sentence in the title, abstract or conclusion.
    if (s && s.section !== 'title' && !c.key(s.a) && s.section !== 'discussion') { const r = s; from = r; s = [...book.values()].filter(k => (k.section === 'title' || c.key(k.a)) && !used.has(k)).map(k => ({ k, o: overlap(k.text, r.text) })).filter(k => k.o >= .4).sort((p, q) => q.o - p.o)[0]?.k }
    if (!s || used.has(s) || !(s.section === 'title' || c.key(s.a) || s.section === 'discussion') || s.text.length > 520 || /\?$/.test(s.text)) continue
    if (/^(we|this study|the study)\s(\w+ly\s)?(performed|conducted|used|included|collected|recruited|enrolled|analy[sz]ed|reviewed|searched|measured|assigned|interviewed|compared)\b/i.test(strip(s.text)) && !/\b(found|show|observed|revealed|was|were|higher|lower|associat|improv|reduc|increas)/i.test(s.text.replace(/^\S+\s+\S+\s+\S+/, ''))) continue
    if (/^(we (aimed|aim|sought|investigated|examined|tested)|the (aim|objective|purpose)|objective|aim)/i.test(strip(s.text)) || /\b(is|are|remains?|remained|was|were) (still |largely |mostly |currently |poorly )*(unknown|unclear|understood|debated|controversial)\b/i.test(s.text) || (claims.some(k => overlap(k.s.text, s.text) > .8))) continue
    used.add(s); let sup = book.get(x.support) ?? from; if (sup === s || (sup && c.key(sup.a) && s.section === 'title')) sup = sup === s ? null : sup; if (sup && overlap(sup.text, s.text) < .12) sup = null
    let oth = book.get(x.other) ?? null; if (oth === s || oth === sup || (oth && overlap(oth.text, s.text) < .2) || (oth && c.key(oth.a))) oth = null
    if (claims.some(k => (sup && k.support === sup && overlap(k.s.text, s.text) >= .3) || overlap(k.s.text, s.text) > .62)) continue
    const m = main(c, `c${claims.length + 1}`, s, sup, oth, true); claims.push(m); const r = claimProblem(c, m, x.problem, x.why); if (r) problems.push(r); if (claims.length === 5) break
  }
  return { claims, problems }
}
const CAUSE = /\b(caus\w+|leads? to|led to|results? in|resulted in|increases?|reduces?|improves?|prevents?|protects?|impacts?|affects?|due to|because of|attributable|enhances?|decreases?|lowers?|worsens?)\b/i, NONE = /\b(no (effect|difference|association|benefit|impact|link|relationship)|did not (affect|differ|improve|reduce|increase|change|influence)|does not (affect|improve|reduce|increase|change)|not (associated|related|effective)|equivalent|as (effective|good) as|ineffective)\b/i
function claimProblem(c: Ctx, m: Main, type: string, why: string): Raw | null {
  const t = m.text, watched = /cohort|observational|cross-sectional|case-control|retrospective|survey|registry|surveillance/i.test(c.T.slice(0, c.P.prose)) && !/randomi[sz]ed (controlled )?trial|randomly (assigned|allocated)/i.test(c.P.sentences.filter(s => ['abstract', 'methods'].includes(s.section)).map(s => s.text).join(' ')), quoted = `${m.s.text} ${m.support?.text ?? ''}`
  const w = why.trim(), okWhy = w.length > 12 && w.length < 260 && !/fraud|mislead|dishonest|fabricat|manipulat|\bfalse\b|\blie/i.test(w) && (w.match(/\d+(\.\d+)?/g) ?? []).every(n => quoted.includes(n))
  const rows: Record<string, { ok: boolean; name: string; head: string; explain: string; inn: string; they: string; ask: string }> = {
    cause_from_link: { ok: watched && CAUSE.test(t) && !/associat|correlat|\blink/i.test(t), name: 'A cause, from a study that shows a link', head: 'The claim says one thing causes another. This kind of study can show only a link.', explain: 'The study watched what happened to people. It didn’t assign them to groups, so something else could explain the result.', inn: 'The authors may mean only that the two go together.', they: 'Say that the two are linked, or explain why other causes can be ruled out.', ask: 'Ask how other causes were ruled out.' },
    no_effect_from_non_significant: { ok: NONE.test(t) && !/significant/i.test(t) && !!m.support && /significan|\bp\s?[=>]|\bCI\b/i.test(m.support.text), name: '“No effect”, from an unclear result', head: 'The claim says there is no effect. The result only failed to show one.', explain: 'A result that isn’t significant can mean there is no effect, or that the study was too small to see it.', inn: 'The study may have been large enough to rule out an effect that matters.', they: 'Say that no clear effect was found, or show that a meaningful one can be ruled out.', ask: 'Ask whether the study was large enough to rule out an effect that matters.' },
    wider_than_sample: { ok: okWhy && !!m.support, name: 'A claim about more people than were studied', head: 'The claim covers more people than the study did.', explain: w, inn: 'The people studied may be typical of the wider group.', they: 'Say who the result applies to.', ask: 'Ask why the result should apply more widely.' },
    stronger_than_result: { ok: okWhy && !!m.support && overlap(m.support.text, t) > .25, name: 'A claim that is stronger than its result', head: 'The claim sounds more certain than the result behind it.', explain: w, inn: 'The authors may be relying on other results in the paper.', they: 'Match the wording to the result.', ask: 'Ask what else supports the wording.' },
    secondary_as_main: { ok: okWhy && /secondary|subgroup|post[- ]hoc|exploratory/i.test(c.T.slice(0, c.P.prose)) && !!m.support, name: 'A side result, given as the main one', head: 'The claim rests on a side result.', explain: w, inn: 'The side result may have been planned from the start.', they: 'Say that this was not the main outcome.', ask: 'Ask whether this result was planned.' },
    no_direct_comparison: { ok: okWhy && /more|less|greater|higher|lower|stronger|than|unlike|only in|but not/i.test(t), name: 'Two results called different', head: 'Two results are called different without being compared.', explain: w, inn: 'The comparison may be reported somewhere else in the paper.', they: 'Compare the two directly, and give the result.', ask: 'Ask for a direct comparison.' },
    not_in_results: { ok: !m.support && !c.body.some(s => s.section === 'results' && overlap(s.text, t) > .45) && /\d/.test(t), name: 'A claim with no result behind it', head: 'We couldn’t find a result in the paper that supports this claim.', explain: 'We looked for a matching result in the results section and didn’t find one.', inn: 'It may be shown in a figure, or in a separate file.', they: 'Add the result, or remove the claim.', ask: 'Ask where the result is reported.' },
  }
  const r = rows[type]; if (!r?.ok || !grounded(w,quoted)) return null
  return { key: `a${m.s.a}`, check: `claim-${type}`, label: 'expert', size: .1, marks: [m.s], evidence: m.support ? [{ a: m.support.a, b: m.support.b }] : [], evidenceName: m.support ? c.where(m.support.a) : '', name: r.name, headline: r.head, explain: r.explain, innocent: r.inn, action: { they: r.they, ask: r.ask }, correction: null, effect: { kind: 'other' }, numberText: r.name, resultText: m.support ? clean(m.support.text).slice(0, 90) : '', weight: 'trust', needs: 'claims' }
}
export function readDesign(c: Ctx, kind: Kind, a: DesignAnswer, book: Book): { found: Raw[]; items: string[] } {
  const found: Raw[] = []; if (a.type !== kind && a.type !== 'unclear' && !(kind === 'trial' && a.type === 'experiment') && !(kind === 'experiment' && a.type === 'trial')) return { found, items: [] }
  const items = CHECKLIST[kind].map(q => { const x = a.answers.find(k => k.id === q.id), s = x ? book.get(x.line) : undefined, told = x && x.answer !== 'unclear' && s
    if (told && q.bad === x.answer && q.head && NEG.test(s.text)) found.push({ key: `q-${q.id}`, check: 'design', label: 'expert', size: .1, marks: [{ a: s.a, b: s.b }], evidence: [], evidenceName: '', name: q.name!, headline: q.head, explain: q.why!, innocent: q.inn!, action: { they: q.they!, ask: q.ask! }, correction: null, effect: { kind: 'other' }, numberText: q.name!, resultText: '', weight: q.heavy ? 'trust' : 'minor', needs: 'claims' })
    return q.item + (told ? '' : ': not clear from the paper') })
  return { found, items }
}
const NEG = /\b(not|no|without|open[- ]label|unblinded|unmasked|never|neither|nor|differed|different|per[- ]protocol|completers?|single[- ]arm|imbalance)\b/i

/** The second look can lower or drop a problem. It can never raise one, and it can't drop one that code has proven. */
export function secondLook(raws: Raw[], a: SkepticAnswer, book: Book): { kept: Raw[]; dropped: { key: string; why: string }[] } {
  const dropped: { key: string; why: string }[] = []
  const kept = raws.flatMap(r => { const x = a.answers.find(k => k.id === r.key.slice(0, 24)); if (!x) return aiOrigin(r) ? [] : [r]; const s = book.get(x.explained), real = !!s && EXPLAINS.test(s.text) && !r.marks.some(m => m.a >= s.a && m.a < s.b), says = x.explanation.trim(), fine = says.length > 15 && says.length < 240 && !/fraud|mislead|dishonest|\bfalse\b/i.test(says) && !/\d/.test(says)
    if (r.label === 'proven') return [r] // arithmetic stands
    if (real || x.explained>0 && aiOrigin(r)) { dropped.push({ key: r.key, why: 'explained' }); return [] }
    const ai = aiOrigin(r); if (x.plausible === 'yes') { dropped.push({ key: r.key, why: 'likely explanation' }); return [] }
    if (ai && (x.explained && !s || !fine || !grounded(says,''))) return []
    return [{ ...r, reviewed:true, label: x.plausible === 'unclear' && r.label === 'likely' ? 'expert' as const : r.label, innocent: (ai || x.plausible==='unclear') && fine && grounded(says,'') ? says.replace(/\.?$/, '.') : r.innocent }] })
  return { kept, dropped }
}
const EXPLAINS = /because|due to|excluded|missing|not (all|available|answer|complete)|one[- ](sided|tailed)|adjusted|rounded|rounding|more than one|withdr|declin|weighted|subset|only \d+/i

export interface Judged { raw: Raw; claim: Main | null; verdict: Verdict; firm: boolean; why: string; affects: Finding['affects']; label: Label }
/** Finds which claim a problem touches, corrects the number, and follows it upward. */
export function judge(c: Ctx, raws: Raw[], claims: Main[], checked: boolean): Judged[] {
  return screen(c,raws).map(r => {
    const inside = (s: Sentence | null, m: Span) => !!s && m.a >= s.a && m.a < s.b, text = r.marks[0] ? c.body.find(s => inside(s, r.marks[0]!))?.text ?? '' : '', number = claims.find(k => r.marks.some(m => inside(k.s, m))) ?? null
    let claim: Main | null = number, direct = !!number; const p = r.effect.kind === 'p' || r.effect.kind === 'interval'
    if (!claim && checked && r.weight !== 'minor' || (!claim && p && r.effect.kind === 'p' && r.effect.crossed)) { claim = claims.find(k => [...r.marks, ...r.evidence].some(m => inside(k.support, m))) ?? null; direct = !!claim
      if (!claim && p) { const best = claims.map(k => ({ k, o: overlap(k.text, text) })).sort((a, b) => b.o - a.o)[0]; if (best && best.o >= .5) { claim = best.k } } }
    if (!claim && checked && r.check === 'people') claim = claims.find(k => /%|\bmost\b|\bmajority\b|\bhalf\b/.test(k.text)) ?? null
    if (!claim && checked && r.check === 'many') { claim = claims.filter(k => /than|more|better|differ|effect|improv|reduc/i.test(k.text) && !/^\D*\d+(\.\d+)?%/.test(k.text))[0] ?? null }
    if (!claim && checked && r.check === 'design' && r.weight === 'trust') claim = claims[0] ?? null
    if (r.check === 'missing') claim = null
    // A wrong number in the title, abstract or conclusion counts, whether or not the sentence was picked out as a claim.
    const keyed = !claim && r.check !== 'missing' && !r.slight && r.marks.some(m => c.key(m.a)); if (keyed && !checked) { const s = c.body.find(k => r.marks.some(m => c.key(m.a) && inside(k, m))); if (s) { claim = main(c, 'k', s, null, null, false); direct = true } }
    const isNumber = !!number || (keyed && !checked)
    // A small slip stays small, even in the abstract, unless it changes what the claim says.
    const where = claim && !(r.slight && !(r.effect.kind === 'p' && r.effect.crossed)), out = (verdict: Verdict, firm: boolean, why: string, affects: Finding['affects']): Judged => ({ raw: r, claim: where || verdict !== 'stands' ? claim : claim, verdict, firm, why, affects, label: r.label })
    if (!claim) return out('stands', false, !checked ? 'It isn’t in the abstract or the conclusion, where the main claims are.' : (r.weight === 'minor' && !keyed) || r.slight ? `This affects only one detail${text ? ' of the paper' : ''}. No main claim rests on it.` : 'We couldn’t link this to a main claim, but it makes the results harder to rely on.', (r.weight === 'trust' || keyed) && !r.slight ? 'trust' : 'minor')
    const alone = checked && claim.ai && !claim.other, e = r.effect, affects: Finding['affects'] = isNumber ? 'claim' : direct ? 'result' : 'trust'
    if (r.slight && !(e.kind === 'p' && e.crossed)) return out('stands', true, 'The corrected number says the same thing.', 'minor')
    if (e.kind === 'share') { if (e.close) return out('weaker', false, `With ${e.now.toFixed(1).replace(/\.0$/, '')}% in place of ${e.was}%, the claim needs a small correction.`, affects)
      const none = c.has(/no (untreated|control|comparison) group|was no untreated/i); return out('no', r.label === 'proven' && !!r.correction && direct && alone, `The paper supports ${e.now.toFixed(0)}%, not ${e.was}%.${none && /improv|better|recover/i.test(claim.text) ? ' That people improved at all is a separate point, and there was no untreated group to compare them with.' : ' The number needs correcting before the claim can stand as written.'}`, affects) }
    if (e.kind === 'p') { const show = e.now < .001 ? 'below .001' : e.now.toFixed(3).replace(/^0/, ''); if (!e.crossed) return out('stands', true, 'The corrected value is on the same side of the cut-off, so the claim reads the same way.', 'minor')
      if (e.now >= e.alpha) { const firm = r.label === 'proven' && e.backed && direct && alone; return out('no', firm, `With p = ${show}, this paper doesn't show that ${claim.clause && claim.clause.length < 130 ? claim.clause : 'this is so'}. It may still be true${alone ? ', but we found nothing else in the paper that supports it' : ''}.`, direct ? 'result' : affects) }
      return out('stands', false, 'The corrected value makes the result stronger, not weaker. The claim may need rewording.', affects) }
    if (e.kind === 'people') { if (e.rate) return out('weaker', false, `The overall rate barely moves. If all ${count(e.missing)} had ${e.word} it would be ${e.rate[2].toFixed(0)}%, and if none had it would be ${e.rate[1].toFixed(0)}%. ${claims.length > 1 ? 'The comparison between groups is less certain, because the paper doesn’t say which groups they were in.' : ''}`.trim(), 'trust'); return out('unclear', false, 'The paper doesn’t say enough about the missing people to tell.', 'trust') }
    if (r.check === 'many') return out('weaker', false, 'A stricter cut-off would make this comparison less certain.', 'trust')
    if (e.kind === 'interval') return out('unclear', false, 'The result and its interval can’t both be right, and the paper doesn’t show which one is.', affects)
    if (r.check === 'repeat') return out('unclear', false, 'The paper gives two values, and doesn’t show which one is right.', affects)
    if (r.check.startsWith('claim-')) return out(r.check === 'claim-not_in_results' ? 'unclear' : 'weaker', false, r.check === 'claim-not_in_results' ? 'Without the result, there’s no way to tell.' : 'The result behind it may still be right, but the claim should be worded more carefully.', 'claim')
    return out('weaker', false, 'The claim has less support than it seems to.', affects)
  })
}
const count = (n: number) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n)
/** Order: effect on a main claim, then certainty, then place, then size. */
export function rank(c: Ctx, j: Judged[]): Judged[] {
  const v = { no: 3, weaker: 2, unclear: 2, stands: 0 }, a = { claim: 3, result: 3, trust: 1, minor: 0 }, l = { proven: 2, likely: 1, expert: 0 }, place = (x: Judged) => { const m = x.raw.marks[0]; if (!m) return 9; const w = c.where(m.a); return w === 'Abstract' || w === 'First page' ? 0 : w === 'Conclusion' ? 1 : /^(Table|Results)/.test(w) ? 2 : w === 'Discussion' ? 3 : 4 }
  return [...j].sort((x, y) => (x.raw.check === 'missing' ? 1 : 0) - (y.raw.check === 'missing' ? 1 : 0) || (a[y.affects] > 1 ? 10 : 0) + (y.claim ? v[y.verdict] : 0) + (y.firm ? 1 : 0) - ((a[x.affects] > 1 ? 10 : 0) + (x.claim ? v[x.verdict] : 0) + (x.firm ? 1 : 0)) || l[y.label] - l[x.label] || place(x) - place(y) || y.raw.size - x.raw.size)
}
export const publicClaim = (m: Main, anchor: string, result: string | null): Claim => ({ id: m.id, anchor, result, text: m.text, resultText: m.support ? clean(m.support.text).slice(0, 110) : '', clause: m.clause, alone: !m.other })
