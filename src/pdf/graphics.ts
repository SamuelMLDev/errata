import type { PDFDocumentProxy } from 'pdfjs-dist'
import { rules } from '../checks/settings'
export type ImageDataIn = {width:number;height:number;data?:Uint8Array|Uint8ClampedArray;bitmap?:ImageBitmap;kind:number}
export type Graphics = {page:number; images:ImageDataIn[]; paths:number[][]; missed:number}

// pdf.js decodes in its own thread. Keep at most one page in flight.
// The PDF viewer owns the underlying buffers, so never detach them.
export async function graphics(doc:PDFDocumentProxy,n:number,ops:typeof import('pdfjs-dist').OPS):Promise<Graphics> {
  const page=await doc.getPage(n), v=page.getViewport({scale:1}), list=await page.getOperatorList()
  const out:Graphics={page:n,images:[],paths:[],missed:0}
  const stack:number[][]=[]
  let m=v.transform, pixels=0
  for(let i=0;i<list.fnArray.length;i++) {
    const op=list.fnArray[i], a=list.argsArray[i]
    if(op===ops.save) stack.push(m)
    if(op===ops.restore) m=stack.pop()??v.transform
    if(op===ops.transform) {
      const [x,y,z,w,u,h]=m
      m=[x*a[0]+z*a[1],y*a[0]+w*a[1],x*a[2]+z*a[3],y*a[2]+w*a[3],x*a[4]+z*a[5]+u,y*a[4]+w*a[5]+h]
    }
    if(op===ops.constructPath && (a[0]===ops.fill || a[0]===ops.fillStroke) && a[2] && out.paths.length<1200 && !m[1] && !m[2]) {
      const [x,y,w,h]=a[2], x0=x*m[0]+m[4], x1=w*m[0]+m[4], y0=y*m[3]+m[5], y1=h*m[3]+m[5]
      const path=a[1]?.[0]
      if(path && (path.length===13 || path.length===16 || path.length===32)) out.paths.push([Math.min(x0,x1),Math.min(y0,y1),Math.abs(x1-x0),Math.abs(y1-y0)])
    }
    if(op!==ops.paintImageXObject && op!==ops.paintInlineImageXObject) continue
    const store=String(a[0]).startsWith('g_')?page.commonObjs:page.objs
    const im=op===ops.paintInlineImageXObject?a[0]:store.has(a[0])?store.get(a[0]):null
    if(!im) {out.missed++;continue}
    const {width,height,data,bitmap,kind}=im
    if(width<90||height<90)continue
    if(!rules.panels!.on) {
      // Keep the presence of a photograph as a veto on chart reading.
      out.images.push({width,height,kind})
      continue
    }
    if(pixels+width*height>10000000 || (!bitmap && !data)) {out.missed++; continue}
    pixels+=width*height
    out.images.push({width,height,kind,data,bitmap})
  }
  return out
}
