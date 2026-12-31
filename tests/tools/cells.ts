import { readFileSync } from 'node:fs'
import { folder } from './folder'
import { load } from './load'
const ids=JSON.parse(readFileSync('tests/benchmark.json','utf8'))[process.argv[2]??'dev']
const norm=(s:string)=>s.toLowerCase().replace(/\^.*$|[*†‡§]+$/g,'').replace(/[−–‐‑]/g,'-').replace(/·/g,'.').replace(/\s/g,'')
const totals={correct:0,wrong:0,unread:0,bothCorrect:0,bothWrong:0,conflict:0,papers:0}
for(const id of ids) {
  const truth=JSON.parse(readFileSync(folder+id+'.grid','utf8')) as [number,string[]][]
  const p=await load(folder+id+'.pdf')
  totals.papers++
  const seen=new Set()
  for(const [number,words] of truth){
    const row=words.map(norm), targets=row.map((v,i)=>({v,i})).filter(x=>x.i>0 && /\d/.test(x.v) && x.v.length<40)
    if(!targets.length)continue
    // Bind by table number and one-to-one row match. Never reuse a row or
    // move a number to another column to improve the score.
    const options=p.tables.filter(t=>t.id==='Table '+number).flatMap(t=>t.rows.filter(r=>!seen.has(r)).map(r=>{
      const at=(i:number)=>r.cells.find(q=>q.c===i)
      const same=targets.filter(x=>norm(at(x.i)?.text??'')===x.v).length
      const name=!!row[0] && norm(at(0)?.text??'')===row[0]
      return {r,at,score:(name?3:0)+same,ok:name || same>=Math.max(2,targets.length*.66)}
    })).filter(k=>k.ok).sort((a,b)=>b.score-a.score)
    const best=options[0]
    if(best)seen.add(best.r)
    for(const {v,i} of targets) {
      const q=best?.at(i)
      if(!q || q.read==='conflict'|| !/\d/.test(q.text)){ totals.unread++; if(q?.read==='conflict')totals.conflict++; continue }
      if(norm(q.text)===v){totals.correct++; if(q.read==='both')totals.bothCorrect++}
      else {totals.wrong++; if(q.read==='both')totals.bothWrong++}
    }
  }
}
console.log(totals)
