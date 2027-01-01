/* Checks every PDF in a folder and writes one ranked list. Run: npx tsx tests/tools/bulk.ts <folder> <out folder> [papers.csv] [hand-check notes.json]
   Each paper is read in a separate process with a time limit, so one bad file can't stop the run. It carries on where it stopped.
   Number checks only: nothing is sent anywhere. */
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { fork } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { pagesOf } from './load'
import { check } from '../../src/checks/run'
import { doubtful, pair } from '../../src/checks/doubt'
import type { Finding } from '../../src/findings/types'

interface Found { rule: string; label: string; affects: string; verdict: string; what: string; why: string; working: string; correction: string | null; quotes: { page: number; where: string; text: string }[] }
interface Row { file: string; title: string; ok: boolean; note?: string; pages: number; calculations: number; found: Found[]; gaps: number; ms: number }
const LIMIT = Number(process.env.BULK_SECONDS ?? 90) * 1000
const they = (s: Finding['headline']) => typeof s === 'string' ? s : s.they
async function one(dir: string, file: string): Promise<Row> {
  const t = Date.now(), pages = await pagesOf(`${dir}/${file}`), { report: r } = await check(pages, { id: file, name: file, date: 0 }, {})
  const real = r.findings.filter(f => !f.rule?.startsWith('m-'))
  return { file, title: r.title, ok: true, pages: pages.length, calculations: r.calculations, gaps: r.findings.length - real.length, ms: Date.now() - t,
    found: real.map(f => ({ rule: f.rule ?? '', label: f.label, affects: f.affects, verdict: f.verdict.value, what: they(f.headline), why: they(f.verdict.why), working: (f.working ?? []).map(x => x.t).join(' '), correction: f.correction, quotes: f.quotes.map(q => ({ page: q.page, where: q.where, text: q.text.slice(0, 400) })) })) }
}

/* Groups, most serious first. The first needs a p-value, recalculated with certainty, that crosses the paper's own cut-off in a main claim or the result behind it. */
export const GROUPS = ['Main claim loses its support', 'A number in the summary or a main claim is wrong', 'Main claim may be affected', 'A result in the paper may not hold', 'Mistakes, but the main claim survives', 'Nothing found', 'Couldn’t be checked'] as const
/** Called significant in print, but not when recalculated from the paper's own test. */
const lost = (f: Found) => { const p = f.rule === 'p' ? pair(f.what) : null; return !!p && !p.below && /[=<≤]/.test(p.sign) && p.was <= .05 && p.now > .05 }
export function group(r: Row): number {
  if (!r.ok || !r.calculations && !r.found.length) return 6
  const hit = r.found.filter(f => f.affects === 'claim' || f.affects === 'result')
  const sure = hit.filter(f => f.label === 'proven' && f.verdict === 'no')
  if (sure.some(f => f.rule === 'p')) return 0
  return sure.length ? 1 : hit.some(f => f.verdict !== 'stands') ? 2 : r.found.some(lost) ? 3 : r.found.length ? 4 : 5
}
const weigh = (r: Row) => r.found.reduce((n, f) => n + (f.affects === 'claim' ? 30 : f.affects === 'result' ? 20 : f.affects === 'trust' ? 3 : 1) * (f.label === 'proven' ? 2 : 1), 0)

function csvRows(t: string): Record<string, string>[] {
  const rows: string[][] = [[]]; let cell = '', q = false; t = t.replace(/^\ufeff/, '')
  for (let i = 0; i < t.length; i++) { const ch = t[i]!; if (q) { if (ch === '"') { if (t[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += ch } else if (ch === '"') q = true; else if (ch === ',') { rows.at(-1)!.push(cell); cell = '' } else if (ch === '\n') { rows.at(-1)!.push(cell); cell = ''; rows.push([]) } else if (ch !== '\r') cell += ch }
  if (cell || rows.at(-1)!.length) rows.at(-1)!.push(cell)
  const [head, ...rest] = rows; return rest.filter(r => r.length === head!.length).map(r => Object.fromEntries(head!.map((h, i) => [h, r[i]!])))
}
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
// A cell that starts like a formula would run when opened in a spreadsheet.
const cell = (s: unknown) => { let t = String(s ?? '').replace(/\s+/g, ' '); if (/^[=+\-@\t]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"` }

function write(out: string, rows: Row[], about: Record<string, Record<string, string>>, notes: Record<string, { order: number; note: string }>) {
  rows = rows.map(r => ({ ...r, found: r.found.filter(f => !doubtful(f.rule, f.what, f.working, f.quotes.map(q => q.text))) }))
  const list = rows.map(r => ({ r, g: group(r), a: about[r.file.replace(/\.pdf$/i, '')] ?? {}, n: notes[r.file.replace(/\.pdf$/i, '')] })).sort((x, y) => x.g - y.g || (x.n?.order ?? 999) - (y.n?.order ?? 999) || weigh(y.r) - weigh(x.r) || x.r.file.localeCompare(y.r.file))
  const name = (x: typeof list[0]) => x.a.title || x.r.title || x.r.file, link = (x: typeof list[0]) => /^https:\/\//.test(x.a.link ?? '') ? x.a.link! : ''
  writeFileSync(`${out}/ranked-list.csv`, '\ufeff' + ['Rank,Group,Paper,File,Journal,Date,Link,Hand check,Problems,Calculations checked,What we found,Working,Quotes', ...list.map((x, i) => [i + 1, GROUPS[x.g], name(x), x.r.file, x.a.journal, x.a.date, link(x), x.n?.note, x.r.found.length, x.r.calculations, x.r.note ?? x.r.found.map(f => `[${f.rule}, ${f.label}, ${f.affects}] ${f.what}`).join(' || '), x.r.found.map(f => f.working).join(' || '), x.r.found.map(f => f.quotes.map(q => `p${q.page} (${q.where}): ${q.text}`).join(' / ')).join(' || ')].map(cell).join(','))].join('\n'))
  const count = GROUPS.map((_, g) => list.filter(x => x.g === g).length), sum = rows.reduce((n, r) => n + r.calculations, 0)
  const item = (x: typeof list[0]) => `<li><h3>${link(x) ? `<a href="${esc(link(x))}" rel="noreferrer">${esc(name(x))}</a>` : esc(name(x))}</h3><p class="m">${esc([x.a.journal, x.a.date, x.r.file].filter(Boolean).join(', '))}</p>${x.n ? `<p class="n"><b>Hand check:</b> ${esc(x.n.note)}</p>` : ''}${x.r.found.map(f => `<div class="f"><p><b>${esc(f.what)}</b> ${f.label === 'proven' ? '' : '<i>Likely, not certain.</i>'}</p>${f.working ? `<p class="w">${esc(f.working)}</p>` : ''}${x.g < 4 ? `<p>${esc(f.why)}</p>` : ''}${f.quotes.map(q => `<blockquote>${esc(q.text)} <span>Page ${q.page}, ${esc(q.where)}</span></blockquote>`).join('')}</div>`).join('')}</li>`
  writeFileSync(`${out}/ranked-list.html`, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Ranked list of papers</title><style>body{font:16px/1.55 Georgia,serif;max-width:46rem;margin:2.5rem auto;padding:0 1.2rem;color:#1c2430;background:#fff}h1{font-size:1.9rem;line-height:1.2}h2{margin-top:3rem;font-size:1.35rem}h3{font-size:1.05rem;margin:0}.m{color:#5b6675;margin:.1rem 0 .6rem;font-size:.9rem}li{margin:0 0 2rem}.f{border-left:3px solid #b3402e;padding-left:.9rem;margin:.7rem 0}.f p{margin:.2rem 0}.n{background:#eef3f8;padding:.5rem .8rem;margin:.5rem 0}.w{font-family:ui-monospace,monospace;font-size:.88rem}blockquote{margin:.4rem 0;color:#37414f}blockquote span{color:#5b6675;font-size:.88rem}table{border-collapse:collapse}td{padding:.3rem 1.2rem .3rem 0;border-bottom:1px solid #dde2e8}td:last-child{text-align:right}a{color:#174ea6}</style><h1>Ranked list of ${list.length.toLocaleString('en')} papers</h1><p>${sum.toLocaleString('en')} calculations checked. This list is private. A mark here is a question, not proof that a paper is wrong: read the quotes and check by hand before telling anyone. Only the numbers were checked, not the writing.</p><table>${GROUPS.map((g, i) => `<tr><td>${g}</td><td>${count[i]}</td></tr>`).join('')}</table>${[0, 1, 2, 3, 4].map(g => `<h2>${GROUPS[g]} (${count[g]})</h2><ol>${list.filter(x => x.g === g).map(item).join('')}</ol>`).join('')}<h2>${GROUPS[5]} (${count[5]})</h2><p>Listed in ranked-list.csv. “Nothing found” doesn’t mean a paper has no mistakes.</p><h2>${GROUPS[6]} (${count[6]})</h2><p>No calculation in them could be checked, or the file couldn’t be read. They’re in ranked-list.csv too.</p></html>`)
  console.log(GROUPS.map((g, i) => `${count[i]} ${g}`).join('\n')); console.log('DONE:', list.length, 'papers,', sum, 'calculations')
}

if (process.send) process.on('message', (m: { dir: string; file: string }) => { one(m.dir, m.file).catch((e): Row => ({ file: m.file, title: '', ok: false, note: 'The file could not be read: ' + String(e?.message ?? e).slice(0, 120), pages: 0, calculations: 0, found: [], gaps: 0, ms: 0 })).then(r => process.send!(r)) })
else {
  const [dir, out, list, notes] = process.argv.slice(2) as [string, string, string?, string?]; mkdirSync(out, { recursive: true })
  const saved = `${out}/results.jsonl`, rows: Row[] = existsSync(saved) ? readFileSync(saved, 'utf8').split('\n').flatMap(l => { try { return l ? [JSON.parse(l) as Row] : [] } catch { return [] } }) : []
  const done = new Set(rows.map(r => r.file)), todo = readdirSync(dir).filter(f => /\.pdf$/i.test(f) && !done.has(f)).sort(), total = todo.length, t0 = Date.now(); let n = 0
  console.log(done.size ? `${done.size} already done.` : '', total, 'to check')
  await Promise.all(Array.from({ length: Math.min(total, Number(process.env.BULK_WORKERS ?? cpus().length)) }, async () => {
    let kid: ReturnType<typeof fork> | null = null, used = 0
    for (let file; (file = todo.shift());) {
      if (used++ > 60) { kid?.kill('SIGKILL'); kid = null; used = 0 }
      kid ??= fork(fileURLToPath(import.meta.url), [], { execArgv: ['--max-old-space-size=3000', ...process.execArgv], stdio: ['ignore', 'ignore', 'ignore', 'ipc'] })
      const k = kid, name = file
      const r = await new Promise<Row>(ok => { const fail = (note: string) => { clearTimeout(t); k.removeAllListeners(); k.kill('SIGKILL'); kid = null; ok({ file: name, title: '', ok: false, note, pages: 0, calculations: 0, found: [], gaps: 0, ms: 0 }) }, t = setTimeout(() => fail('It took too long to read.'), LIMIT); k.once('exit', () => fail('Reading it failed.')); k.once('error', () => fail('Reading it failed.')); k.once('message', m => { clearTimeout(t); k.removeAllListeners(); ok(m as Row) }); k.send({ dir, file: name }, e => { if (e) fail('Reading it failed.') }) })
      rows.push(r); appendFileSync(saved, JSON.stringify(r) + '\n'); if (++n % 50 === 0) console.log(n, 'of', total, 'checked,', ((Date.now() - t0) / 60000).toFixed(1), 'minutes')
    }
    kid?.removeAllListeners(); kid?.kill()
  }))
  write(out, rows, list ? Object.fromEntries(csvRows(readFileSync(list, 'utf8')).map(r => [r.pmcid, r])) : {}, notes ? JSON.parse(readFileSync(notes, 'utf8')) : {})
  process.exit(0)
}
