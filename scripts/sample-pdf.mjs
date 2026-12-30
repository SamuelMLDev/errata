// Prints the sample paper to a real PDF, which then goes through the same checks as any other.
import { createServer } from 'vite'
import { chromium } from 'playwright'
const s = await createServer({ server: { port: 5199 }, logLevel: 'error' }); await s.listen()
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), p = await b.newPage(); await p.goto('http://localhost:5199/scripts/sample/index.html'); await p.waitForSelector('.pp:nth-child(4)'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400)
await p.pdf({ path: 'src/sample/sample.pdf', width: '640px', height: '828px', printBackground: true }); await b.close(); await s.close()
