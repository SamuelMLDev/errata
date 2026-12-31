import { chromium } from 'playwright'
import { preview } from 'vite'
const s=await preview({preview:{port:0,host:'127.0.0.1'},logLevel:'error'})
const b=await chromium.launch()
try {
  const page=await b.newPage()
  const session=await page.context().newCDPSession(page)
  await session.send('Emulation.setCPUThrottlingRate',{rate:4})
  const url='http://127.0.0.1:'+s.httpServer.address().port+'/'
  for(let i=0;i<3;i++){
    await page.goto(url)
    await page.addInitScript(()=>localStorage.setItem('errata.v2',JSON.stringify({settings:{ai:false,lookups:false,motion:'on'}})))
    await page.reload()
    await page.waitForSelector('#file',{state:'attached'})
    const t=Date.now()
    await page.setInputFiles('#file',(process.env.CORPUS??'../corpus')+'/PMC7308593.pdf')
    await page.waitForSelector('.results')
    console.log('13 pages, 4x slowdown, ms:',Date.now()-t)
    await page.waitForTimeout(1000)
    await page.getByRole('button',{name:'Settings',exact:true}).first().click()
    await page.getByRole('button',{name:'Delete them all'}).click()
  }
} finally {await b.close();await s.close()}
