import { useEffect, useRef, useState } from 'preact/hooks'
import { DEEP } from '../config'
import { copy } from '../copy/copy'
import type { Report } from '../findings/types'
import { serious } from '../findings/summary'
import { readRow, saveRow } from '../store/db'
import { set, state } from '../store/store'
import type { Note } from '../worker/check.worker'

// Late checks can finish in either order. Only add the changes belonging
// to this job and leave the reader's current selection alone.
export async function join(base:Report, r:Report) {
  const id=base.paperId, now=state.report
  if (!now || now.paperId!==id || now.date!==base.date) return
  const add=r.findings.filter(f=>!now.findings.some(g=>g.id===f.id))
  const order={claim:0,result:0,trust:1,minor:2}
  const report={...now,findings:[...now.findings,...add].sort((a,b)=>order[a.affects]-order[b.affects]),
    checked:now.checked.concat(r.checked.slice(base.checked.length)),unchecked:now.unchecked.concat(r.unchecked.slice(base.unchecked.length)),
    anchors:{...now.anchors,...r.anchors},deep:r.deep??now.deep,figures:r.figures||now.figures}
  const count=serious(report.findings).length
  set({ report, papers:state.papers.map(p=>p.id===id?{...p,serious:count}:p) })
  const row=await readRow(id)
  if(row && state.report===report && state.papers.some(p=>p.id===id)) await saveRow({...row,report,serious:count})
}

export function Late({report}:{report:Report}) {
  const [status,show]=useState(''), [busy,setBusy]=useState(false), job=useRef<Worker|null>(null)
  const d=copy.deep, enabled=state.settings.ai, doc=state.doc
  function stop() { job.current?.terminate(); job.current=null; setBusy(false); show(d.stopped) }
  useEffect(()=>()=>{job.current?.terminate(); job.current=null},[])
  useEffect(()=>{ if(!enabled && busy) stop() },[enabled])
  async function start() {
    if (!doc || !state.settings.ai || report.deep || job.current) return
    const worker=new Worker(new URL('../worker/check.worker.ts', import.meta.url),{type:'module'})
    job.current=worker; setBusy(true);show(copy.checking.reading)
    const active=()=>job.current===worker && state.settings.ai && state.report?.paperId===report.paperId
    const fail=()=>{ if (active()) {stop();show(d.failed)} }
    worker.onerror=fail
    worker.onmessage=(e:MessageEvent<Note>)=>{
      if(!active()) return
      const x=e.data
      if(x.t==='progress') show(x.done+' of '+x.total+' parts checked')
      if(x.t==='failed') fail()
      if(x.t==='late') { worker.terminate();job.current=null;setBusy(false);show('');void join(report,x.r) }
    }
    try {
      const { readItems }=await import('../pdf/items')
      const pages=await readItems(doc.doc as never,n=>show('Reading page '+n+' of '+doc.pages),()=>!active())
      if(active()) worker.postMessage({pages,ai:true,deep:report})
    } catch { fail() }
  }
  useEffect(()=>{
    if(!doc || report.figures)return
    let cancelled=false, w:Worker|undefined
    const failed=()=>{
      w?.terminate()
      if(!cancelled)void join(report,{...report,figures:true,unchecked:report.unchecked.concat({what:'Figures',why:'We couldn’t read the drawings on this device.'})})
    }
    const start=async()=>{
      const [{readItems},{graphics},{OPS}]=await Promise.all([import('../pdf/items'),import('../pdf/graphics'),import('pdfjs-dist')])
      const pages=await readItems(doc.doc as never,undefined,()=>cancelled)
      if(cancelled)return
      const worker=new Worker(new URL('../worker/figures.worker.ts',import.meta.url),{type:'module'})
      w=worker
      let n=0
      worker.onerror=failed
      worker.onmessage=async(e:MessageEvent<Report|null>)=>{
        if(cancelled)return
        if(e.data){worker.terminate(); void join(report,e.data);return}
        if(++n>doc.pages){worker.postMessage({base:report});return}
        try {
          const g=await graphics(doc.doc,n,OPS)
          if(!cancelled)worker.postMessage({g})
        } catch { if(!cancelled)worker.postMessage({g:{page:n,images:[],paths:[],missed:1}}) }
      }
      worker.postMessage({pages})
    }
    const timer=setTimeout(()=>void start().catch(failed),450)
    return ()=>{cancelled=true;clearTimeout(timer);w?.terminate()}
  },[doc,report.figures])
  if(!DEEP || !enabled || report.claimsBy==='used-up') return null
  const done=report.deep?.status
  return <div class="wrap deep">
    {!done && <><button type="button" class="btn" onClick={()=>busy?stop():void start()}>{busy?copy.checking.stop:d.button}</button>
      <p>{d.note}</p></>}
    <p role="status">{done==='done'?d.done:done==='limit'?d.limit:done==='used-up'?copy.used.title:done?d.failed:status}</p>
  </div>
}
