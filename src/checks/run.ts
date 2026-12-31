/* Runs everything, in order, and hands back a report after the number checks and again at the end.
   `ask` and the lookups are passed in, so tests can use stored answers. */
import type { Checked, Report, Unchecked } from '../findings/types'
import { validAnswer, type AiRequest } from '../ai/tasks'
import type { PageIn, Paper } from '../pdf/types'
import { LIST_DATE } from '../lookups/list-date'
import { listed, shard } from '../lookups/list'
import { readPaper } from '../pdf/layout'
import { claimsRequest, designRequest, judge, plainClaims, rank, readClaims, readDesign, secondLook, skepticRequest, type ClaimAnswer, type DesignAnswer, type Main, type SkepticAnswer } from './claims'
import { context, type Raw } from './context'
import { countNumbers, runNumbers } from './numbers'
import { KIND_NAME, kindOf, manyTests, missing } from './paperwork'
import { build, type Meta } from './report'
import { otherTrialNumbers, planChanged, readRefs, retracted, trialNumbers, type RefOut, type TrialRecord, surname } from '../lookups/lookups'
export type AiReply = { answer: unknown; usage: { input: number; output: number }; model: string; prompts: string } | { error: 'used-up' | 'failed' }
export interface Services { ask?(r: AiRequest): Promise<AiReply>; refs?(items: { id: number; doi?: string; text?: string; author?: string; year?: number }[]): Promise<RefOut | null>; trial?(id: string): Promise<TrialRecord | null>; list?(): Promise<Uint8Array | null>; listIds?(shard: number): Promise<Record<string, string[]> | null> }
export type Step = { step: 'numbers'; n: number } | { step: 'math'; n: number; at: { page: number; x: number; y: number }[] } | { step: 'claims'; n: number } | { step: 'refs'; n: number } | { step: 'again' }
export interface Log { dropped: { key: string; why: string }[]; usage: { task: string; input: number; output: number }[]; answers: Record<string, unknown> }
export interface Done { report: Report; log: Log }
export async function check(pages: PageIn[], file: { id: string; name: string; date: number }, s: Services, on: { step?(x: Step): void; early?(r: Report, log: Log): void; madeUp?: boolean } = {}, site = '1.0'): Promise<Done> {
  const P: Paper = readPaper(pages), c = context(P), nums = runNumbers(P, c), n = countNumbers(P), log: Log = { dropped: [], usage: [], answers: {} }, prose = plainClaims(c)
  const meta: Meta = { paperId: file.id, fileName: file.name, date: file.date, numbers: n, calculations: nums.looked, references: readRefs(P).length, version: { site, prompts: '', model: '' } }
  on.step?.({ step: 'numbers', n })
  const numbers: Checked = { name: 'Numbers', summary: `${nums.looked} ${nums.looked === 1 ? 'calculation' : 'calculations'}`, items: nums.results.filter(r => r.looked).map(r => `${r.what} (${r.looked})`) }
  const gaps: Unchecked[] = []; if (P.imagePages.length) gaps.push({ what: P.imagePages.length === 1 ? `Page ${P.imagePages[0]}` : `Pages ${P.imagePages.slice(0, 8).join(', ')}`, why: 'We found no text there to read. It may be a picture.' })
  const figs = new Set([...P.text.matchAll(/(?:^|\n)(?:Figure|FIGURE|Fig\.?)\s?(\d{1,2})\b/g)].map(m => Number(m[1]))); if (figs.size) gaps.push({ what: figs.size === 1 ? `Figure ${[...figs][0]}` : `${figs.size} figures`, why: 'We can compare some pictures and drawn charts. We can’t read values from photographs.' })
  for (const t of P.tables) {
    const cells = t.rows.filter(r => !r.head).flatMap(r => r.cells)
    const lost = cells.filter(q => q.read === 'conflict'), single = cells.filter(q => q.read === 'single')
    if (lost.length) gaps.push({ what:t.id, why:'The two readings differed. We left out '+lost.map(q => 'row '+(q.r+1)+', column '+(q.c+1)).slice(0,6).join(' and ')+'.' })
    if (single.length) gaps.push({ what:t.id, why:'We could read '+single.length+' cells only once. We can’t confirm those numbers.' })
  }
  const poor = P.tables.filter(t => !t.sure); if (poor.length) gaps.push({ what: [...new Set(poor.map(t => t.id))].slice(0, 6).join(', '), why: `We couldn’t line up every row and column, so ${poor.length === 1 ? 'it was' : 'they were'} checked only in part.` })
  const named = new Set([...P.text.slice(0, P.prose).matchAll(/\b(?:Table|TABLE)\s?(\d{1,2})\b/g)].map(m => Number(m[1]))), have = new Set(P.tables.map(t => Number(t.id.replace(/\D/g, '')))), lost = [...named].filter(k => !have.has(k) && k < 20).sort((a, b) => a - b); if (lost.length) gaps.push({ what: lost.length === 1 ? `Table ${lost[0]}` : `Tables ${lost.slice(0, 6).join(', ')}`, why: 'We couldn’t read it as a table. It may be a picture, sideways, or in a separate file.'.replace('it as a table', lost.length === 1 ? 'it as a table' : 'them as tables').replace('It may', lost.length === 1 ? 'It may' : 'They may') })
  const loose = [...P.text.slice(0, P.prose).matchAll(/\battend(?:ed|ance)\b[^.]{0,30}?\d+\s?%[^.]*/gi)]; if (loose.length && !/\d+\s?(\/|of)\s?\d+/.test(loose[0]![0])) gaps.push({ what: 'Attendance', why: 'The paper gives percentages, but not the counts behind them.' })

  const early = build(c, rank(c, judge(c, nums.found, prose, false)), prose, meta, { checked: [numbers], unchecked: gaps, claimsBy: s.ask ? 'checked' : 'off', stage: 'numbers' })
  on.step?.({ step: 'math', n: nums.looked, at: early.findings.flatMap(f => f.marks.slice(0, 1)).map(m => early.anchors[m]!).filter(Boolean).slice(0, 12).map(a => ({ page: a.page, x: a.rects[0]!.x + a.rects[0]!.w, y: a.rects[0]!.y + a.rects[0]!.h - early.pages[a.page - 1]!.top })) })
  on.early?.(early, log)

  const kind = kindOf(c); let claims: Main[] = prose, found: Raw[] = [...nums.found], by: Report['claimsBy'] = s.ask ? 'checked' : 'off'; const checked: Checked[] = [numbers]
  const ask = async <T>(name: string, r: AiRequest): Promise<T | null> => { if (!s.ask || by !== 'checked') return null; const x = await s.ask(r).catch((): AiReply => ({ error: 'failed' })); if ('error' in x) { if (x.error === 'used-up') by = 'used-up'; else if (name === 'claims') by = 'failed'; return null } if(!validAnswer(r.task,x.answer,r))return null; log.usage.push({ task: name, ...x.usage });  meta.version = { site, prompts: x.prompts, model: x.model }; return x.answer as T }

  const refs = readRefs(P), nct = trialNumbers(P); if (s.refs || on.madeUp) on.step?.({ step: 'refs', n: refs.length })
  const refWork = (async () => { // the lookups run alongside
    const out: Raw[] = [], list: Checked[] = [], miss: Unchecked[] = []
    if (on.madeUp) { miss.push({ what: `The ${refs.length} references`, why: 'They’re made up for this sample, so there are no records to look up.' }, { what: 'The original plan for the trial', why: 'A made-up trial has no public record to compare it with.' }); return { out, list, miss } }
    if (refs.length && !s.refs) miss.push({ what: `The ${refs.length} references`, why: 'Looking up references is switched off in settings.' })
    if (refs.length && s.refs) {
      // Every reference is compared with the public list of retracted papers on this device. Those with an identifier, and any title on the list, are also looked up.
      const list0 = s.list ? await s.list().catch(() => null) : null, onList = new Map(list0 ? refs.map(r => [r.id, listed(list0, r.text)] as const).filter(x => x[1]) : []), got: RefOut = { found: [], failed: 0 }, withDoi = refs.filter(r => r.doi), rest = list0 ? [] : refs.filter(r => !r.doi).slice(0, 18), batch = <T,>(a: T[], k: number) => Array.from({ length: Math.ceil(a.length / k) }, (_, i) => a.slice(i * k, i * k + k)); let dead = 0
      const ask1 = async (b: { id: number; doi?: string; text?: string; author?: string; year?: number }[]) => { if (dead > 1) { got.failed += b.length; return } const x = await s.refs!(b).catch(() => null); if (!x) { dead++; got.failed += b.length } else { for (const f of x.found) { const o = got.found.find(k => k.id === f.id); o ? o.works.push(...f.works) : got.found.push(f) } got.failed += x.failed } }, asText = (r: (typeof refs)[0]) => ({ id: r.id, text: r.text.slice(0, 300), author: r.author, year: r.year ?? undefined })
      for (const b of batch(withDoi, 20)) await ask1(b.map(r => ({ id: r.id, doi: r.doi })))
      for (const b of batch(rest, 3)) await ask1(b.map(asText))
      if (list0 && s.listIds) { const named: { id: number; doi: string }[] = []; for (const r of refs) { const x = onList.get(r.id); if (!x || r.doi) continue; const m = await s.listIds(shard(x)).catch(() => null); for (const doi of m?.[String(x)] ?? []) named.push({ id: r.id, doi }) } for (const b of batch(named.slice(0, 60), 20)) await ask1(b) }
      const r = retracted(c, refs, got), seen = list0 ? refs.length : r.matched, unsure = refs.filter(x => onList.has(x.id) && !x.doi && !got.found.some(f => f.id === x.id && f.works.length)); out.push(...r.found)
      if (seen) list.push({ name: 'Retracted references', summary: `${seen} of ${refs.length} references`, items: list0 ? [`The public list of retracted papers, ${LIST_DATE}`, ...(r.matched ? [`${r.matched} also looked up in the live record`] : [])] : ['Retractions', 'Warnings from the journal'] })
      if (unsure.length) miss.push({ what: unsure.length === 1 ? `One reference (${surname(unsure[0]!.author) || 'no author found'}${unsure[0]!.year ? `, ${unsure[0]!.year}` : ''})` : `${unsure.length} references`, why: 'The title matches one on the list of retracted papers, but the public record didn’t confirm it. Look it up before relying on it.' })
      else if (!list0 && refs.length > r.matched) miss.push({ what: r.matched ? `${refs.length - r.matched} of the ${refs.length} references` : `The ${refs.length} references`, why: 'The public record didn’t answer. Try again later.' })
    }
    if (nct.length) { if (!s.trial) miss.push({ what: 'The original plan for the trial', why: 'Looking up trials is switched off in settings.' }); else { const t = await s.trial(nct[0]!.id).catch(() => null); if (!t?.found) miss.push({ what: `The original plan for the trial (${nct[0]!.id})`, why: t ? 'There’s no record under that number.' : 'The public record didn’t answer. Try again later.' }); else { const r = planChanged(c, nct[0]!, t); out.push(...r.found); if (r.looked.length) list.push({ name: 'Changed plans', summary: nct[0]!.id, items: r.looked }) } } }
    const other = otherTrialNumbers(P); if (other.length) miss.push({ what: `The original plan for the trial (${other[0]})`, why: 'We can only look up trials registered at ClinicalTrials.gov for now.' })
    return { out, list, miss }
  })()

  if (s.ask) {
    const cr = claimsRequest(c), ca = cr.req.lines.length > 2 ? await ask<ClaimAnswer>('claims', cr.req) : null
    if (ca) { const r = readClaims(c, ca, cr.book); claims = r.claims.length ? r.claims : prose; if (!claims.length) by = 'failed'; found.push(...r.problems) } else if (by === 'checked') by = 'failed'
    on.step?.({ step: 'claims', n: claims.length })
  }
  const items: { d: string[]; m: string[] } = { d: [], m: [] }
  if (s.ask && by === 'checked') {
    checked.push({ name: 'Main claims', summary: `${claims.length} ${claims.length === 1 ? 'claim' : 'claims'}`, items: claims.map(k => k.text.length > 120 ? k.text.slice(0, 118).replace(/\s+\S*$/, '') + ' …' : k.text) })
    const dr = designRequest(c, kind), da = dr ? await ask<DesignAnswer>('design', dr.req) : null; if (da && dr) { const r = readDesign(c, kind, da, dr.book); found.push(...r.found); items.d = r.items }
    if (items.d.length) checked.push({ name: 'Study design', summary: `${items.d.length} questions for ${KIND_NAME[kind]}`, items: items.d }); else gaps.push({ what: 'Study design', why: kind === 'unclear' ? 'We couldn’t tell what kind of study this is.' : 'We couldn’t get a clear answer from the methods.' })
    found.push(...manyTests(c).found)
  }
  const m = missing(c, kind); if (P.looksLikePaper) { found.push(...m.found); items.m = m.items; checked.push({ name: 'Missing information', summary: `${m.items.length} things a paper should say`, items: m.items }) }
  on.step?.({ step: 'again' })
  if (s.ask && !on.madeUp && by === 'checked') { const open = found.filter(f => f.label !== 'proven' && f.check !== 'missing' && f.check !== 'retraction' && f.check !== 'plan'), sr = skepticRequest(c, open), sa = sr ? await ask<SkepticAnswer>('skeptic', sr.req) : null; if (sa && sr) { const r = secondLook(found, sa, sr.book); found = r.kept; log.dropped = r.dropped } else if (open.length) found = found.filter(f => !(f.check.startsWith('claim-') || f.check === 'design')) }
  const why = { checked: '', off: 'Checking claims is switched off in settings.', 'used-up': 'Today’s free checks of this kind are used up.', failed: 'The service that checks claims didn’t give a usable answer. Try again later.' }[by]; if (by !== 'checked') gaps.unshift({ what: 'Main claims and study design', why })
  // References can take a while, so the rest is shown first and they join when they're ready.
  const make = (stage: Report['stage']) => build(c, rank(c, judge(c, found, claims, by === 'checked')), claims, meta, { checked, unchecked: gaps, claimsBy: by, stage })
  let ready = false; void refWork.then(() => { ready = true }); await Promise.resolve(); await Promise.resolve(); if (!ready) on.early?.(make('claims'), log)
  const look = await refWork; found.push(...look.out); checked.push(...look.list); gaps.push(...look.miss); return { report: make('done'), log }
}
