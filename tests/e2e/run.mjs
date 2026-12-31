/* Full run-throughs in a real browser. Build first, then: npm run e2e */
import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const s = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' }), U = 'http://127.0.0.1:' + s.httpServer.address().port + '/', b = await chromium.launch()
const open = async (o = {}, api = 'used-up') => { const p = await (await b.newContext({ viewport: { width: 1366, height: 768 }, ...o })).newPage(), bad = []; p.on('pageerror', e => bad.push(String(e))); p.sent = []
  await p.route('**/api/**', r => { p.sent.push(r.request().url()); return r.request().url().includes('/api/ai') ? r.fulfill({ status: 429, json: { error: api } }) : r.fulfill({ json: { found: [], failed: 0 } }) }); await p.goto(U); p.bad = bad; return p }
const button = (p, t) => p.getByRole('button', { name: t, exact: true }).first(), test = async (name, f) => { try { await f(); console.log('ok   ', name) } catch (e) { console.log('FAIL ', name, e.message.split('\n')[0]); process.exitCode = 1 } }
await test('the sample, from the first page to a fixed problem and back', async () => {
  const p = await open(); await button(p, 'Try it on a sample paper').click(); await p.waitForSelector('.results'); await p.getByText('Two problems affect').waitFor(); assert.equal(await p.locator('.results li button').count() >= 4, true)
  await p.keyboard.press('j'); await p.getByText('Its own test gives .075').first().waitFor(); await p.keyboard.press('k'); await p.getByText('Its own table says 50%').first().waitFor()
  await button(p, 'Mark as fixed').click(); await button(p, 'Undo').waitFor(); await button(p, 'Undo').click(); await button(p, 'Mark as fixed').waitFor(); assert.deepEqual(p.sent, []); assert.deepEqual(p.bad, [])
})
await test('a real file with the daily checks used up', async () => {
  const p = await open(); await p.setInputFiles('#file', 'tests/fixtures/hostile.pdf'); await p.waitForSelector('.results'); await p.getByText('used up').first().waitFor(); assert.equal(await p.locator('.textLayer script, .textLayer img').count(), 0)
  await p.reload(); await p.goto(U); await button(p, 'Settings').click(); await button(p, 'Delete them all').click(); assert.deepEqual(p.bad, [])
})
await test('nothing is sent when both switches are off', async () => {
  const p = await open(); await p.evaluate(() => localStorage.setItem('errata.v2', JSON.stringify({ reader: 'skip', settings: { ai: false, lookups: false, motion: 'on' }, progress: {} }))); await p.reload(); await p.setInputFiles('#file', 'tests/fixtures/hostile.pdf'); await p.waitForSelector('.results'); await p.waitForTimeout(800); assert.deepEqual(p.sent, [])
})
await test('a file that is not a PDF, and a page that is not there', async () => {
  const p = await open(); await p.setInputFiles('#file', 'tests/fixtures/not-a-pdf.pdf'); await p.getByRole('alert').waitFor(); await p.goto(U + 'nowhere'); await p.getByText('This page doesn').first().waitFor()
})
await test('a phone, with nothing scrolling sideways', async () => {
  const p = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390); await button(p, 'Try it on a sample paper').tap(); await p.waitForSelector('.results'); await p.waitForTimeout(900); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390); assert.deepEqual(p.bad, [])
})
await b.close(); await s.close(); process.exit()
