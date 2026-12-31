// Change one source run, before either reading. Require a *new* mark at
// that location. A failure to relocate a run counts as a miss.
import { readFileSync } from 'node:fs'
import { folder } from './folder'
import { pagesOf } from './load'
import { check } from '../../src/checks/run'
import { readPaper } from '../../src/pdf/layout'
const ids=JSON.parse(readFileSync('tests/benchmark.json','utf8')).dev
const totals:Record<string,number[]>={}
for(const id of ids) {
  const pages=await pagesOf(folder+id+'.pdf'), P=readPaper(pages)
  const base=(await check(pages,{name:id,id,date:0},{})).report.findings
  if(base.some(f=>!f.rule?.startsWith('m-')))continue
  const cases=new Map<string,{a:number;s:string;change:string}>()
  for(const m of P.text.matchAll(/(\d+)\s*(?:\/|of)\s*(\d+)\s*\(\s*(\d+(?:\.\d+)?)\s*%\s*\)/g)) {
    const n=+m[2]!, v=+m[3]!
    if(n<10 || Math.abs(100*(+m[1]!)/n-v)>.51)continue
    const a=m.index+m[0].lastIndexOf(m[3]!), section=P.sentences.find(s=>s.a<=a && a<s.b)?.section
    const key=a>P.prose?'table':section==='abstract'?'abstract':/^(?:Fig(?:ure)?\.? \d)/.test(P.text.slice(P.text.lastIndexOf('\n',a)+1,a))?'caption':'text'
    if(!cases.has(key))cases.set(key,{a,s:m[3]!,change:String(v>50?v-12:v+12)})
  }
  for(const t of P.tables) {
    const rows=t.rows.filter(r=>!r.head && r.cells.length>1)
    if(!/^total\b/i.test(rows.at(-1)?.cells[0]?.text??'') || rows.length<3)continue
    for(let i=1;i<t.cols;i++){
      const cells=rows.map(r=>r.cells.find(q=>q.c===i))
      if(cells.some(q=>!q || !/^\d+$/.test(q.text)))continue
      const last=cells.at(-1)!
      if(+last.text>10 && cells.slice(0,-1).reduce((s,q)=>s+Number(q!.text),0)===+last.text)cases.set('total',{a:last.a,s:last.text,change:String(+last.text+3)})
    }
  }
  // Mutate an explicitly printed n in the caption if the text repeats
  // the same n for that panel and no other panel is named in that sentence.
  for(const m of P.text.matchAll(/(?:^|\n)Fig(?:ure)?\.? (\d+)[.: ](.{0,1200})/gi)){
    for(const z of m[2]!.matchAll(/\(([a-z])\)[^(]{0,135}?\bn\s*=\s*(\d+)\b/gi)){
      const n=z[2]!, key=new RegExp('Fig(?:ure)?\\.? '+m[1]+z[1]+'\\b','i')
      if(!P.sentences.some(s=>key.test(s.text)&&new RegExp('\\bn\\s*=\\s*'+n+'\\b','i').test(s.text)))continue
      const a=m.index+m[0].indexOf(m[2]!)+z.index+z[0].lastIndexOf(n)
      cases.set('caption',{a,s:n,change:String(+n+3)})
    }
  }
  for(const [kind,{a,s,change}] of cases){
    const page=pages[P.page[a]!-1]!, it=page.items.find(i=>Math.abs(i.y-P.y[a]!)<1&&i.x<=P.x0[a]!+1&&i.x+i.w>=P.x0[a]!-1&&i.s.includes(s))
    if(!it || it.s.indexOf(s)!==it.s.lastIndexOf(s))continue
    const tally=totals[kind]??=[0,0]
    tally[1]++
    const orig=it.s; it.s=it.s.replace(s,change)
    const r=(await check(pages,{name:id,id,date:0},{})).report
    it.s=orig
    if(r.findings.some(f=>!f.rule?.startsWith('m-')&&f.marks.some(m=>Math.abs(+m.slice(1).split('-')[0]!-a)<4)))tally[0]++
  }
}
console.log(totals)
