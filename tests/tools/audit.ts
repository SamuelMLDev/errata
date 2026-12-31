import { readFileSync, appendFileSync, writeFileSync } from 'node:fs'
import { folder } from './folder'
import { pagesOf } from './load'
import { check } from '../../src/checks/run'
import { readPaper } from '../../src/pdf/layout'
import { screen } from '../../src/checks/gate'
import { runNumbers } from '../../src/checks/numbers'
import { context } from '../../src/checks/context'

const set=JSON.parse(readFileSync('tests/benchmark.json','utf8')), mode=process.argv[2]??'dev', path=folder+mode+'.jsonl'
const ids=mode==='review'? process.argv.slice(3) : set[mode]
if(mode!=='review') writeFileSync(path,'')
for(const id of ids) {
  try {
    const pages=await pagesOf(folder+id+'.pdf')
    const {report:r}=await check(pages,{name:id,date:0,id},{})
    const flags=r.findings.map(f=>[f.rule,f.label,f.serious,f.id,f.quotes.map(q=>q.page)])
    if(mode==='review'){
      for(const f of r.findings.filter(f=>!f.rule?.startsWith('m-'))) console.log(id,f.label,f.rule,typeof f.headline==='string'?f.headline:f.headline.they,f.quotes.map(q=>q.page+': '+q.text).join(' | ').slice(0,600))
      continue
    }
    appendFileSync(path,JSON.stringify({id,pages:pages.length,flags,calculations:r.calculations})+'\n')
  }catch{ console.log('failed',id) }
}
if(mode!=='review')console.log(mode,readFileSync(path,'utf8').trim().split('\n').length)
