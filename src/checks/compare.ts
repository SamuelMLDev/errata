import type { Ctx, Raw, Result, Span } from './context'
import { cellNum, dataRows } from './context'
import type { Sentence } from '../pdf/types'
import { num, overlaps } from '../stats/dist'

export function issue(c: Ctx, check: string, marks: Span[], evidence: Span[], name: string, headline: string, explain: string, innocent: string): Raw {
  return { key: check + marks[0]!.a, check, label:'likely', size:.15, marks, evidence, evidenceName:c.where((evidence[0] ?? marks[0]!).a),
    name, headline, explain, innocent, action:{ they:'Check the quoted details against the original records.', ask:'Ask which details to use and how they were worked out.' },
    correction:null, effect:{ kind:'other' }, numberText:name, resultText:headline, weight:'minor' }
}

const approximate = /\b(?:about|nearly|roughly|approximately|around|more than|less than|over|at least|up to|almost|estimated|adjusted|subgroup|model \d)\b|[~≈∼]/i
const norm = (s:string) => s.toLowerCase().replace(/^(?:results?|conclusions?|methods?|abstract|discussion|figure \d+)[.:\s]+/,'').replace(/\b(?:was|were|is|are|the|of|a|an|we|observed|found|that|reported|our|showed)\b/g,' ').replace(/[^a-z0-9%#]+/g,' ').trim()
const part = (s:Sentence, m:RegExpMatchArray) => ({ a:s.a+m.index!, b:s.a+m.index!+m[0].length })
const kind = (s:string) => s.match(/\b(?:mean|median|average|sd|se|ci|p|t|f|r|count|number|n|rate)\b/gi)?.join(' ').toLowerCase() ?? ''
const sign = (t:string) => /lower|decreased|smaller|not |non[- ]?significant/i.test(t)
export function compare(c:Ctx): Result {
  const found: Raw[] = []
  let looked = 0
  type Fact = { where:string; at:Span; value:string; mode:string }
  const facts = new Map<string,Fact[]>()
  function record(key:string, f:Fact) {
    const group = facts.get(key) ?? []
    group.push(f); facts.set(key,group)
  }
  const body = [...c.body, ...c.P.tables.map(t => ({ a:t.caption[0], b:t.caption[1], text:c.T.slice(...t.caption), section:t.id }))]
  for (const s of body) {
    if (/\b\d+\.\d+\.\d+\b|^\([a-z]\)\s|imput(?:ed|ation)/i.test(s.text) || s.text.length > 750 || approximate.test(s.text)) continue
    // Lines a paper repeats with different details on purpose: links, pointers to files, notes under figures, coordinates and numbered equations.
    if (/doi\b|https?:|supplementa(?:ry|l) (?:files?|tables?|figures?|data)|source data|error bars?|shading|scale bar|coordinates?|\bn\s*(?:\([a-z ]+\)\s*)?=|[∑∀∈∫√]/i.test(s.text)) continue
    // Keep every other number (including times, group names and denominators) in the key.
    const text = s.text
    // A unit is comparable only with an otherwise identical statement.
    // Time and scale changes require an explicitly unique end point.
    for (const m of text.matchAll(/\b\d+(?:\.\d+)?\s*(?:mg\/kg|mmol\/L|mg\/dL|μg|µg|mg|kg|mL|cm|mm|g|hours?|days?|weeks?|months?|years?)\b|\b\d+\s*(?:to|–|-)\s*\d+[- ]point scale\b/gi)) {
      const mode=/scale/i.test(m[0])?'scale':/hour|day|week|month|year/i.test(m[0])?'time':'unit'
      if (mode!=='unit' && !/\b(?:primary (?:outcome|end ?point)|final (?:visit|assessment)|only follow.up)\b/i.test(text)) continue
      if (/converted|equivalent|respectively|versus|either|previously|initially/i.test(text)) continue
      const key=norm(text.slice(0,m.index)+' # '+text.slice(m.index+m[0].length))
      if ((key.match(/[a-z]{3,}/g)??[]).length<3) continue
      const value=m[0].replace(/\s/g,'').replace(/μ/g,'µ').toLowerCase()
      record(mode+'|'+key,{where:s.section,at:part(s,m),value,mode})
    }
    for (const m of text.matchAll(/\b(?:not (?:statistically )?significant|non[- ]?significant|(?:statistically )?significant|higher|lower|increased|decreased|greater|smaller)\b|(?<![\w.<>≤≥])[-−]?\d*\.?\d+(?:\s?%)?(?!\w)/gi)) {
      const prefix = text.slice(0,m.index), suffix = text.slice(m.index+m[0].length)
      if (/\d/.test(m[0]) && /^\s*(?:to|–|-)\s*\d+[- ]point scale/i.test(suffix) || /[-–]\s*$/.test(prefix) && /^[- ]point scale/.test(suffix) || /^[-– ]?(?:weeks?|hours?|months?|days?|years?)(?:\b|-)/i.test(suffix) || /(?:fig(?:ure)?\.?|table|page|line|experiment|study|trial|example|group|cohort|week|day|year|visit|sample|phase|model|step|section|supplement|[<>≤≥])\s*$/i.test(prefix) || /^\s?(?:days?|months?|years?|hours?|weeks?|min|h|s|hr)\b/i.test(suffix)) continue
      const mode = /\d/.test(m[0]) ? (m[0].includes('%') ? 'percentage' : 'number') : /significant/i.test(m[0]) ? 'significance' : 'direction'
      if (mode==='direction' && /\b(?:not|no|never)\b/i.test(text)) continue
      const key = norm(prefix+' # '+suffix)
      if ((key.match(/[a-z]{3,}/g) ?? []).length < 3) continue
      record([mode,kind(text),key].join('|'),{ where:s.section, at:part(s,m),value:m[0],mode })
    }
  }
  for (const group of facts.values()) {
    const a=group[0]!
    const diff = group.find(b => {
      if (b.where===a.where) return false
      looked++
      if (/direction|significance/.test(a.mode)) return sign(a.value)!==sign(b.value)
      if (/^(unit|time|scale)$/.test(a.mode)) {
        const unit=(s:string)=>s.replace(/^[\d.]+/,'').replace(/s$/,'')
        if (a.mode==='scale') return a.value.replace(/to|–/,'-')!==b.value.replace(/to|–/,'-')
        if (a.mode==='unit' && unit(a.value)===unit(b.value)) return false
        const base:Record<string,number>={mg:.001,'µg':.000001,g:1,kg:1000,mm:1,cm:10,hour:1,day:24,week:168,month:730,year:8760}
        const u=base[unit(a.value)],v=base[unit(b.value)]
        if (!u || !v) return false
        const x=num(a.value.match(/^[\d.]+/)![0]),y=num(b.value.match(/^[\d.]+/)![0])
        return !overlaps(x.lo*u/v,x.hi*u/v,y)
      }
      const x=num(a.value.replace(/[\s%]/g,'')), y=num(b.value.replace(/[\s%]/g,''))
      // A dash before a number may be a minus sign or only punctuation.
      if (Math.abs(x.v)===Math.abs(y.v)) return false
      return !overlaps(x.lo,x.hi,y)
    })
    // Three or more different values under the same words means a pattern of writing, not a slip.
    if (!diff || !/direction|significance/.test(a.mode) && new Set(group.map(b=>b.value.replace(/\s/g,''))).size>2) continue
    const f=issue(c,'agreement',[a.at,...group.filter(b=>b!==a && b!==diff).map(b=>b.at)],[diff.at],'Two descriptions of one result','One passage says “'+a.value+'” and another says “'+diff.value+'”.','The surrounding words describe the same measure. The two accounts differ.','The passages may describe separate analyses.')
    if (/^(unit|time|scale)$/.test(a.mode)) {
      f.headline='The same measure is described in different ways.'
      f.innocent='The paper may give another way of measuring the same thing.'
      f.label='expert'
    }
    f.weight='trust'; found.push(f)
  }
  // An abstract threshold and a range for the same population. A subgroup
  // below a general threshold warrants a question only with a shared outcome.
  for (const s of body.filter(s => s.section==='abstract')) for (const m of s.text.matchAll(/([<>])\s?(\d+(?:\.\d+)?)\s?% of (?:the )?([a-z-]+(?: [a-z-]+)?)/gi)) {
    const noun=m[3]!.split(' ').at(-1)!, key=norm(s.text).split(' ').filter(w=>w.length>=6 && !m[3]!.includes(w))
    const outcome=norm(s.text.slice(0,m.index)).split(' ').filter(w=>w.length>=6 && !/^(?:functions?|affects?|observed|reported|detected|occurred|appears?|occurs?|reached|patients|participants|results?|showed)$/.test(w)).at(-1)
    const hits: Span[]=[]
    for (const t of body.filter(s=>/results|discussion|conclusion/.test(s.section))) for (const z of t.text.matchAll(/(\d+(?:\.\d+)?)(?:\s*(?:–|-|to)\s*(\d+(?:\.\d+)?))?\s?% of (?:the )?([a-z-]+(?: [a-z-]+)?)/gi)) {
      if (!z[3]!.split(' ').includes(noun) || !(outcome ? norm(t.text).split(' ').includes(outcome) : key.some(k=>norm(t.text).split(' ').includes(k)))) continue
      looked++
      if (m[1]==='>' ? Number(z[2]??z[1])<=Number(m[2]) : Number(z[1])>=Number(m[2])) hits.push(part(t,z))
    }
    if (hits.length) found.push({...issue(c,'threshold',[part(s,m)],hits,'A limit in the abstract','The abstract gives a limit that some reported values fall outside.','Check whether the limit describes all the groups in the text.','A value for one group can differ from the value for all groups together.'), label:'expert'})
  }
  // Compare a named row with a prose estimate only if the statistical
  // measure, adjustment, interval level, estimate and one end all match.
  const ratios = new Map<string,{key:string; at:Span; lo:string; hi:string; table:string}[]>()
  function ratioKey(s:string) {
    return s.toLowerCase().replace(/adjusted\s*/,'a').replace(/odds ratio/,'or').replace(/risk ratio/,'rr').replace(/hazard ratio/,'hr').trim()
  }
  for(const t of c.P.tables) if(t.sure) for(const row of dataRows(t)) {
    const name=norm(row.cells.find(q=>q.c===0)?.text??'').replace(/^\s+|\s+$/g,'')
    if(name.length<4 || !/^[a-z ]+$/.test(name))continue
    for(const cell of row.cells.filter(q=>q.c && q.read!=='conflict')) {
      const h=t.heads[cell.c]?.match(/^((?:adjusted |a)?(?:OR|HR|RR|odds ratio|risk ratio|hazard ratio))\b.{0,12}95%\s*CI\b/i)
      const v=cell.text.match(/^(\d+\.\d+)\s*\((\d+\.\d+)\s*(?:to|–|-|,)\s*(\d+\.\d+)\)$/)
      if(!h || !v) continue
      const key=ratioKey(h[1]!)+'|'+Number(v[1])
      const entries=ratios.get(key)??[]
      entries.push({key:name,at:cell,lo:v[2]!,hi:v[3]!,table:t.id})
      ratios.set(key,entries)
    }
  }
  if(ratios.size) for(const s of c.body) for(const m of s.text.matchAll(/\(\s*((?:adjusted |a)?(?:OR|HR|RR|odds ratio|risk ratio|hazard ratio))\s*=\s*(\d+\.\d+)[,;]\s*95%\s*CI[: ]+\s*(\d+\.\d+)\s*(?:to|–|-|,)\s*(\d+\.\d+)\)/gi)) {
    const prefix=' '+norm(s.text.slice(0,m.index))
    const matches=ratios.get(ratioKey(m[1]!)+'|'+Number(m[2]))?.filter(q=>prefix.endsWith(' '+q.key))
    if(matches?.length!==1)continue
    const q=matches[0]!, l=num(q.lo), h=num(q.hi)
    looked++
    if (overlaps(l.lo,l.hi,num(m[3]!))===overlaps(h.lo,h.hi,num(m[4]!))) continue
    const prior=found.find(r=>r.check==='table-text' && r.evidence[0]?.a===q.at.a)
    if(prior)prior.marks.push(part(s,m))
    else found.push(issue(c,'table-text',[part(s,m)],[q.at],'An interval differs from its table',
      'The text gives '+m[3]+' to '+m[4]+'. '+q.table+' gives '+q.lo+' to '+q.hi+'.',
      'The group, estimate and one end of the interval match. The other end differs.',
      'The text and table could describe separate analyses.'))
  }
  const caps = captions(c)
  for (const s of c.body) for (const m of s.text.matchAll(/\b(Fig(?:ure)?\.?|Table)\s*(\d{1,2})([a-z]?)\b/gi)) {
    const table=/table/i.test(m[1]!), n=Number(m[2]), p=m[3]!.toLowerCase()
    if (!n || !m.index || /supplement|appendix|extended data|^Fig|^Table/i.test(s.text)) continue
    const list=table ? c.P.tables.map(t=>Number(t.id.split(' ')[1])) : caps.map(k=>k.n)
    if (!list.includes(n) && list.includes(n-1) && list.includes(n+1) && !c.P.imagePages.length && !new RegExp('(?:^|\\n)'+(table?'Table':'Fig(?:ure)?\\.?')+'\\s*'+n+'\\b','i').test(c.T)) {
      found.push({...issue(c,'pointer',[part(s,m)],[],'A reference we couldn’t follow','We couldn’t locate '+m[0]+'.','The items on either side are present.','It may be in a separate file or a picture.'),label:'expert'}); continue
    }
    if (table) {
      const t=c.P.tables.find(t=>t.id==='Table '+n)
      if (!t?.sure || approximate.test(s.text)) continue
      for (const row of dataRows(t)) {
        const name = norm(row.cells.find(q=>q.c===0)?.text??'')
        if (name.length<5 || !norm(s.text).includes(name)) continue
        for (const q of row.cells.filter(q=>q.c>0 && /^\d+(\.\d+)?%?$/.test(q.text))) {
          const head=norm(t.heads[q.c]??'')
          if (head.length<3 || !norm(s.text).includes(head)) continue
          const values=[...s.text.slice(0,m.index).matchAll(/\b\d+(?:\.\d+)?%?/g)]
          const v=values[0]
          if (!v || values.length!==1 || q.text.endsWith('%')!==v[0].endsWith('%')) continue
          const a=num(q.text.replace('%','')), b=num(v[0].replace('%','')); looked++
          if (!overlaps(a.lo,a.hi,b)) found.push(issue(c,'table-value',[part(s,v)],[q],'A number differs from its table','The text says '+v[0]+' and the table says '+q.text+'.','The group and row name appear in both places.','The sentence may use a different set of observations.'))
        }
      }
      continue
    }
    const cap=caps.find(k=>k.n===n)
    if (!cap || /\([a-z]\)\s+[A-Z]|^Data are|^Scale bar/.test(s.text) || caps.some(k=>s.a>=k.a && s.a<k.b && k.n!==n && k.panels.some(v=>s.a>=v.a && s.a<v.b)) || s.a>=cap.a && s.a<cap.b || !p) continue
    const panel=cap.panels.find(k=>k.id===p)
    if (!panel) continue
    // Group sizes, times and names of tests differ too often for good reasons, such as several groups in one panel.
    const tests=[
      /\b(?:WT|wild[- ]type|knockout|[a-z\d]+(?:\^)?[-−]\/[-−])(?: [A-Z0-9/]+(?: J)?)? (?:mice|rats|animals)\b/i,
      /\b(?:red|blue|green|black|white|filled|open) (?:bars?|dots?|circles?|triangles?|squares?)\s+(?:show|represent|indicate)\s+\w+/i
    ]
    for (const re of tests) {
      const matches=(t:string)=>[...t.matchAll(new RegExp(re,'gi'))]
      const x=matches(s.text), y=matches(panel.text)
      if (x.length!==1 || y.length!==1 || approximate.test(s.text)) continue
      const a=x[0]!, b=y[0]!; looked++
      if (norm(a[0])===norm(b[0])) continue
      // A panel or sentence that compares the two kinds of animal isn't a mismatch.
      if (re===tests[0] && [s.text,panel.text].some(t=>/[-−–]\/[-−–]|\bKO\b|knock-?out/i.test(t) && /\bWT(?! and)(?: \S+){0,2} (?:mice|animals|rats)|wild[- ]?type(?: \S+)? (?:mice|animals|rats)|\bWT and\b[^.]*(?:mice|animals)/i.test(t))) continue
      if (re===tests[0] && /^(WT|wild)/i.test(a[0])===/^(WT|wild)/i.test(b[0])) continue
      if (re===tests[1] && a[0].split(' ').at(-1)!==b[0].split(' ').at(-1)) continue
      found.push(issue(c,'caption',[part(s,a)],[part(panel,b)],'A caption differs from the text',m[0]+' is described in two ways.','The text says “'+a[0]+'”. The caption says “'+b[0]+'”.','The panel may contain more than one group or comparison.'))
    }
  }
  return {found,looked,what:'Descriptions in different parts of the paper'}
}

export function captions(c:Ctx) {
  const start=[...c.T.slice(0,c.P.prose).matchAll(/(?:^|\n|(?<=[.!?]) )(?:(?:Figure|Fig\.?)\s?)(\d{1,2})(?:[.:|]\s*| (?=[A-Z]))(?!continued)/gi)]
  return start.map((m,i)=>{
    const a=m.index+m[0].indexOf(m[1]!), text=c.T.slice(a,Math.min(start[i+1]?.index??c.P.prose,a+5500)).split(/\n(?:DOI|Results|Methods|Discussion|References)\b/i)[0]!
    const tags=[...text.matchAll(/(?:^|[.:\s])\(([a-z])\)\s+(?=[A-Z])/gi)]
    const panels=tags.map((x,j)=>{ const at=a+x.index+x[0].length, t=text.slice(at-a,tags[j+1]?.index).split('\n\n')[0]!.slice(0,600)
      return {id:x[1]!.toLowerCase(),a:at,b:at+t.length,text:t,section:'caption'} })
    return { n:Number(m[1]),a,b:a+text.length,text,panels }
  })
}

// Test the two axes separately. A total need not be the last row.
// Require independent evidence of additivity in neighbouring rows or columns.
export function sums(c:Ctx):Result {
  const found:Raw[]=[]
  let looked=0
  for (const t of c.P.tables) {
    if (!t.sure || /non.exclusive|more than one|multiple responses|overlap/i.test(c.T.slice(...t.caption))) continue
    const rows=dataRows(t).filter(r=>r.cells.some(q=>q.c>0))
    const total=/^(?:total|overall|all (?:patients|participants|groups))\b/i
    for (const vertical of [true,false]) {
      const names=vertical ? rows.map(r=>r.cells.find(q=>q.c===0)?.text??'') : t.heads.slice(1)
      const i=names.findIndex(n=>total.test(n))
      if (i<0 || names.filter(n=>total.test(n)).length!==1) continue
      const runs=vertical ? Array.from({length:t.cols-1},(_,k)=>rows.map(r=>r.cells.find(q=>q.c===k+1))) : rows.map(r=>names.map((_,k)=>r.cells.find(q=>q.c===k+1)))
      const sums=runs.flatMap((run,index)=>{
        const metric=vertical?t.heads[index+1]:rows[index]?.cells[0]?.text
        if (!metric || /\b(?:mean|median|average|per|percent|rate|age|weight|SD|range|ratio|days?|years?|score|index)\b|%/i.test(metric)) return []
        const target=run[i], parts=i===0?run.slice(1):run.slice(0,i)
        if (!target || parts.length<2 || parts.length>60 || parts.some(q=>!q || q.read==='conflict'||cellNum(q.text)===null)) return []
        const v=cellNum(target.text)
        if (v===null) return []
        const sum=parts.reduce((s,q)=>s+cellNum(q!.text)!,0)
        return [{target, v, sum, parts:parts.map(q=>q!)}]
      })
      looked+=sums.length
      if (sums.filter(s=>s.v===s.sum && s.sum>0).length<Math.max(1,sums.length*.6)) continue
      // If the sum is the total printed for another column, the columns were probably read out of line.
      for (const {target,v,sum,parts} of sums) if (v!==sum && v>0 && !(vertical && rows[i]!.cells.some(q=>cellNum(q.text)===sum)) && Math.abs(sum-v)<Math.max(3,.5*v)) {
        const f=issue(c,'total',[target],parts,'A total that doesn’t add up',t.id+' gives '+v+' in all. The '+(vertical?'rows':'columns')+' add up to '+sum+'.','The other totals support adding these counts together.','Some groups may overlap or some entries may be left out.')
        f.working=[...parts.flatMap((q,i)=>[...(i?[{t:'+',kind:'op' as const}]:[]),{t:q.text,kind:'num' as const,at:q}]),{t:'=',kind:'op'},{t:String(sum),kind:'ans'}]
        found.push(f)
      }
    }
  }
  // Compare blocks in a continuation, including journals that lay out
  // several parallel lists under the same headers. Ignore repeated headers.
  const seen=new Map<string,Span[]>()
  for (const t of c.P.tables) {
    const rows=t.rows.filter(r=>!r.head && r.cells.length>=3)
    const width=t.heads.findIndex((h,i)=>i>0 && h===t.heads[0] && !!h)
    const step=width>=3 ? width : t.cols
    if(step<3)continue
    for(let start=0;start+step<=t.cols;start+=step) {
      const blocks=rows.map(r=>r.cells.filter(q=>q.c>=start && q.c<start+step))
      for(let j=0;j+3<=blocks.length;j++){
        const run=blocks.slice(j,j+3)
        if(run.some(b=>b.length!==step || !/[a-z]/i.test(b[0]!.text) || b.some(q=>q.read==='conflict') || !b.slice(1).every(q=>/\d/.test(q.text))))continue
        if(new Set(run.map(b=>b[0]!.text)).size<3)continue
        looked++
        const key=[t.id,start,...run.flat().map(q=>q.text)].join('|')
        const before=seen.get(key), spans=run.map(b=>({a:b[0]!.a,b:b.at(-1)!.b}))
        if(before && /continu/i.test(c.T.slice(...t.caption)) && c.P.page[before[0]!.a]!==t.page && !found.some(f=>f.check==='block' && f.evidenceName===t.id)){
          const f=issue(c,'block',spans,before,'Rows appear twice',t.id+' repeats several entries on another page.','The row names and numbers are the same in both places.','A journal may repeat some entries to help readers follow a long table.')
          f.label='expert';f.evidenceName=t.id;found.push(f)
        }
        seen.set(key,spans)
      }
    }
  }
  return {found,looked,what:'Row and column totals'}
}
