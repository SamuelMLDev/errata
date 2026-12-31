/* Turns checked problems into the report the page shows. */
import type { Anchor, Checked, Finding, PageSize, Report, Token, Unchecked } from '../findings/types'
import { boxes } from '../pdf/layout'
import type { Paper } from '../pdf/types'
import { publicClaim, type Judged, type Main } from './claims'
import type { Ctx, Span } from './context'
import { smart } from '../copy/smart'
export const UNIT = 640, GAP = 10
export function pageSizes(P: Paper): PageSize[] { let top = 0; return P.pages.map(p => { const k = UNIT / p.w, o = { h: p.h * k, top, left: p.left * k, right: p.right * k, mid: p.mid === null ? null : p.mid * k }; top += o.h + GAP; return o }) }
export class Anchors {
  all: Record<string, Anchor> = {}
  constructor(private P: Paper, private pages: PageSize[]) {}
  /** Null when the words can't be found on the page. Anything that depends on them is then dropped. */
  add(s: Span | undefined | null): string | null {
    if (!s || s.b <= s.a) return null; const id = `x${s.a}-${s.b}`; if (this.all[id]) return id
    const b = boxes(this.P, s.a, s.b); if (!b) return null; const src = this.P.pages[b.page - 1]!, pg = this.pages[b.page - 1]!, k = UNIT / src.w, rects = b.rects.map(r => ({ x: r.x * k, y: pg.top + r.y * k, w: Math.max(3, r.w * k), h: r.h * k }))
    const x0 = Math.min(...rects.map(r => r.x)), x1 = Math.max(...rects.map(r => r.x + r.w)), m = pg.mid, fs = rects[0]!.h, side = m === null || (x0 < m - 4 && x1 > m + 4) ? 'both' : x1 <= m + 4 ? 'l' : 'r'
    this.all[id] = { id, page: b.page, rects, l: side === 'r' ? m! + 7 : pg.left, r: side === 'l' ? m! - 7 : pg.right, side, gap: Math.max(1.4, Math.min(6, (src.lead * k - fs) / 2)) }
    return id
  }
}
export interface Lists { checked: Checked[]; unchecked: Unchecked[]; claimsBy: Report['claimsBy']; stage: Report['stage'] }
export interface Meta { paperId: string; fileName: string; numbers: number; calculations: number; references: number; version: Report['version']; date: number }
export function build(c: Ctx, judged: Judged[], claims: Main[], meta: Meta, lists: Lists): Report {
  const P = c.P, pages = pageSizes(P), A = new Anchors(P, pages), findings: Finding[] = [], checked = lists.claimsBy === 'checked' && lists.stage !== 'numbers'
  const quote = (s: Span) => { const id = A.add(s); if (!id) return null; let a = s.a, b = s.b; const sen = c.body.find(k => k.a <= s.a && k.b >= s.b); if (sen && sen.b - sen.a < 170) { a = sen.a; b = sen.b } else if (sen) { while (a > sen.a && s.a - a < 60) a--; while (b < sen.b && b - s.b < 60) b++; while (a > sen.a && /\S/.test(c.T[a - 1]!)) a--; while (b < sen.b && /\S/.test(c.T[b]!)) b++ } else { const t = P.tables.find(t => t.rows.some(r => r.cells.some(q => q.a <= s.a && s.a <= q.b))), r = t?.rows.find(r => r.cells.some(q => q.a <= s.a && s.a <= q.b)); if (r) return { anchor: id, page: A.all[id]!.page, where: c.where(s.a), text: r.cells.map(q => q.text).join(', ').replace(/\^\S*/g, '').slice(0, 150) } }
    return { anchor: id, page: A.all[id]!.page, where: c.where(s.a), text: c.T.slice(a, b).replace(/\^\[?[\d,–-]+\]?/g, '').replace(/\s+/g, ' ').trim() } }
  for (const j of judged) {
    const r = j.raw, marks = r.marks.map(m => A.add(m)).filter(x => x !== null), ev = r.evidence.map(m => A.add(m)).filter(x => x !== null); if (!marks.length || marks.length !== r.marks.length || ev.length !== r.evidence.length) continue
    const serious = j.affects !== 'minor', result = j.claim?.support ? A.add({ a: j.claim.support.a, b: Math.min(j.claim.support.b, j.claim.support.a + 130) }) : null, resultRow = r.effect.kind === 'share' && ev.length > 1 ? ev[ev.length - 1]! : null
    findings.push({
      id: r.key, rule:r.check==='missing'?r.key:r.check, label: r.label, serious, affects: j.affects, name: r.name, headline: r.headline, marks, evidence: ev, evidenceName: r.evidenceName, explain: r.explain, innocent: r.innocent, action: { they: r.action.they, ask: r.action.ask }, correction: r.correction, wrong: r.correction ? c.T.slice((r.replaces ?? r.marks)[0]!.a, (r.replaces ?? r.marks)[0]!.b) : undefined,
      replaces: r.replaces?.map(m => A.add(m)).filter(x => x !== null), verdict: { claim: j.claim && checked ? j.claim.id : null, value: j.verdict, firm: j.firm, why: j.why }, needs: r.needs,
      working: r.working?.map((t): Token => ({ t: t.t, kind: t.kind, from: A.add(t.at) ?? undefined })),
      chain: checked && j.claim && serious && marks[0] ? { number: r.effect.kind === 'share' && ev[0] ? ev[0] : marks[0], result: resultRow ?? result ?? ev[0] ?? marks[0], numberText: r.numberText, resultText: resultRow ? r.resultText : result ? P.text.slice(j.claim.support!.a, j.claim.support!.b).replace(/\^\S*/g, '').replace(/\s+/g, ' ').slice(0, 95).replace(/\s+\S*$/, '') : r.resultText || r.numberText } : null,
      quotes: [...r.marks, ...r.evidence].map(quote).filter(q => q !== null).filter((q, i, all) => all.findIndex(z => z.text === q.text && z.page === q.page) === i),
    })
  }
  const out = merge(findings), title = P.text.slice(...P.title).replace(/\^\S*/g, '').replace(/\s+/g, ' ').trim()
  return smart({
    ...meta, title: title.length > 8 ? title : meta.fileName, pages,  findings: out, anchors: A.all, stage: lists.stage, claimsBy: lists.claimsBy, checked: lists.checked, unchecked: lists.unchecked,
    claims: checked ? claims.map(m => { const a = A.add(m.span); return a ? publicClaim(m, a, m.support ? A.add({ a: m.support.a, b: Math.min(m.support.b, m.support.a + 130) }) : null) : null }).filter(x => x !== null) : [],
  })
}
/** One mistake that shows up in several places is one problem. */
function merge(f: Finding[]): Finding[] {
  const out: Finding[] = [], key = (x: Finding) => JSON.stringify([typeof x.headline === 'string' ? x.headline : x.headline.they, x.working?.map(t => t.t)])
  for (const x of f) { const y = out.find(k => key(k) === key(x)); if (y) { y.marks.push(...x.marks.filter(m => !y.marks.includes(m))); for (const q of x.quotes) if (!y.quotes.some(k => k.anchor === q.anchor)) y.quotes.push(q) } else out.push(x) }
  return out
}
