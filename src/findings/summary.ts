import type { Claim, Finding, Progress, Reader, Report, Say, Verdict } from './types'
import { copy } from '../copy/copy'

export const say = (s: Say, r: Reader): string =>
  typeof s === 'string' ? s : r === 'author' ? s.you ?? s.they : r === 'reviewer' ? s.ask ?? s.they : s.they

export const active = (fs: Finding[], p: Progress) => fs.filter(f => !(f.id in p.aside))
export const serious = (fs: Finding[]) => fs.filter(f => f.serious)
export const minor = (fs: Finding[]) => fs.filter(f => !f.serious)

export function headline(report: Report, p: Progress, r: Reader): string {
  const live = serious(active(report.findings, p))
  const broken = live.filter(f => f.label === 'proven' && (f.affects === 'claim' || f.affects === 'result')).length
  const c = copy.results
  if (broken === 1) return c.oneBroken(r)
  if (broken > 1) return c.manyBroken(broken, r)
  if (live.length) return c.closer(live.length)
  return c.nothing(r)
}

export function standing(report: Report, p: Progress): string {
  const live = active(report.findings, p)
  const out: string[] = [], rest: string[] = []
  for (const claim of ['c2', 'c1']) {
    const hit = live.some(f => f.verdict.claim === claim && f.verdict.value === 'no')
    const text = (hit ? report.overall.broken : report.overall.intact)[claim]
    if (text) (hit ? out : rest).push(text)
  }
  return [...out, ...rest].join(' ')
}

const rank: Record<Verdict, number> = { no: 3, weaker: 2, unclear: 1, stands: 0 }
export function claimVerdict(c: Claim, fs: Finding[]): Verdict {
  return fs.filter(f => f.verdict.claim === c.id).map(f => f.verdict.value).sort((a, b) => rank[b] - rank[a])[0] ?? 'stands'
}
export const restsOnError = (c: Claim, fs: Finding[]) => fs.some(f => f.verdict.claim === c.id && f.label === 'proven')
