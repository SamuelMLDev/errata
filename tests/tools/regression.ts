import assert from 'node:assert/strict'
import { folder } from './folder'
import { pagesOf } from './load'
import { check } from '../../src/checks/run'
for(const [id,rule,pages] of [
  ['elife-05462-v2','threshold',[1,8]],
  ['elife-67029-v2','caption',[10,11]],
  ['elife-11614-v2','total',[6]],
  ['PMC7067438','m-ethics',[]],
  ['PMC7437471','block',[10,11]],
  ['PMC7217462','table-text',[1,9,10]]
] as const) {
  const {report}=await check(await pagesOf(folder+id+'.pdf'),{name:id,id,date:0},{})
  const matches=report.findings.filter(f=>f.rule===rule)
  if(!pages.length) assert.equal(matches.length,0,id)
  else {
    assert.equal(matches.length,id==='PMC7217462'?2:1,id)
    for(const f of matches) assert.deepEqual([...new Set(f.quotes.map(q=>q.page))].sort((a,b)=>a-b),pages,id)
  }
  console.log('ok',id)
}
