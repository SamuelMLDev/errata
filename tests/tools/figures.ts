import { getDocument,OPS } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { readFileSync } from 'node:fs'
import { folder } from './folder'
import { readItems } from '../../src/pdf/items'
import { readPaper } from '../../src/pdf/layout'
import { context } from '../../src/checks/context'
import { Figures } from '../../src/checks/figures'
import { graphics } from '../../src/pdf/graphics'
import { screen } from '../../src/checks/gate'
import { rules } from '../../src/checks/settings'
if (process.argv.includes('--panels')) rules.panels!.on=true
const b=JSON.parse(readFileSync('tests/benchmark.json','utf8'))
for(const id of [...b.known,...b.held.slice(0,30)]){
  const doc=await getDocument({data:new Uint8Array(readFileSync(folder+id+'.pdf')),verbosity:0}).promise
  const c=context(readPaper(await readItems(doc as never))),f=new Figures(c)
  for(let n=1;n<=doc.numPages;n++){
    try {f.page(await graphics(doc,n,OPS))} catch {f.gaps.push({what:'page',why:'error'})}
    ;(await doc.getPage(n)).cleanup()
  }
  console.log(id,f.items.length,f.gaps.length,screen(c,f.found).map(q=>q.check+' '+q.explain).slice(0,4))
  await doc.loadingTask.destroy()
}
