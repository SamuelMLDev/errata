import type { Report } from '../findings/types'
import type { Graphics } from '../pdf/graphics'
import type { PageIn } from '../pdf/types'
import { context } from '../checks/context'
import { readPaper } from '../pdf/layout'
import { late } from '../checks/deep'
import { Figures } from '../checks/figures'

let figures:Figures
onmessage=(e:MessageEvent<{pages:PageIn[]}|{g:Graphics}|{base:Report}>)=>{
  const msg=e.data
  if('pages' in msg) figures=new Figures(context(readPaper(msg.pages)))
  if('g' in msg) {
    figures.page(msg.g)
    for (const im of msg.g.images) im.bitmap?.close()
  }
  if('base' in msg) {
    const report=late(figures.c,msg.base,figures.found,'Figures',figures.items,figures.gaps)
    postMessage({...report,figures:true})
  } else postMessage(null)
}
