import type { Graphics,ImageDataIn } from '../pdf/graphics'
import { rules } from './settings'
import { captions, issue } from './compare'
import type { Ctx, Raw, Span } from './context'
import type { Unchecked } from '../findings/types'

type Region={x:number;y:number;w:number;h:number}
type Panel={w:number;h:number;data:Uint8Array;at:Span;id:string}
const reuse=/shared|same (?:control|image|panel|sample)|reproduced|reused|also shown|as (?:in|shown)|adapted from|representative of|reprinted/i
function pixels(im:ImageDataIn) {
  const scale=Math.min(1,768/Math.max(im.width,im.height)), w=Math.floor(im.width*scale), h=Math.floor(im.height*scale)
  let src=im.data, stride=im.kind===2?3:4, width=im.width
  if(im.bitmap) {
    const canvas=new OffscreenCanvas(w,h), ctx=canvas.getContext('2d')!
    ctx.drawImage(im.bitmap,0,0,w,h); src=ctx.getImageData(0,0,w,h).data; stride=4;width=w
  }
  if(!src || src.length<width*(im.bitmap?h:im.height)*stride) return null
  const data=new Uint8Array(w*h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=stride*(im.bitmap?y*w+x:Math.floor(y/scale)*width+Math.floor(x/scale))
    data[y*w+x]=(src[i]!+2*src[i+1]!+src[i+2]!)/4
  }
  return {data,w,h}
}

// Separate panels at white gutters. Ignore outer margins, titles and narrow
// strips. A textured interior is required to exclude most axes and keys.
export function splitImage(im:ImageDataIn) {
  const p=pixels(im)
  if(!p)return []
  const {w,h,data}=p, result:{data:Uint8Array;w:number;h:number}[]=[]
  function cut(r:Region,depth:number) {
    if(r.w<46||r.h<46||depth>10||result.length>=24)return
    const rows=new Uint16Array(r.h),cols=new Uint16Array(r.w)
    for(let i=0;i<r.h;i++)for(let j=0;j<r.w;j++) if(data[(r.y+i)*w+j+r.x]!<238) { rows[i]++;cols[j]++ }
    for(const a of [rows,cols]){
      const horizontal=a===rows, size=horizontal?r.w:r.h
      let start=0, end=a.length
      while(start<end && a[start]!<size*.04) start++
      while(end>start && a[end-1]!<size*.04) end--
      const sub=(l:number,u:number)=>horizontal?{...r,y:r.y+l,h:u-l}:{...r,x:r.x+l,w:u-l}
      if(start>0||end<a.length) {cut(sub(start,end),depth+1);return}
      let run=0
      for(let j=0;j<a.length;j++) {
        run=a[j]!<size*.025?run+1:0
        if(run>=2 && j>10 && j<a.length-10) {cut(sub(0,j-run+1),depth+1);cut(sub(j+1,a.length),depth+1);return}
      }
    }
    if(r.w/r.h>4 || r.h/r.w>4)return
    const out=new Uint8Array(64*64)
    let texture=0
    for(let i=0;i<64;i++)for(let j=0;j<64;j++){
      const at=(r.y+Math.floor((i+.5)*r.h/64))*w+r.x+Math.floor((j+.5)*r.w/64)
      const v=data[at]!
      out[i*64+j]=v
      if(j && v>5 && v<245 && Math.abs(v-out[i*64+j-1]!)>5) texture++
    }
    if(texture>340) result.push({data:out,w:r.w,h:r.h})
  }
  cut({x:0,y:0,w,h},0)
  return result
}

// Normalised correlation tolerates exposure differences. Compare all eight
// orientations, then test smaller windows only after a coarse match.
export function alike(a:Uint8Array,b:Uint8Array) {
  function corr(k:number,sz:number,x:number,y:number,step:number){
    let A=0,B=0,AA=0,BB=0,AB=0,n=0
    for(let i=4;i<60;i+=step)for(let j=4;j<60;j+=step){
      const u=k&1?63-j:j,v=k&2?63-i:i
      const l=a[(k&4?u*64+v:v*64+u)]!, r=b[(y+Math.floor(i*sz/64))*64+x+Math.floor(j*sz/64)]!
      A+=l;B+=r;AA+=l*l;BB+=r*r;AB+=l*r;n++
    }
    return (n*AB-A*B)/Math.sqrt((n*AA-A*A)*(n*BB-B*B))
  }
  for(const size of [64,56,48])for(const x of new Set([0,(64-size)/2,64-size]))for(const y of new Set([0,(64-size)/2,64-size]))for(let k=0;k<8;k++)
    if(corr(k,size,x,y,8)>.88 && corr(k,size,x,y,2)>.964)return true
  return false
}

export class Figures {
  found:Raw[]=[]
  gaps:Unchecked[]=[]
  items:string[]=[]
  private prior:Panel[]=[]
  private caps:ReturnType<typeof captions>
  constructor(readonly c:Ctx){this.caps=captions(c)}
  page(g:Graphics) {
    const c=this.c, P=c.P, caps=this.caps.filter(t=>P.page[t.a]===g.page)
    if(caps.length!==1 || g.missed) {if(g.images.length || caps.length || g.missed)this.gaps.push({what:'Page '+g.page,why:'We couldn’t reliably pair the pictures and captions.'});return}
    const cap=caps[0]!, at={a:cap.a,b:Math.min(cap.a+160,cap.b)}, tag='Figure '+cap.n
    const panelList=cap.panels.filter((p,i)=>p.id===String.fromCharCode(97+i))
    const tiles=rules.panels!.on?g.images.flatMap(splitImage):[]
    if(tiles.length && !reuse.test(cap.text.slice(0,1200))){
      const labelled=tiles.length===panelList.length
      // An unlabelled fragment inside a composite could be a logo or key.
      if(!labelled && tiles.length>1) { this.gaps.push({what:tag,why:'We couldn’t match all the picture parts to the caption.'});return }
      for(const [i,tile] of tiles.entries()) {
        const part=labelled?panelList[i]:undefined
        const current={...tile,id:tag+(part?.id??''),at:part?{a:part.a,b:Math.min(part.a+150,part.b)}:at}
        for(const prev of this.prior) {
          if(prev.id===current.id || Math.abs(Math.log((prev.w/prev.h)/(tile.w/tile.h)))>.35 && Math.abs(Math.log((prev.w/prev.h)*(tile.w/tile.h)))>.35)continue
          if(!alike(prev.data,tile.data)&&!alike(tile.data,prev.data))continue
          const t=P.text.slice(prev.at.a,prev.at.b), u=P.text.slice(current.at.a,current.at.b)
          if(t===u||reuse.test(t+' '+u))continue
          const f=issue(c,'panels',[current.at],[prev.at],'Two similar panels','These two panels look the same. The captions describe different things.',prev.id+' and '+current.id+' have a similar pattern, even away from the edges.','They may share a control, or there may have been a mix-up when the figure was put together.')
          f.label='expert';this.found.push(f);break
        }
        this.prior.push(current)
        if(this.prior.length>64)this.prior.shift()
      }
      this.items.push(tag+' · '+tiles.length+' picture parts')
    } else if(g.images.length) this.gaps.push({what:tag,why:rules.panels!.on?'We couldn’t separate the pictures or rule out a shared example.':'We left out picture comparisons because they can mistake a shared example for a problem.'})
    const text=P.source[g.page-1]!.items.filter(t=>t.y<P.y[cap.a]! && t.y>P.y[cap.a]!-440)
    const letters=text.filter(t=>/^[A-Z]$/.test(t.s.trim())&&t.fs>=10).map(t=>t.s.trim().toLowerCase())
    if(!g.images.length && g.paths.length && letters.length>=3 && panelList.length>=4 && letters.length===panelList.length-1 && letters.every(l=>panelList.some(p=>p.id===l)) && new Set(letters).size===letters.length) {
      const absent=panelList.find(p=>!letters.includes(p.id))!
      const f=issue(c,'letters',[absent],[],'A panel may be missing',tag+' names panel '+absent.id.toUpperCase()+', which we couldn’t locate.','The other panel letters appear beside the drawing.','The letter may be part of the drawing itself.')
      f.label='expert';this.found.push(f)
    }
    if(g.paths.length && !g.images.length) {
      const ticks=text.filter(t=>/^\d+(?:\.\d+)?%?$/.test(t.s.trim()))
      const zero=ticks.find(t=>/^0%?$/.test(t.s.trim()))
      if(!zero)return
      const axis=ticks.filter(t=>Math.abs(t.x+t.w-zero.x-zero.w)<3 && t.y<zero.y-8)
      const scales=axis.map(t=>parseFloat(t.s)/(zero.y-t.y))
      if(scales.length<2 || Math.max(...scales)>1.04*Math.min(...scales))return
      const range=Math.max(...axis.map(t=>parseFloat(t.s)))
      const bars=g.paths.filter(([x,y,w,h])=>x>zero.x+zero.w && w>5 && w<70 && h>8 && Math.abs(y+h-zero.y)<6)
      const points=g.paths.filter(([x,y,w,h])=>x>zero.x+zero.w && w>=3 && w<10 && Math.abs(w-h)<1 && y<zero.y)
      for(const [x,y,w,h] of (bars.length>=2?bars:points.length>=3?points:[])) {
        const group=text.find(t=>t.y>zero.y && t.y<zero.y+28 && Math.abs(t.x+t.w/2-x-w/2)<6 && /^[a-z]{3,}$/i.test(t.s))
        if(!group)continue
        const value=(zero.y-y-(bars.length>=2?0:h/2))*scales[0]!
        this.items.push(tag+' · '+group.s)
        for(const s of c.body) {
          if(s.a>=cap.a && s.a<cap.b || !new RegExp(tag+'(?![0-9])').test(s.text) || !s.text.includes(group.s) || /approx|roughly|about|adjusted/i.test(s.text))continue
          const m=s.text.match(new RegExp('\\b'+group.s+' (?:was |at |= )?(\\d+\\.?\\d*)%'))
          if(!m || !axis.every(t=>t.s.includes('%')) || Math.abs(+m[1]!-value)<Math.max(.15*range,5))continue
          const f=issue(c,'chart',[s],[at],'A chart and the text differ','The chart shows about '+Math.round(value)+'% for '+group.s+'.','The text gives '+m[1]+'%. We allowed extra room for reading the scale.','The chart may show a different comparison.')
          f.label='expert';this.found.push(f)
        }
      }
    }
  }
}
