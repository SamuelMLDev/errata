/* Runs the code checks over every PDF in a folder and prints what they raise, with the quotes, to be read by hand. Public papers only. */
import { readdirSync } from 'node:fs'
import { pagesOf } from './load'
import { check } from '../../src/checks/run'
const dir = process.argv[2]!; let n = 0, looked = 0
for (const name of readdirSync(dir).filter(f => f.endsWith('.pdf'))) try {
  const { report } = await check(await pagesOf(`${dir}/${name}`), { id: name, name, date: 0 }, {}); n++; looked += report.calculations
  for (const f of report.findings) if (!f.rule?.startsWith('m-')) console.log([name, f.label, f.serious ? 'serious' : 'minor', f.rule, typeof f.headline === 'string' ? f.headline : f.headline.they, f.quotes.map(q => `p${q.page} "${q.text.slice(0, 220)}"`).join(' // ')].join(' | '))
} catch { console.log('failed', name) }
console.log(n, 'papers', looked, 'calculations')
