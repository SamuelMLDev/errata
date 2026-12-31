import { messages, OUT, validAnswer, validRequest, type AiRequest } from '../ai/tasks'
import { questions, type Topic } from '../ai/questions'
import type { Report, Unchecked } from '../findings/types'
import type { Sentence } from '../pdf/types'
import { judge, plainClaims, rank, secondLook, skepticRequest, type SkepticAnswer } from './claims'
import { issue } from './compare'
import type { Ctx, Raw } from './context'
import { deepQuestions, kindOf } from './paperwork'
import { build } from './report'
import type { AiReply } from './run'

// Workers AI pricing for @cf/zai-org/glm-4.7-flash. Reserve one token per
// UTF-8 byte plus template overhead before dispatch. Never retry a paid unit.
export const units=(input:number,output:number)=>(5500*input+36400*output)/1e6
const bytes=(s:string)=>new TextEncoder().encode(s).length
const reserve=(r:AiRequest)=>units(bytes(JSON.stringify(messages(r)))+512,OUT[r.task])
const address=/@|correspondence|postal address|affiliations?|^department of|university of .{0,80}(?:USA|UK|China|Canada)|^received:|^accepted:|^copyright|^doi:|^https?:/i
const names:Record<string,string>={front:'Opening pages',front2:'Opening pages',end:'End notes',data:'Data',funding:'Funding',conflicts:'Interests'}
const title=(s:string)=>names[s]??s[0]!.toUpperCase()+s.slice(1)
export function sections(c:Ctx) {
  const list=new Map<string,Sentence[]>()
  function add(s:Sentence) {
    if (address.test(s.text) || s.text.length<4) return
    const a=list.get(s.section)??[]
    for (let at=0;at<s.text.length;) {
      let end=Math.min(at+680,s.text.length)
      if (end<s.text.length) end=Math.max(at+400,s.text.lastIndexOf(' ',end))
      a.push({a:s.a+at,b:s.a+end,text:s.text.slice(at,end),section:s.section})
      at=end
    }
    list.set(s.section,a)
  }
  for(const s of c.body) {
    if(s.section==='front' && s.a>=c.P.title[1] && s.text.length<100) continue
    add(s)
  }
  for(const t of c.P.tables) {
    const [a,b]=t.caption
    add({a,b,text:c.T.slice(a,b),section:t.id})
    for(const row of t.rows) {
      const a=row.cells[0]?.a,b=row.cells.at(-1)?.b
      if(a!==undefined && b!==undefined && !row.cells.some(q=>q.read==='conflict')) add({a,b,text:c.T.slice(a,b),section:t.id})
    }
  }
  const main=['abstract','results','methods','conclusion','discussion','front','introduction']
  const order=(s:string)=>main.includes(s)?main.indexOf(s):8
  const jobs:{ name:string; lines:Sentence[]; req:AiRequest; priority:number }[]=[]
  const kind=kindOf(c)
  for(const [name,ss] of list) {
    let n=0
    while(ss.length) {
      const lines:Sentence[]=[]
      let size=0
      while(ss.length && lines.length<54 && size+bytes(ss[0]!.text)<12300) {
        const s=ss.shift()!
        lines.push(s); size+=bytes(s.text)
      }
      const context=c.body.filter(s=>s.section!==name && /abstract|results|methods|conclusion/.test(s.section) && /primary|outcome|conclude|found|group|significan/i.test(s.text) && !address.test(s.text) && s.text.length<450).slice(0,4)
      const req:AiRequest={ task:'section',topics:deepQuestions(kind,name), lines:[...lines,...context].map((s,i)=>({n:i+1,t:s.text})) }
      jobs.push({name:title(name)+' '+(++n), lines:[...lines,...context],req,priority:order(name)+8*(n-1)})
    }
  }
  return jobs.sort((a,b)=>a.priority-b.priority)
}

const clues:Record<Topic,RegExp>={
  fair:/baseline|unmatched|imbalance/i,control:/no (?:control|comparison)|without (?:a )?control|uncontrolled/i,
  cause:/caus|led to|leads? to|prevent|reduc|improv|protect|effect|impact|increas|decreas|contribut/i,scope:/all |general|everyone|population|patients|people|should|widely|countr/i,
  null:/\bno\b|\bnot\b|similar|comparable|equivalent/i,secondary:/secondary|subgroup|post.hoc/i,
  contrast:/significan|only|whereas|but not|\bp\s?[<=>]/i,multiple:/multiple|comparison|uncorrected|\bp\s?[<=>]|outcomes|variables|tests?\b/i,
  excluded:/exclu|omit|discard/i,switched:/chang|switch|amend|deviat/i,
  repeats:/independent|replicates|repeated/i,confound:/confound|adjust/i,
  reported:/not (?:shown|reported|presented)|omitted/i,unsupported:/conclu|suggest|demonstrate|show/i
}
const clear:Partial<Record<Topic,RegExp>>={
  fair:/matched groups|balanced at baseline|baseline adjustment/i,
  control:/control (?:arm|group)|placebo|sham|vehicle control|untreated/i,
  cause:/cannot (?:infer|establish|determine|prove)|causality|causal (?:relation|inference|link)|randomly (?:assigned|allocated)|were randomi[sz]ed/i,
  null:/equivalence|non.inferior|cannot exclude|low power/i,
  contrast:/interaction|direct comparison|compared directly/i,
  multiple:/holm|bonferroni|adjusted p|multiplicity|false discovery|exploratory/i,
  excluded:/pre.specified|a priori|before data collection/i,
  repeats:/random effects?|mixed model|accounted for clustering|averaged within/i,
  confound:/adjusted for|controlled for|propensity|covariate/i,
  reported:/supplement|appendix|all outcomes|supporting information/i
}
export function late(c:Ctx,base:Report,raw:Raw[],name:string,items:string[],gaps:Unchecked[]) {
  const claims=plainClaims(c)
  const add=build(c,rank(c,judge(c,raw,claims,false)),claims,base,{checked:[],unchecked:[],stage:'done',claimsBy:'off'})
  const findings=[...base.findings]
  for(const f of add.findings) if(!findings.some(x=>x.id===f.id || x.name===f.name && x.marks.some(m=>f.marks.includes(m)))) findings.push(f)
  const priority={claim:0,result:0,trust:1,minor:2}
  findings.sort((x,y)=>priority[x.affects]-priority[y.affects])
  return {...base,findings,anchors:{...base.anchors,...add.anchors},checked:[...base.checked,...(items.length?[{name,items,summary:items.length+' parts'}]:[])],unchecked:[...base.unchecked,...gaps]}
}

type Answer={answers:{id:Topic;answer:'yes'|'no'|"can't tell";lines:number[]}[]}
export async function deep(c:Ctx,base:Report,ask:(r:AiRequest)=>Promise<AiReply>,progress:(done:number,total:number)=>void) {
  const jobs=sections(c), checked:string[]=[], skipped:string[]=[], gaps:Unchecked[]=[], found:Raw[]=[]
  let spent=0, bad=0, status:'done'|'used-up'|'failed'|'limit'='done'
  const send=async(r:AiRequest)=>{
    if(!validRequest(r) || bytes(JSON.stringify(r))>40000) { status='failed'; return null }
    if(spent+reserve(r)>250) { status='limit'; return null }
    const a=await ask(r).catch(():AiReply=>({error:'failed'}))
    if('error' in a) { status=a.error; spent+=reserve(r); return null }
    if(!Number.isSafeInteger(a.usage?.input) || !Number.isSafeInteger(a.usage.output) || a.usage.input<=0 || a.usage.output<=0 || !validAnswer(r.task,a.answer,r)) {status='failed';spent+=reserve(r);return null}
    spent+=units(a.usage.input,a.usage.output)
    return a.answer
  }
  progress(0,jobs.length)
  for(const [i,job] of jobs.entries()) {
    const res=await send(job.req) as Answer|null
    // One part that can't be read is listed as unread. Three, or no allowance, ends it.
    if(!res) { if((status as string)==='failed' && ++bad<3) { status='done'; skipped.push(job.name); continue } skipped.push(...jobs.slice(i).map(j=>j.name)); break }
    const pending:Raw[]=[]
    for(const x of res.answers) {
      if(x.answer!==(x.id==='reported'?'no':'yes')) continue
      const cited=x.lines.map(n=>job.lines[n-1]!), words=cited.map(s=>s.text).join(' ')
      if(!clues[x.id].test(words) || !cited.length || cited.some(s=>s.text!==c.T.slice(s.a,s.b))) continue
      if(/^(scope|unsupported|secondary|fair)$/.test(x.id) && cited.length<2) continue
      const [,headline,why]=questions[x.id]
      const f=issue(c,'deep',[cited[0]!],cited.slice(1),headline.replace(/\.$/,''),headline,why,'The detail may be explained in another part of the study.')
      f.key='d-'+x.id+'-'+cited[0]!.a; f.search=clear[x.id]; f.label='expert'; f.weight='trust'; f.needs='claims'
      if(!f.search?.test(c.T) && !found.some(g=>g.key===f.key)) pending.push(f)
    }
    const review=skepticRequest(c,pending)
    if(review) {
      const a=await send({...review.req,task:'defence'}) as SkepticAnswer|null
      if(!a) { if((status as string)==='failed' && ++bad<3) { status='done'; skipped.push(job.name); continue } skipped.push(...jobs.slice(i).map(j=>j.name)); break }
      found.push(...secondLook(pending,a,review.book).kept)
    }
    checked.push(job.name);progress(checked.length,jobs.length)
  }
  if(skipped.length) gaps.push({what:'Deep check',why:'Left unread or unfinished. '+skipped.join(', ')+'.'})
  const report=late(c,base,found,'Deep check',checked,gaps)
  return {...report,deep:{status:status as string,units:spent}}
}
