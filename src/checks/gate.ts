import type { Ctx, Raw } from './context'
import { boxes } from '../pdf/layout'
import { reading } from '../pdf/verify'
import { rules } from './settings'
import { doubtful } from './doubt'

const adjusted = /\b(?:weighted (?:percentage|estimate|mean)|survey weights|one[- ](?:sided|tailed)|imput(?:ed|ation)|repeated measures|adjusted model|correction for multiple)\b/i
const answers:Record<string,RegExp> = {
  people:/drop[- ]?out|lost (?:to|at)|follow.up loss|withdr|declin|did not (?:return|attend|respond)|excluded|ineligible|attrition|missing|non.response|unavailable|flow (?:chart|diagram)|incomplete/i,
  many:/multiplicity|bonferroni|benjamini|holm|tukey|false discovery|adjusted p|family.wise|exploratory|correction for multiple/i,
  'q-control':/control (?:group|arm)|untreated|comparison group|placebo|sham|vehicle control/i,
  'q-assigned':/randomly assigned|random allocation|permuted blocks|randomisation|randomization/i,
  'q-hidden':/conceal|sealed envelope|central random/i,
  'q-blind':/blinded|masked|unaware|did not know/i,
  'q-itt':/intention.to.treat|original groups|as randomi[sz]ed/i,
  'q-causes':/adjusted for|confound|covariate|propensity|multivaria/i,
  'q-conditions':/all (?:conditions|outcomes)|supplement|appendix/i,
  'q-start':/similar at baseline|no difference at baseline|groups were alike/i,
  'claim-no_direct_comparison':/interaction|direct comparison|compared directly|between.group/i,
  'claim-no_effect_from_non_significant':/non.inferior|equivalence test|equivalence margin/i
}
export const aiOrigin=(r:Raw)=>r.check==='deep'||r.check==='design'||r.check.startsWith('claim-')
export const numberWords=(s:string)=>s.match(/[-−+]?(?:\d+[,.])*\d+%?|\.\d+%?/g)??[]
export function grounded(why:string,text:string) {
  const values=new Set(numberWords(text))
  return numberWords(why).every(n=>values.has(n)) && !/fraud|dishonest|misconduct|manipulat|fabricat|fak(?:ed|ing)|decei|\blie|mislead|!|\b(?:ai|prompt|token|schema|pipeline|worker|inference|finding|label|stage|server|field|function|cache|endpoint|api|round|skeptic)\b/i.test(why)
}

// The same gate guards early, final and late reports. Recheck the raw PDF
// evidence before ranking so a downgrade also removes any firm verdict.
export function screen(c:Ctx,raws:Raw[]):Raw[] {
  const all=c.T+'\n'+c.P.source.map(p=>p.items.map(t=>t.s).join(' ')).join('\n')
  const search=all.replace(/[\u00ad‐-]\s+(?=[a-z])/g,'').replace(/\s+/g,' ')
  const risk=adjusted.test(search)
  return raws.flatMap((r):Raw[]=>{
    const ai=aiOrigin(r), key=r.check==='missing'?r.key:r.check
    const sub = r.check==='deep' ? 'deep-'+r.key.split('-')[1] : r.check==='design' ? r.key : undefined
    if (sub && rules[sub]?.on===false) return []
    if (!rules[key]?.on || !r.marks.length || (ai && !r.reviewed)) return []
    const spans=[...r.marks,...r.evidence,...(r.working??[]).flatMap(t=>t.at?[t.at]:[])]
    if (spans.some(m=>m.a<0 || m.b>c.T.length || m.a>=m.b || !boxes(c.P,m.a,m.b))) return []
    const quotes=spans.map(m=>c.T.slice(m.a,m.b)).join(' ')
    if (ai && (!grounded(r.explain,quotes) || !grounded(r.innocent,quotes))) return []
    if (answers[r.key]?.test(all) || answers[r.check]?.test(all)) return []
    if (r.check==='missing' && (c.P.imagePages.length || (r.search && (r.search.test(all)||r.search.test(search))))) return []
    if (r.check==='claim-not_in_results' && numberWords(quotes).some(n=>c.T.slice(r.marks[0]!.b).includes(n))) return []
    if (r.search && r.check==='deep' && (r.search.test(all)||r.search.test(search))) return []
    if(r.check==='share' && /adjusted (?:percentage|rate)|weighted (?:percentage|rate)|Mantel.Haenszel/i.test(all))return []
    if(r.check==='share' && r.working?.[2]?.kind==='num' && !r.working[2].at && !rules['inferred-share']!.on)return []
    if(r.check==='interval' && /\d\)\s*$/.test(c.T.slice(Math.max(0,r.marks[0]!.a-4),r.marks[0]!.a)))return []
    if (r.check==='total' && /multiple responses (?:allowed|possible)|categories (?:were |are )?not mutually exclusive/i.test(all)) return []
    if (r.check==='p' && r.half && /one[- ]?(sided|tail)/i.test(all)) return []
    const passages=[...r.marks,...r.evidence].map(m=>{ const k=c.body.find(s=>s.a<=m.a && s.b>m.a); return k ? c.T.slice(Math.max(k.a,m.a-200),Math.min(k.b,m.b+200)) : c.T.slice(Math.max(0,m.a-120),m.b+120) })
    if (doubtful(r.check, typeof r.headline==='string'?r.headline:r.headline.they, (r.working??[]).map(t=>t.t).join(' '), passages)) return []
    const readings=spans.map(m=>reading(c.P,m.a,m.b))
    if (readings.includes('conflict')) return []
    if (r.check==='panels') return [{...r,label:'expert'}]
    if (r.label==='proven' && (ai || readings.includes('single') || risk && /^(?:p|share|grim|interval)$/.test(r.check))) return [{...r,label:'likely',correction:null}]
    return [r]
  })
}
