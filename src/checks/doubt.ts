/* Known ways a check can misread a page. Each was seen in published papers. Given the rule, its headline, its working and
   the passages it points to, this says whether the finding should be dropped. */
const n = (s: string) => Number(s.replace(/[−–]/g, '-').replace(/,/g, '').replace(/^(-?)\./, '$10.'))
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** The p-value as printed, and as recalculated. */
export function pair(what: string): { sign: string; was: number; now: number; below: boolean } | null {
  const m = what.match(/p\s*([=<>≤≥])\s*(\d*\.\d+)\. Its own test gives (< )?(\d*\.\d+)/i); return m ? { sign: m[1]!, was: n(m[2]!), now: n(m[4]!), below: !!m[3] } : null
}
/** Exactly half the two-sided value, so the test was probably one-sided. */
export const oneSided = (what: string) => { const p = pair(what); return !!p && !p.below && (p.sign === '=' ? Math.abs(p.was - p.now / 2) <= Math.max(.0006, p.now * .03) : /[<≤]/.test(p.sign) && p.now / 2 < p.was && p.now >= p.was && p.was >= .01) }
export function doubtful(rule: string, what: string, working: string, passages: string[]): boolean {
  const all = passages.join(' // ')
  if (rule === 'agreement') return passages.filter(t => /^\s*\d+(?:\.\d+)*\s*\|?\s*[A-Z]/.test(t)).length > 1 || /\bbars? represents?\b|scale bar|display window|multiplied by 10|helsinki/i.test(all)
  if (rule === 'bounds') return /correlation/i.test(what) ? !/(?:\br|\brho|ρ|coefficients?)\s*(?:\([^)]*\)\s*)?(?:=|of|was|:)\s*[-−–]?\d/i.test(all) : /spread/i.test(what) && /\bSDs? (?:of|=)?\s*[-−–+±]?\s?\d/i.test(all)
  if (rule === 'threshold') return /[<>≤≥]\s*\d+(?:\.\d+)?\s*%\s+of\b/.test(all)
  if (rule === 'interval') {
    const est = what.match(/gives (\S+), with/)?.[1]; if (!est) return false
    const before = new RegExp(`(?:\\bS\\.?\\s?E\\s?\\.?\\s*=|\\bSE\\s*[=:]|\\bn\\s*=|\\bto)\\s*${esc(est)}(?![\\d.])`, 'i')
    return before.test(all) || /95\s?%\s?CI:?\s*[-−–]?\d*\.?\d+,\s*(?:a?OR|a?HR|RR)\s*=/i.test(all)
  }
  if (rule === 'effect') { const a = what.match(/effect of (\d*\.\d+)\. Its own test gives (\d*\.\d+)/); return !/[ηƞ]\s*[²2^]*\s*_?p|[ηƞ]\^?[²2]?\s?p\b|partial/i.test(all) || (!!a && Math.abs(n(a[1]!) - n(a[2]!)) < .0101) }
  if (rule === 'p') {
    const z = working.match(/^z\s*=\s*([-−–]?[\d.]+)/i); if (z && Math.abs(n(z[1]!)) > 38) return true
    if (/greenhouse|huynh|\(F\s?\([^()]*\)\s*=\s*[\d.]+;\s*\(F/i.test(all)) return true
    if (/p\s*>\s*0?\.05,\s*(?:pairwise|post.?hoc)/i.test(all)) return true
    return oneSided(what)
  }
  if (rule === 'share') { const r = working.match(/=\s*([\d.]+)\s*$/); return (!!r && n(r[1]!) > 1) || /\bbetween \d+(?:\.\d+)?\s?%? and \d+(?:\.\d+)?\s?%/.test(all) || /\(\d+\s?\/\s?\d+\)\s*\(\d+\s?\/\s?\d+\)/.test(all) || /\d\ufffd\d/.test(all) }
  return false
}
