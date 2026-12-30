import type { Claim, Finding, Progress, Reader, Report, Say, Verdict } from './types'
import { copy } from '../copy/copy'

export const say = (s: Say, r: Reader): string =>
  typeof s === 'string' ? s : r === 'author' ? s.you ?? s.they : r === 'reviewer' ? s.ask ?? s.they : s.they
export const active = (fs: Finding[], p: Progress) => fs.filter(f => !(f.id in p.aside))
export const serious = (fs: Finding[]) => fs.filter(f => f.serious)
export const minor = (fs: Finding[]) => fs.filter(f => !f.serious)

export function headline(report: Report, p: Progress, r: Reader): string {
  const live = serious(active(report.findings, p)), c = copy.results
  const broken = live.filter(f => f.label === 'proven' && (f.affects === 'claim' || f.affects === 'result')).length
  if (broken === 1) return c.oneBroken(r)
  if (broken > 1) return c.manyBroken(broken, r)
  if (live.length) return c.closer(live.length)
  return report.claimsBy === 'checked' ? c.nothing(r) : c.nothingNumbers
}
/** Answers "does the research still stand?" from the verdicts. It says only what the paper shows, never that a claim is false. */
export function standing(report: Report, p: Progress): string {
  const c = copy.standing, live = active(report.findings, p), quote = (x: Claim) => x.clause && x.clause.length < 150 && !/["“:]/.test(x.clause)
  if (report.stage === 'numbers') return copy.results.stillAnswer
  if (report.claimsBy !== 'checked') { const hit = serious(live).filter(f => f.affects === 'claim' || f.affects === 'result'); return `${hit.length ? hit.slice(0, 2).map(f => say(f.headline, 'skip')).join(' ') : c.noneInNumbers} ${report.claimsBy === 'off' ? c.off : report.claimsBy === 'used-up' ? c.usedUp : c.failed}` }
  const out: string[] = [], late: string[] = []; let left = 0
  for (const claim of report.claims) {
    const on = live.filter(f => f.verdict.claim === claim.id), no = on.filter(f => f.verdict.value === 'no')
    if (!no.length) { if (!on.some(f => f.verdict.value !== 'stands')) left++; continue }
    const fix = no.find(f => f.correction && f.wrong && f.affects === 'claim' && claim.text.includes(f.wrong)), firm = no.some(f => f.verdict.firm)
    if (fix && no.length === 1 && quote(claim)) late.push(c.corrected(claim.clause.replace(fix.wrong!, fix.correction!)))
    else out.push(quote(claim) ? c.broken(claim.clause, firm) : c.brokenQuote(claim.text, firm))
  }
  const soft = report.claims.filter(k => { const on = live.filter(f => f.verdict.claim === k.id); return on.length && !on.some(f => f.verdict.value === 'no') && on.some(f => f.verdict.value === 'weaker' || f.verdict.value === 'unclear') }).length
  const parts = [...out.slice(0, 2), ...late.slice(0, 1)]
  if (!parts.length) return soft ? c.soft(soft, report.claims.length) : c.all(report.claims.length)
  if (left && parts.length < 3) parts.push(c.others(left)); return parts.join(' ')
}
const rank: Record<Verdict, number> = { no: 3, weaker: 2, unclear: 1, stands: 0 }
export function claimVerdict(c: Claim, fs: Finding[]): Verdict { return fs.filter(f => f.verdict.claim === c.id).map(f => f.verdict.value).sort((a, b) => rank[b] - rank[a])[0] ?? 'stands' }
export const restsOnError = (c: Claim, fs: Finding[]) => fs.some(f => f.verdict.claim === c.id && f.label === 'proven' && f.verdict.value !== 'stands')
