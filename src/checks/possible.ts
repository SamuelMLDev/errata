import type { Ctx, Raw, Result, Span } from './context'
import { dataRows, match } from './context'
import { issue } from './compare'
import { cellValues } from '../pdf/verify'
import { num, overlaps, pooledSD, prints, pT, type Num } from '../stats/dist'

// For a given integer sum, the least spread puts every answer as close to
// the mean as possible. The greatest fills the endpoints first. Squares
// have the parity of the original numbers, even between those extremes.
const cut=(p:Num,n:number)=>Array.from({length:n+1},(_,k)=>Math.floor((100*k/n)*10**p.dp+1e-9)/10**p.dp).some(x=>Math.abs(x-p.v)<1e-9)
export function possible(n:number, low:number, high:number, mean:Num, sd:Num) {
  if (n<2 || n>10000 || high<=low || high-low>100 || !Number.isInteger(n)) return true
  const w=high-low
  for (let s=Math.max(0,Math.ceil((mean.lo-low)*n-1e-8));s<=Math.min(w*n,(mean.hi-low)*n+1e-8);s++) {
    const k=Math.floor(s/n), min=n*k*k+(s%n)*(2*k+1), max=Math.floor(s/w)*w*w+(s%w)**2
    for (const d of [n-1,n]) {
      const start=Math.max(min, Math.ceil(s*s/n+d*Math.max(0,sd.lo)**2-1e-7))
      const end=Math.min(max, Math.floor(s*s/n+d*sd.hi**2+1e-7))
      if (start+Math.abs((start-s)%2)<=end) return true
    }
  }
  return false
}
const complex=/\b(?:weighted|weighting|imput\w+|repeated[- ]measures?|one[- ](?:sided|tailed)|adjusted (?:model|mean|analys\w+)|mixed[- ]effects?|bootstrap|clustered|multiple imputation)\b/i
const scalar = /^[-−]?(?:\d+\.?\d*|\.\d+)$/
const exactN = /\bn\s*=\s*(\d+)\b/i
const scale = /(?:whole[- ]numbers?|integer|single[- ]item)[^.;]{0,40}?(\d+)\s*(?:to|–|-)\s*(\d+)\b/i
const fraction = (v:Num,n:number) => prints(100*Math.round(n*v.v/100)/n,v)
function critical(df:number) {
  let a=1,b=15
  for (let i=0;i<32;i++) { const m=(a+b)/2; if (pT(m,df)>.05) a=m; else b=m }
  return b
}
export function possibleNumbers(c:Ctx):Result {
  const found:Raw[]=[]
  let looked=0
  const add=(check:string,at:Span,ev:Span[],head:string,explain:string)=>{
    const f=issue(c,check,[at],ev,'Numbers that don’t fit together',head,explain,'The paper may be using a different group or a different way of summarising the data.')
    if (!found.some(k=>k.check===check && k.marks[0]!.a===at.a)) found.push(f)
  }
  const risky=complex.test(c.T)
  function summary(at:Span,n:number,m:Num|undefined,sd:Num,se:Num|undefined,limits:RegExpMatchArray|null,ev:Span[],ci?:[Num,Num]){
    if (risky || n<2 || n>100000 || sd.v<0) return
    if (se) {
      looked++
      if (!overlaps(sd.lo/Math.sqrt(n),sd.hi/Math.sqrt(n),se)) add('se',at,ev,'The standard error differs from the spread divided by the square root of the group size.','With '+n+' observations and a spread of '+sd.s+', the standard error is about '+Number((sd.v/Math.sqrt(n)).toPrecision(3))+'.')
    }
    if (limits && m) {
      looked++
      if (!possible(n,+limits[1]!,+limits[2]!,m,sd)) add('joint',at,ev,'This average and spread don’t fit the scale.','For '+n+' whole answers from '+limits[1]+' to '+limits[2]+', the sums and squared sums can’t give both '+m.s+' and '+sd.s+', even allowing for rounding.')
    }
    if (ci && m) {
      looked++
      const small=1.9599*Math.max(0,sd.lo)/Math.sqrt(n), big=critical(n-1)*sd.hi/Math.sqrt(n)
      if (!overlaps(m.lo-big,m.hi-small,ci[0]) || !overlaps(m.lo+small,m.hi+big,ci[1])) add('mean-ci',at,ev,'The interval differs from the one for this average.','With '+n+' observations, each end should be about '+Number(big.toPrecision(3))+' or less from the average, allowing for rounding.')
    }
  }
  const bounds=(at:Span,head:string,v:number,table=false)=>{
    looked++
    if (!table && /\b(?:SD|SEM|standard deviation|standard error)\b/i.test(head) && !/±|\bmean\b/i.test(head) && v<0) add('bounds',at,[],'A spread is negative.','A spread measures distance, so it can’t be below zero.')
    else if (/correlation|pearson|spearman/i.test(head) && Math.abs(v)>1) add('bounds',at,[],'The correlation is outside its limits.','A correlation runs from −1 to 1.')
    else if (/%/.test(head) && (v<0 || v>100) && /proportion|sensitivity|specificity|predictive value/i.test(head)) add('bounds',at,[],'This share is outside its limits.','A share of a group runs from zero to 100%.')
  }
  const median=(at:Span,m:number,l:number,h:number)=>{
    looked++
    if (l<=h && (m<l || m>h)) add('median',at,[],'The middle value is outside the range.','The median must lie between '+l+' and '+h+'.')
  }
  const diag=(at:Span,ev:Span[],name:string,printed:Num,x:number,y:number)=>{
    if (risky || x+y<4) return
    looked++
    const value=100*x/(x+y)
    if (!prints(value,printed) && Math.abs(value-printed.v)>.2) add('diagnostic',at,ev,'The reported '+name+' differs from the counts.',x+' out of '+(x+y)+' gives '+Number(value.toFixed(2))+'%.')
  }
  for (const h of match(c,/\b(SD|SEM|standard deviation|standard error|(?:Pearson['’]s |Spearman['’]s )?correlation(?: coefficient)?(?:,? r)?|proportion|sensitivity|specificity|(?:positive|negative) predictive value|p-value)\s*(?:was|is|of|=|:)\s*([-−]?\d*\.?\d+)\s*(%?)(?!\d|\.\d|\s?[–-]\s?\d|\s?[eE×*^]|\s?x\s?10)/i)) {
    if(/^sd$/i.test(h.m[1]!) && !/(?:^|[\s(,;])$/.test(c.T.slice(Math.max(0,h.a-1),h.a))) continue
    if(/[±/]\s*$/.test(c.T.slice(Math.max(0,h.a-3),h.a)) || h.m[3] && /correlation/i.test(h.m[1]!)) continue
    if(/correlation of \d+ \w/i.test(h.s.text) || /proportion of \d+ (?:people|patients|participants)/i.test(h.s.text))continue
    bounds(h.at(0),h.m[1]!+h.m[3],num(h.m[2]!).v)
  }
  for (const h of match(c,/\bmedian(?: was| of| =|:)?\s*([-−]?\d+\.?\d*)\s*[,;(]\s*range[: ]+\s*([-−]?\d+\.?\d*)\s*(?:to|–|-)\s*([-−]?\d+\.?\d*)/i)) median(h.at(0),...([1,2,3].map(i=>num(h.m[i]!).v) as [number,number,number]))
  if (!risky) for (const s of c.body) {
    if (s.text.length>550 || /about|nearly|over|at least|approximately|roughly|subgroup|missing|adjusted/i.test(s.text)) continue
    const n=s.text.match(exactN), m=s.text.match(/\bmean\s*(?:was|=|:|of)?\s*(-?\d+\.?\d*)/i), sd=s.text.match(/\bSD\s*[:=]?\s*(\d+\.?\d*)/i), se=s.text.match(/\bSEM?\s*[:=]?\s*(\d+\.?\d*)/i)
    if (n && !/\bn\s*=.*\bn\s*=/i.test(s.text)) {
      const ci=s.text.match(/95%\s*(?:CI|confidence interval)\s*[:=([]*\s*(-?\d+\.?\d*)\s*(?:to|,|–|-)\s*(-?\d+\.?\d*)/i)
      if (sd) summary(s,+n[1]!,m?num(m[1]!):undefined,num(sd[1]!),se?num(se[1]!):undefined,s.text.match(scale),[],ci?[num(ci[1]!),num(ci[2]!)]:undefined)
      const df=s.text.match(/\b(one[- ]sample|paired|independent[- ]samples?) (?:Student['’]s )?t[- ]test[^;]{0,45}\bt\((\d+)\)/i)
      if (df && !/welch/i.test(c.T)) { looked++; const expected=+n[1]! - (/independent/i.test(df[1]!)?2:1)
        if (+df[2]! !== expected && !/per group|each group/i.test(s.text)) add('test-df',s,[],'The test and group size don’t agree.','With this many observations the test usually has '+expected+' degrees of freedom.') }
    }
    const pct=s.text.match(/\b(\d+(?:\.\d+)?)%\s+of (?:all |the )?(\d+) (?:participants|patients|people|respondents|subjects)\b/i)
    // Only with a decimal place, not after 'less than', and cutting digits off counts as rounding.
    if (pct && +pct[2]!>=4 && pct[1]!.includes('.') && !/(?:less|more|fewer) than/i.test(s.text) && !cut(num(pct[1]!),+pct[2]!)) { looked++; if (!fraction(num(pct[1]!),+pct[2]!)) add('whole-percent',s,[],'No whole count gives this share.','No whole number out of '+pct[2]+' gives '+pct[1]+'%, even allowing for rounding.') }
    for (const [name,x,y] of [['sensitivity','true positives','false negatives'],['specificity','true negatives','false positives'],['positive predictive value','true positives','false positives'],['negative predictive value','true negatives','false negatives']]) {
      if (!s.text.toLowerCase().includes(name!)) continue
      const a=s.text.match(new RegExp('(\\d+) '+x,'i')), b=s.text.match(new RegExp('(\\d+) '+y,'i')), v=s.text.match(new RegExp(name+' (?:was |of |[=:] )?(\\d+\\.?\\d*)%','i'))
      if (a&&b&&v) diag(s,[],name!,num(v[1]!),+a[1]!,+b[1]!)
    }
  }
  for (const t of c.P.tables) {
    if (!t.sure) continue
    const cap=c.T.slice(...t.caption), limits=cap.match(scale)
    for (const r of dataRows(t)) {
      if (!r.sure || r.cells.some(q=>q.read==='conflict')) continue
      const col=(re:RegExp)=>r.cells.find(q=>q.c>0 && re.test(t.heads[q.c]??'')), all=r.cells.filter(q=>q.c>0)
      const get=(re:RegExp)=>{const q=col(re);return q&&scalar.test(q.text)?num(q.text):undefined}
      const count=get(/^(?:n|sample size)$/i), mean=get(/^mean$/i), sd=get(/^SD$/i), se=get(/^SEM?$/i)
      const interval=col(/^95% CI$/i), pair=interval && cellValues(interval,'')
      const headers=t.rows.filter(k=>k.head).flatMap(k=>k.cells)
      const evidence=[...all,...headers]
      if (count&&sd) summary(col(/^SD$/i)!,count.v,mean,sd,se,limits,evidence,pair?.lo&&pair.hi?[num(pair.lo),num(pair.hi)]:undefined)
      const groups:{n:number;m:Num;sd?:Num;total:boolean}[]=[]
      for (const q of all) {
        const h=t.heads[q.c]??'', values=cellValues(q,h), n=Number(h.match(exactN)?.[1])
        if (scalar.test(q.text.replace('%','')) && !/change|difference|relative|sensitivity analys|increase|decrease|regression|standardi[sz]ed coefficient|standard coefficient|adjusted R|ANOVA/i.test(h+' '+cap)) bounds(q,h+(q.text.endsWith('%')?'%':''),num(q.text.replace('%','')).v,true)
        if (values.mean&&values.lo&&values.hi&&/median.*range/i.test(h)) median(q,+values.mean,+values.lo,+values.hi)
        if (risky || !n || n<2) continue
        if (/^(?:percentage|percent|%)\s*\(?n\s*=/i.test(h) && /^\d+\.?\d*%$/.test(q.text)) {
          looked++; if (!fraction(num(q.text.slice(0,-1)),n)) add('whole-percent',q,headers,'No whole count gives this share.','The group has '+n+' people. Even with rounding, the percentage doesn’t fit.')
        }
        if (/median|quartile|IQR|range|\bn\s*=/i.test(r.cells[0]?.text??'') || !/\bmean\b/i.test(h+' '+cap+' '+r.cells[0]?.text) || /median|IQR/i.test(h+' '+cap)) continue
        if (values.mean&&values.sd) summary(q,n,num(values.mean),num(values.sd),undefined,limits,evidence)
        const v=values.mean ?? (/mean/i.test(h) && scalar.test(q.text)?q.text:undefined)
        if (v) groups.push({n,m:num(v),sd:values.sd?num(values.sd):undefined,total:/overall|total|combined/i.test(h)})

      }
      if (risky) continue
      const total=groups.find(g=>g.total), parts=groups.filter(g=>!g.total)
      if (total && parts.length>=2 && total.n===parts.reduce((s,g)=>s+g.n,0)) {
        const avg=(k:'lo'|'hi')=>parts.reduce((s,g)=>s+g.n*g.m[k],0)/total.n
        looked++; if (!overlaps(avg('lo'),avg('hi'),total.m)) add('combined',all[0]!,evidence,'The group averages don’t give the overall average.','After allowing for group sizes, the average is about '+Number(((avg('lo')+avg('hi'))/2).toPrecision(4))+'.')
      }
      const [a,b]=parts,p=get(/^p(?:[- ]?value)?$/i)
      if (parts.length===2 && a?.sd && b?.sd && p && /(?:independent|unpaired|two[- ]sample).{0,30}t[- ]test/i.test(cap) && !/welch|unequal|adjust|correct/i.test(cap)) {
        const df=a.n+b.n-2, factor=Math.sqrt(1/a.n+1/b.n)
        const lo=Math.max(0,a.m.lo-b.m.hi,b.m.lo-a.m.hi), hi=Math.max(a.m.hi-b.m.lo,b.m.hi-a.m.lo)
        const min=pooledSD(Math.max(0,a.sd.lo),a.n,Math.max(0,b.sd.lo),b.n), max=pooledSD(a.sd.hi,a.n,b.sd.hi,b.n)
        if (min>0) { looked++; const l=pT(hi/(min*factor),df), u=pT(lo/(max*factor),df)
          if (!overlaps(l,u,p) && Math.max(l-p.hi,p.lo-u)>.01) add('group-p',col(/^p(?:[- ]?value)?$/i)!,evidence,'The group summaries give a different p-value.','A two-sided test with a common spread gives a p-value between '+l.toFixed(4)+' and '+u.toFixed(4)+'.') }
      }
      const tp=get(/^(TP|true positives)$/i),fp=get(/^(FP|false positives)$/i),tn=get(/^(TN|true negatives)$/i),fn=get(/^(FN|false negatives)$/i)
      for (const [pattern,x,y] of [[/^sensitivity/i,tp,fn],[/^specificity/i,tn,fp],[/^(PPV|positive predictive value)/i,tp,fp],[/^(NPV|negative predictive value)/i,tn,fn]] as const) {
        const q=col(pattern)
        if (q && x && y && /^\d+\.?\d*%$/.test(q.text)) diag(q,evidence,t.heads[q.c]!,num(q.text.slice(0,-1)),x.v,y.v)
      }
    }
  }
  return {found,looked,what:'Possible values, spreads, intervals and group summaries'}
}
