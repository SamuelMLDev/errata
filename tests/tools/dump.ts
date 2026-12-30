import { load } from './load'
const f = process.argv[2]!, t0 = Date.now(), P = await load(f)
console.log('TITLE:', P.text.slice(...P.title)); console.log('ms', Date.now() - t0, 'pages', P.pages.length, 'english', P.english, 'paper', P.looksLikePaper)
console.log('SECTIONS', P.sections.map(s => `${s.name}:${s.b - s.a}`).join(' ')); console.log('refs', P.refs.length, 'sentences', P.sentences.length)
if (process.argv[3] === 't') for (const t of P.tables) { console.log(`\n${t.id} p${t.page} cols ${t.cols} sure ${t.sure} :: ${P.text.slice(...t.caption).slice(0, 120)}`); console.log(' heads', t.heads); for (const r of t.rows.slice(0, 14)) console.log(r.head ? ' H' : r.sure ? '  ' : ' ?', r.cells.map(c => `[${c.c}]${c.text}`).join(' | ')) }
else console.log(P.text.slice(0, Number(process.argv[3] ?? 3000)))
