// Public benchmark papers only. Never print paper text or provider responses.
import { readFileSync } from 'node:fs'
import { folder } from './folder'
import { pagesOf } from './load'
import { check, type AiReply } from '../../src/checks/run'
import { deep, units } from '../../src/checks/deep'
import { context } from '../../src/checks/context'
import { readPaper } from '../../src/pdf/layout'
import type { AiRequest } from '../../src/ai/tasks'
const live='https://errata.soledun89.workers.dev', mode=process.argv[2]??'ordinary'
const origin=process.env.LOCAL_AI==='1'?'http://127.0.0.1:8787':live
let used=0, stop=false, calls=0
async function ask(r:AiRequest):Promise<AiReply> {
  if(stop) return {error:'failed'}
  const response=await fetch(origin+'/api/ai',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(r),signal:AbortSignal.timeout(60000)})
  if(!response.ok) {stop=true; console.log('stopped',response.status);return {error:'failed'}}
  const x=await response.json() as AiReply
  if('error' in x){stop=true; return x}
  calls++
  used+=units(x.usage.input,x.usage.output)
  return x
}
const held:string[]=JSON.parse(readFileSync('tests/benchmark.json','utf8')).held
const ids=process.argv.includes('--clean')?held.filter(k=>k!=='PMC11067700').slice(0,30):held.slice(0,30)
for(const id of ids){
  used=0;calls=0
  const pages=await pagesOf(folder+id+'.pdf')
  const {report}=await check(pages,{name:id,id,date:0},mode==='ordinary'?{ask}:{})
  const r=mode==='ordinary'?report:await deep(context(readPaper(pages)),report,ask,()=>{})
  console.log(id,mode,calls,used,r.deep?.status??r.claimsBy,r.findings.filter(f=>f.serious).map(f=>f.id))
  if(process.argv.includes('--review')) for(const f of r.findings) console.log(f.rule,f.label,f.quotes.map(q=>q.page))
  if(stop)break
}
