/* Prints how the references of one paper were read. */
import { readFileSync } from 'node:fs'
import { load } from './load'
import { readRefs } from '../../src/lookups/lookups'
import { listed } from '../../src/lookups/list'
const P = await load(process.argv[2]!), R = readRefs(P), d = new Uint8Array(readFileSync('public/retracted.bin')); console.log(P.refs.map(([a, b]) => b - a).slice(0, 12), R.length, 'references', R.filter(r => r.doi).length, 'with an identifier')
for (const r of R) if (listed(d, r.text)) console.log('LISTED', r); for (const r of R.slice(0, 3)) console.log(r.text.slice(0, 200))
