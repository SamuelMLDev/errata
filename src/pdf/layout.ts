/* Turns positioned pieces of text into a readable paper: lines in order, sections, sentences and tables.
   Every character keeps its place on the page, so any quote can be marked exactly. */
import type { Cell, Item, PageIn, Paper, Rect, Row, Section, Seg, Sentence, Table } from './types'

import { verifyTables } from './verify'
const LIG: Record<string, string> = { ﬀ: 'ff', ﬁ: 'fi', ﬂ: 'fl', ﬃ: 'ffi', ﬄ: 'ffl', ﬅ: 'st', ﬆ: 'st', '\u00ad': '', '¼': '=', '≤': '≤', '\u2010': '-', '\u2011': '-', '\u2212': '−', '\u00a0': ' ', '\u2009': ' ', '\u200a': ' ', '\u202f': ' ', '\u2002': ' ', '\u2003': ' ', '\u200b': '', '\ufeff': '' }
// Standard letter widths, so a word in the middle of a line can be marked in the right place.
const T = [250,333,408,500,500,833,778,180,333,333,500,564,250,333,250,278,500,500,500,500,500,500,500,500,500,500,278,278,564,564,564,444,921,722,667,667,722,611,556,722,722,333,389,722,611,889,722,722,556,722,667,556,611,722,722,944,722,722,611,333,278,333,469,500,333,444,500,444,500,444,333,500,500,278,278,500,278,778,500,500,500,500,333,389,278,500,500,722,500,500,444,480,200,480,541]
const S = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584]
const weight = (c: string, sans: boolean) => { const k = c.charCodeAt(0); return k >= 32 && k < 127 ? (sans ? S : T)[k - 32]! / 1000 : c === '−' ? .56 : c === '–' ? .5 : c === '’' || c === '‘' ? .3 : .5 }
interface Ch { c: string; x0: number; x1: number; y: number; fs: number; font: string }
interface Piece extends Seg { chars: Ch[]; text: string }
interface Line { segs: Piece[]; y: number; x0: number; x1: number; fs: number; text: string; bold: boolean }

const toChars = (it: Item): Ch[] => {
  const src = [...it.s.normalize('NFC').replace(/(\d)[·¢∙⋅•](?=\d)/g, '$1.')].flatMap(c => [...(LIG[c] ?? c)].map(d => d)), ws = src.map(c => weight(c, !!it.sans)), tot = ws.reduce((n, c) => n + c, 0) || 1, gaps = src.filter(c => c === ' ').length, extra = gaps ? Math.max(0, it.w - tot * it.fs) : 0, k = (it.w - extra) / tot; let x = it.x
  return src.map((c, i) => { const w = ws[i]! * k + (c === ' ' ? extra / gaps : 0), r = { c, x0: x, x1: x + w, y: it.y, fs: it.fs, font: it.font }; x += w; return r })
}
const median = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1] ?? 0 }
const isNum = (s: string) => /^[<>=≤≥~]?\s*[-−–+]?[\d.,]*\d/.test(s.replace(/^[($£€]/, '')) || /^(–|—|-|−|na|n\/a|ns|\.\.\.)$/i.test(s)

/** Groups items that share a baseline, tucks superscripts in, and splits where the gap is wide. */
function rowsOf(items: Item[], body: number, split: number, g: number | null = null): Line[] {
  const main = items.filter(i => i.s.trim() && i.fs > 0 && !/^a1{6,}/.test(i.s.trim())).sort((a, b) => a.y - b.y || a.x - b.x), bands: { y: number; fs: number; items: { it: Item; sup: boolean }[] }[] = []
  for (const it of main) {
    if (it.fs < body * .86 && it.s.trim().length < 9) continue
    const b = bands.findLast(k => Math.abs(k.y - it.y) < Math.min(k.fs, it.fs) * .3); if (b) b.items.push({ it, sup: false }); else bands.push({ y: it.y, fs: it.fs, items: [{ it, sup: false }] })
  }
  for (const it of main) {
    if (!(it.fs < body * .86 && it.s.trim().length < 9)) continue
    let best = null as (typeof bands)[0] | null, d = 1e9
    for (const b of bands) { const dy = b.y - it.y; if (dy > -b.fs * .45 && dy < b.fs * .75 && it.fs < b.fs * .86 && b.items.some(k => Math.abs(k.it.x + k.it.w - it.x) < b.fs * .6 || Math.abs(it.x + it.w - k.it.x) < b.fs * .6)) { if (Math.abs(dy) < d) { d = Math.abs(dy); best = b } } }
    if (best) best.items.push({ it, sup: best.y - it.y > best.fs * .17 })
    else { const b = bands.find(k => Math.abs(k.y - it.y) < it.fs * .3 && k.fs < body * .86); if (b) b.items.push({ it, sup: false }); else bands.push({ y: it.y, fs: it.fs, items: [{ it, sup: false }] }) }
  }
  return bands.sort((a, b) => a.y - b.y).map(b => {
    b.items.sort((p, q) => p.it.x - q.it.x); const segs: Piece[] = []; let cur: Ch[] = [], end = -1e9, was = false
    const close = () => { while (cur.length && cur[cur.length - 1]!.c === ' ') cur.pop(); while (cur.length && cur[0]!.c === ' ') cur.shift(); cur.forEach((c, i) => { if ('·¢∙⋅•'.includes(c.c) && /\d/.test(cur[i - 1]?.c ?? '') && /\d/.test(cur[i + 1]?.c ?? '')) c.c = '.' }); if (cur.length) segs.push({ a: 0, b: 0, x0: cur[0]!.x0, x1: cur[cur.length - 1]!.x1, y: b.y, fs: median(cur.map(c => c.fs)), chars: cur, text: cur.map(c => c.c).join('') }); cur = [] }
    for (const { it, sup } of b.items) {
      const cs = toChars({ ...it, y: b.y, fs: sup ? b.fs : it.fs }); if (!cs.length) continue
      const lead = cs.findIndex(c => c.c !== ' '), x = cs[Math.max(0, lead)]!.x0, gap = x - end
      if (cur.length && (gap > split * b.fs || (g !== null && gap > .45 * b.fs && end < g + 3 && x > g - 3))) close(); else if (cur.length && gap > .14 * b.fs && cur[cur.length - 1]!.c !== ' ' && cs[0]!.c !== ' ') cur.push({ ...cs[0]!, c: ' ', x0: end, x1: x })
      if (sup && !was && cur.length) cur.push({ ...cs[0]!, c: '^', x1: cs[0]!.x0 }); if (was && !sup && cur.length && cur[cur.length - 1]!.c !== ' ' && /[\w]/.test(cs[0]!.c)) cur.push({ ...cs[0]!, c: ' ', x1: cs[0]!.x0 })
      for (const c of cs) { if (c.c === ' ' && (!cur.length || cur[cur.length - 1]!.c === ' ')) continue; cur.push(c) }
      const last = cs.findLast(c => c.c !== ' '); end = Math.max(end, last ? last.x1 : end); was = sup
    }
    close(); const text = segs.map(s => s.text).join('  ')
    return { segs, y: b.y, x0: segs[0]?.x0 ?? 0, x1: segs[segs.length - 1]?.x1 ?? 0, fs: median(segs.map(s => s.fs)), text, bold: /bold|black|heavy|semi|\.b\b|-b$/i.test(segs[0]?.chars[0]?.font ?? '') }
  }).filter(l => l.segs.length)
}
/** Finds the white gutter of a two-column page. */
function gutter(lines: Line[], w: number): number | null {
  const segs = lines.flatMap(l => l.segs), total = segs.reduce((n, s) => n + s.chars.length, 0); if (total < 400) return null
  let best = 1e9, from = 0, to = 0, open = false
  for (let x = w * .32; x <= w * .68; x += 1.5) {
    const cross = segs.reduce((n, s) => n + (s.x0 < x - 1 && s.x1 > x + 1 ? s.chars.length : 0), 0) / total
    if (cross < best - .004) { best = cross; from = to = x; open = true } else if (open && Math.abs(cross - best) <= .004) to = x; else open = false
  }
  if (best > .42) return null
  const g = (from + to) / 2, L = segs.filter(s => s.x1 < g + 1), R = segs.filter(s => s.x0 > g - 1), n = (a: Piece[]) => a.reduce((k, s) => k + s.chars.length, 0), words = (a: Piece[]) => median(a.map(s => s.text.split(' ').length))
  return n(L) > total * .12 && n(R) > total * .12 && words(L) >= 4 && words(R) >= 4 && L.length > 7 && R.length > 7 ? g : null
}
const CAPTION = /^(Supplementary\s+)?(table|tab\.)\s+([A-Z]?\d+|[IVX]+)\b(?!\s*(\)|,|;|and\b|shows?\b|presents?\b|summari|lists?\b|provides?\b|displays?\b|gives?\b|reports?\b|describes?\b|contains?\b|below|above|for the|in the))/i
const FIGURE = /^(FIGURE|Figure|Fig\.?)\s+\d+/
const HEADS: [string, RegExp][] = [
  ['abstract', /^(abstract|summary|synopsis)\b/i], ['introduction', /^(introduction|background|general introduction)$/i], ['methods', /^(methods?|materials? and methods?|patients and methods|methods and materials|experimental (procedures?|methods?)|participants and methods?|study design and methods|methodology)$/i],
  ['results', /^(results?|results? and discussion|findings)$/i], ['discussion', /^(discussion|general discussion|discussion and conclusions?|comment)$/i], ['conclusion', /^(conclusions?|concluding remarks|conclusions? and .{3,30})$/i],
  ['references', /^(references?|bibliography|literature cited|works cited|reference list)$/i], ['funding', /^(funding( (statement|information|sources?))?|financial (support|disclosure)|role of the funding source|grant support)\b.{0,3}$/i],
  ['conflicts', /^((declaration of )?(conflicts?|competing|declaration of|disclosure).{0,35}(interests?|disclosures?)( statement)?|conflict of interest statement)$/i], ['data', /^(data( and .{3,20})? (availability|sharing|accessibility)( statement)?|availability of data.{0,20})$/i], ['end', /^(acknowledge?ments?|author contributions?|contributors|supporting information|supplementa(ry|l) .{3,20}|abbreviations|appendix.{0,12}|ethic.{3,40}|open access|orcid.{0,8}|open practices.{0,12})$/i],
]
const headOf = (raw: string) => { const t = raw.replace(/^[\dIVX]{1,4}(\.\d+)*[.)]?\s+/, '').replace(/^[■●▪|]\s*/, '').replace(/[:.]\s*$/, '').replace(/\b(\w) (?=\w\b)/g, '$1').trim(); if (t.length > 60) return null; if (/^r\s?e\s?f\s?e\s?r\s?e\s?n\s?c\s?e\s?s?(\s(cited|and notes))?$|^(literature|works) cited$/i.test(t)) return 'references'; for (const [n, r] of HEADS) if (r.test(t) && (n !== 'abstract' || t.length < 16)) return n; return null }

function tableAt(lines: Line[], i: number, body: number): { rows: Line[]; cap: Line[]; end: number } | null {
  const cap = [lines[i]!], rows: Line[] = []; let k = i + 1; const left = lines[i]!.x0 - 40
  while (k < lines.length && cap.length < 7) { const l = lines[k]!; if (l.segs.length >= 2 || CAPTION.test(l.text) || l.y - lines[k - 1]!.y > body * 3.4) break; const next = lines[k + 1]; if (l.x1 - l.x0 < 160 && next && next.segs.length >= 2 && !/[a-z]$/.test(lines[k - 1]!.text)) break; cap.push(l); k++ }
  let prose = 0
  for (; k < lines.length; k++) {
    const l = lines[k]!, p = rows[rows.length - 1] ?? cap[cap.length - 1]!; if (CAPTION.test(l.text) || FIGURE.test(l.text) || headOf(l.text) === 'references' || l.y - p.y > body * 4.2 || l.y < p.y - 2) break
    if (l.segs.length === 1 && l.text.split(' ').length >= 9) { if (/^(note|notes|abbreviations?|data are|values are|\*|\^|[a-z]\s)/i.test(l.text) && rows.length) break; if (++prose >= 2) { rows.pop(); k--; break } } else prose = 0
    if (l.x0 < left - 60 && l.segs.length < 2) break
    rows.push(l); if (rows.length > 90) break
  }
  while (rows.length && rows[rows.length - 1]!.segs.length < 2) { rows.pop(); k-- }
  return rows.filter(r => r.segs.length >= 2).length >= 2 ? { rows, cap, end: k } : null
}
/** Some journals print the caption under the table. */
function tableAbove(done: Line[], cap: Line, body: number): Line[] | null {
  const rows: Line[] = []; let last = cap, n = 0
  for (let k = done.length - 1; k >= 0 && n < 90; k--, n++) { const l = done[k]!; if (last.y - l.y > body * 4 || l.y > last.y || CAPTION.test(l.text) || FIGURE.test(l.text) || (l.segs.length === 1 && l.text.split(' ').length > 8)) break; rows.unshift(l); last = l }
  while (rows.length && rows[0]!.segs.length < 2) rows.shift()
  return rows.filter(r => r.segs.length > 1 && r.segs.slice(1).some(s => isNum(s.text))).length >= 2 ? rows : null
}

export function readPaper(input: PageIn[]): Paper {
  const sizes = new Map<number, number>(); for (const p of input) for (const i of p.items) { const k = Math.round(i.fs * 2) / 2; sizes.set(k, (sizes.get(k) ?? 0) + i.s.length) }
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10
  const text: string[] = [], pg: number[] = [], X0: number[] = [], X1: number[] = [], Y: number[] = [], F: number[] = []
  const put = (c: string, page: number, ch?: Ch) => { text.push(c); pg.push(page); X0.push(ch?.x0 ?? 0); X1.push(ch?.x1 ?? 0); Y.push(ch?.y ?? 0); F.push(ch?.fs ?? 0) }
  // Repeated headers, footers and page numbers.
  const key = (s: string) => s.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().toLowerCase(), seen = new Map<string, Set<number>>()
  const first = input.map(p => gutter(rowsOf(p.items, body, 1), p.w)), found = first.filter((g): g is number => g !== null)
  const crossings = (ls: Line[], g: number) => ({ cross: ls.reduce((n, l) => n + l.segs.filter(s => s.x0 < g - 4 && s.x1 > g + 4).length, 0), both: ls.filter(l => { const a = l.segs.filter(s => s.x1 < g + 3), b = l.segs.filter(s => s.x0 > g - 3); return a.length === 1 && b.length === 1 && a[0]!.text.split(' ').length > 3 && b[0]!.text.split(' ').length > 3 }).length })
  const gut = input.map((p, n) => { if (first[n] != null) return first[n]!; if (!found.length || found.length < input.length * .2) return null
    const tries = [...new Set(found.map(g => Math.round(g)))].map(g => ({ g, ...crossings(rowsOf(p.items, body, 1, g), g) })).sort((a, b) => b.both - b.cross * .2 - (a.both - a.cross * .2))[0]; return tries && tries.both >= 4 ? tries.g : null })
  const raw = input.map((p, n) => { const all = rowsOf(p.items, body, 1, gut[n]!); for (const l of all) if (l.y < p.h * .1 || l.y > p.h * .9) for (const s of l.segs) { const k = key(s.text); if (!seen.has(k)) seen.set(k, new Set()); seen.get(k)!.add(n) } return all })
  const many = Math.max(2, Math.min(4, Math.ceil(input.length * .3)))
  const junk = (l: Line, h: number) => ((l.y < h * .13 || l.y > h * .88) && /(^|\s)\d+ of \d+$/.test(l.text) && l.text.length < 90) || (l.y < h * .1 || l.y > h * .9) && l.segs.every(s => { const k = key(s.text); return (seen.get(k)?.size ?? 0) >= many || /^(page )?#( of #)?$/.test(k) || /^(downloaded from|https?:\/\/|doi:|©|copyright)/.test(k) })
  // Many journals print the article's history in a narrow strip beside the abstract. The two are read one after the other.
  const cutAt = (l: Line, segs: Piece[]): Line => ({ ...l, segs, x0: segs[0]!.x0, x1: segs[segs.length - 1]!.x1, text: segs.map(s => s.text).join('  '), fs: median(segs.map(s => s.fs)) })
  const beside = (lines: Line[], first: boolean, w: number): Line[] => {
    if (!first) return lines
    let X = 0, i = -1; for (let k = 0; k < lines.length && i < 0; k++) for (const s of lines[k]!.segs) if (/^(a\s?b\s?s\s?t\s?r\s?a\s?c\s?t|s\s?u\s?m\s?m\s?a\s?r\s?y)$/i.test(s.text.trim()) && s.x0 > w * .22 && s.x0 < w * .6) { X = s.x0; i = k; break }
    if (i < 0 || !lines.slice(Math.max(0, i - 3), i + 5).some(l => l.segs.some(s => s.x1 < X && /article\s?info|a\s?r\s?t\s?i\s?c\s?l\s?e|key\s?words|history|received/i.test(s.text)))) return lines
    const abs: Line[] = [], info: Line[] = []; let e = i, far = 0
    for (; e < lines.length; e++) { const l = lines[e]!, L = l.segs.filter(s => s.x0 < X - 6), R = l.segs.filter(s => s.x0 >= X - 6); if (L.some(s => s.x1 > X + 8)) break; if (R.length && Math.abs(R[0]!.x0 - X) > 14 && !L.length) break; if (!R.length) { if (++far > 14) break } else far = 0; if (R.length) abs.push(cutAt(l, R)); if (L.length) info.push(cutAt(l, L)) }
    return abs.length > 3 ? [...lines.slice(0, i), ...abs, ...info, ...lines.slice(e)] : lines
  }
  const streams: { line: Line; page: number }[] = [], tabs: { page: number; cap: Line[]; rows: Line[] }[] = [], pages: Paper['pages'] = [], imagePages: number[] = []; let firstLines: Line[] = []
  // Some copies have a cover sheet added in front. The paper starts on the next page.
  const cover = input.length > 2 && /Elsevier has created a COVID-19 resource|see discussions, stats, and author profiles|this version is available (at|from)|deposited in .{0,60}repository/i.test(raw[0]!.map(l => l.text).join(' ')) && raw[0]!.map(l => l.text).join(' ').length < 2600 ? 1 : 0

  input.forEach((p, n) => {
    const lines = n < cover ? [] : beside(raw[n]!.filter(l => !junk(l, p.h)), n === cover, p.w); if (p.items.reduce((k, i) => k + i.s.trim().length, 0) < 40) imagePages.push(n + 1)
    const g = gut[n]!; if (n === cover) firstLines = lines
    const L: Line[] = [], ordered: Line[] = [], cut = (l: Line, segs: Piece[]): Line => ({ ...l, segs, x0: segs[0]!.x0, x1: segs[segs.length - 1]!.x1, text: segs.map(s => s.text).join('  '), fs: median(segs.map(s => s.fs)) })
    const table = (list: Line[], i: number) => {
      let t = tableAt(list, i, body); if (!t) { const up = tableAbove(ordered, list[i]!, body); if (!up) return null; ordered.length -= ordered.length - ordered.indexOf(up[0]!); t = { rows: up, cap: [list[i]!], end: i + 1 } }
      const lo = t.rows[0]!.y - 1, hi = t.rows[t.rows.length - 1]!.y + 1, x0 = Math.min(...t.rows.map(r => r.x0)) - 3, x1 = Math.max(...t.rows.map(r => r.x1)) + 3
      const fine = rowsOf(p.items.filter(k => k.y >= lo && k.y <= hi && k.x >= x0 && k.x + k.w <= x1 + 4), Math.min(body, median(t.rows.map(r => r.fs))), .62)
      tabs.push({ page: n + 1, cap: t.cap, rows: fine }); return t
    }
    if (g === null) { for (let i = 0; i < lines.length; i++) { const l = lines[i]!; if (CAPTION.test(l.text)) { const t = table(lines, i); if (t) { i = t.end - 1; continue } } ordered.push(l) } }
    else {
      let left: Line[] = [], right: Line[] = []
      const mid = (a: Line[]) => median(a.filter(k => k.text.length > 15).map(k => k.fs))
      const flush = () => { let cols = [left, right]
        // Some journals finish the text across both columns, then start the references below it, again in both columns.
        const r = left.findIndex(k => headOf(k.text) === 'references'), y0 = left[r]?.y ?? 0, up = right.filter(k => k.y < y0 - 4), low = right.filter(k => k.y >= y0 - 4), list = left.slice(r + 1)
        if (r > 0 && up.length > 2 && low.length > 2 && list.length > 2 && Math.abs(mid(low) - mid(list)) < .35 && Math.abs(mid(up) - mid(list)) > .4) cols = [left.slice(0, r), up, left.slice(r), low]
        for (const col of cols) for (let i = 0; i < col.length; i++) { const l = col[i]!; if (CAPTION.test(l.text)) { const t = table(col, i); if (t) { i = t.end - 1; continue } } ordered.push(l) } left = []; right = [] }
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i]!, spans = l.segs.some(s => s.x0 < g - 4 && s.x1 > g + 4)
        if (CAPTION.test(l.text) && l.x0 < g) { // a table across both columns
          const next = lines.slice(i + 1, i + 14).filter(k => k.segs.length > 2), wide = next.filter(k => k.x1 > g + 30 && k.segs.filter(s => s.text.split(' ').length > 5).length < 1)
          if ((spans || l.segs.length === 1) && wide.length >= 4 && wide.length >= next.length * .7) { const t = table(lines, i); if (t) { flush(); i = t.end - 1; continue } }
        }
        if (spans) { flush(); ordered.push(l) } else { const a = l.segs.filter(s => (s.x0 + s.x1) / 2 < g), b = l.segs.filter(s => (s.x0 + s.x1) / 2 >= g); if (a.length) left.push(cut(l, a)); if (b.length) right.push(cut(l, b)) }
      }
      flush()
    }
    // A continuation can start with the repeated headings or no caption at all.
    const last = tabs.at(-1)
    if (last && last.page===n && last.rows.at(-1)!.y > input[n-1]!.h*.75) {
      const block = ordered.slice(0,90), start = block.findIndex(l => l.segs.length>=3)
      if (start>=0 && start<3) {
        const end = block.findIndex((l,i) => i>start && l.segs.length<2)
        const rows = block.slice(start,end<0 ? block.length : end)
        const before = last.rows.at(-1)!
        if (rows.filter(l => l.segs.length===before.segs.length && l.segs.slice(1).every((s,j) => isNum(s.text) && Math.abs(s.x0-before.segs[j+1]!.x0)<9)).length>=3) {
          tabs.push({ page:n+1, cap:[], rows }); ordered.splice(start,rows.length)
        }
      }
    }
    // Footnotes go after the page's main text.
    const foot = ordered.filter(l => l.fs < body * .88 && l.y > p.h * .72 && l.text.length > 25), rest = ordered.filter(l => !foot.includes(l))
    for (const l of [...rest, ...foot]) { streams.push({ line: l, page: n + 1 }); L.push(l) }
    const wide = L.filter(l => l.text.length > 30); pages.push({ w: p.w, h: p.h, left: wide.length ? Math.min(...wide.map(l => l.x0)) : p.w * .1, right: wide.length ? Math.max(...wide.map(l => l.x1)) : p.w * .9, mid: g, lead: median(wide.slice(1).map((l, i) => l.y - wide[i]!.y).filter(d => d > body * .9 && d < body * 2.2)) || body * 1.25 })
  })

  // Title: the largest type near the top of page 1 that reads like a title.
  const above = Math.max(0, ...firstLines.filter(l => l.y < (input[cover]?.h ?? 0) * .4 && /home\s?page|h\s?o\s?m\s?e\s?p\s?a\s?g\s?e/i.test(l.text)).map(l => l.y))
  const cand = firstLines.filter(l => l.y < (input[cover]?.h ?? 0) * .62 && l.text.split(' ').length >= 2 && l.text.length > 8 && l.y > above && !/^(journal|research article|original|open access|vol|letter to the editor$)|homepage|available online|contents lists/i.test(l.text)), top = [...cand].sort((a, b) => b.fs - a.fs).find(l => cand.filter(k => Math.abs(k.fs - l.fs) < .6 && Math.abs(k.y - l.y) < l.fs * 6).map(k => k.text).join(' ').split(' ').length >= 4)
  const titleLines = top ? cand.filter(k => Math.abs(k.fs - top.fs) < .6 && Math.abs(k.y - top.y) < top.fs * 6) : []; let title: [number, number] = [0, 0]

  // Lines become paragraphs. A hyphen at the end of a line is closed up.
  const sections: Section[] = [{ name: 'front', a: 0, b: 0 }]; let prev: { line: Line; page: number } | null = null, now = 'front'
  const pitch = median(streams.slice(1).map((s, i) => s.line.y - streams[i]!.line.y).filter(d => d > body * .8 && d < body * 3)) || body * 1.25
  // In a reference list, each entry starts with a number or sticks out to the left of its other lines.
  const colOf = (s: { line: Line; page: number }) => `${s.page}/${gut[s.page - 1] != null && s.line.x0 >= gut[s.page - 1]! - 6 ? 1 : 0}`, tail = streams.findLastIndex(s => headOf(s.line.text) === 'references'), base = new Map<string, { x: number; hang: boolean }>()
  if (tail >= 0) { const by = new Map<string, number[]>(); for (const s of streams.slice(tail + 1)) { const k = colOf(s); by.set(k, [...(by.get(k) ?? []), s.line.x0]) } for (const [k, xs] of by) { const x = [...xs].sort((a, b) => a - b)[Math.floor(xs.length * .06)]!, at = xs.filter(v => Math.abs(v - x) < 3).length, ind = xs.filter(v => v > x + 4 && v < x + 45).length; base.set(k, { x, hang: xs.length > 5 && at / xs.length > .08 && ind / xs.length > .2 }) } }
  const starts = (s: { line: Line; page: number }, p: Line, t: string) => { const b = base.get(colOf(s)); if (/^\[\d{1,3}\]|^\(\d{1,3}\)\s|^\d{1,3}[.)]?\s+(?=[\p{Lu}‘“"'(])/u.test(t)) return true; if (b?.hang) return s.line.x0 < b.x + 3 && !/^(https?:|doi|\d)/i.test(t); return /[.)\d]$|^https?:\S+$/.test(p.text) && /^[\p{Lu}][\p{L}'’-]+,?\s[\p{Lu}]/u.test(t) && (s.line.y - p.y > pitch * 1.25 || p.x1 < s.line.x1 - 30) }
  const open = (name: string) => { sections[sections.length - 1]!.b = text.length; sections.push({ name, a: text.length, b: text.length }); now = name }
  for (const s of streams) {
    const l = s.line; let t = l.text, start = 0; const h = l.segs.length === 1 ? headOf(t) : null
    const strong = h && (l.bold || l.fs > body * 1.04 || t === t.toUpperCase() || /^\d/.test(t) || !prev || s.page !== prev.page || l.y - prev.line.y > pitch * 1.22 || (l.x1 - l.x0 < 90 && /[.!?:]$/.test(prev.line.text)))
    if (h && strong && !(now === 'references' && h !== 'end' && h !== 'references' && h !== 'funding' && h !== 'conflicts' && h !== 'data')) { if (text.length) put('\n', s.page); open(h); }
    else if (!h) { const m = t.match(/^(abstract|summary|a b s t r a c t)\s*[.:—–-]?\s+(?=[A-Z])/i); if (m && now === 'front' && s.page <= 2) { if (text.length) put('\n', s.page); open('abstract'); start = m[0].length }
      else if (now === 'abstract' && /^(1\.?\s+)?(keywords?|key words|introduction)\b/i.test(t)) { put('\n', s.page); open('front2') } }
    if (prev && !(h && strong)) {
      const same = prev.page === s.page, dy = l.y - prev.line.y, flow = !same || dy < 0 || dy > pitch * 3 ? !/[.!?:]["”)]?(\^[\d,–-]+)?$/.test(prev.line.text) && /^[a-z(\d]/.test(t) : dy < pitch * 1.45 && Math.abs(l.fs - prev.line.fs) < body * .14 && !(l.x0 - prev.line.x0 > body * .8 && /[.!?:]["”)]?(\^[\d,–-]+)?$/.test(prev.line.text))
      if (now === 'references' && s.page - prev.page < 2) { starts(s, prev.line, t) ? put('\n', s.page) : joinTo(s.page) } else if (flow) joinTo(s.page); else put('\n', s.page)
    }
    const isTitle = s.page === cover + 1 && titleLines.some(k => k === l || (Math.abs(k.y - l.y) < 1 && Math.abs(k.fs - l.fs) < .6)); if (isTitle && !title[1]) title = [text.length, text.length]
    l.segs.forEach((seg, i) => { if (i) put(' ', s.page); seg.a = text.length; seg.chars.forEach((c, j) => { if (i || j >= start) put(c.c, s.page, c) }) })
    if (isTitle) title[1] = text.length
    if (h && strong) { put('\n', s.page); prev = null } else prev = s
  }
  function joinTo(page: number) { let e = text.length - 1; while (e > 0 && text[e] === ' ') e--; if (text[e] === '-' && /[a-z]/.test(text[e - 1] ?? '')) { for (const a of [text, pg, X0, X1, Y, F]) a.length = e } else if (text[text.length - 1] !== ' ') put(' ', page) }
  put('\n', input.length); sections[sections.length - 1]!.b = text.length; const prose = text.length

  // Tables are kept after the prose, cell by cell.
  const tables: Table[] = tabs.map((t, ti) => {
    const ca = text.length; t.cap.forEach((l, i) => { if (i) put(' ', t.page); l.segs.forEach((g, j) => { if (j) put(' ', t.page); g.chars.forEach(c => put(c.c, t.page, c)) }) }); const cb = text.length; put('\n', t.page)
    // Join a wrapped label, interval or parenthesis only inside the same column.
    const lines: Line[] = []
    for (const l of t.rows) {
      const prev = lines.at(-1)
      if (prev && l.y-prev.y < l.fs*1.65 && (l.segs.length < prev.segs.length || l.segs.every(s=>/^[[(±]/.test(s.text)))) {
        const joins = l.segs.map(s => {
          const p = prev.segs.find(q => Math.abs(q.x0-s.x0)<5 || (s.x0 >= q.x0-2 && s.x1 <= q.x1+2))
          return p && (/[[(±,–-]$/.test(p.text) || /^(?:\(|\[|±|to\s)/.test(s.text) || (!isNum(p.text) && /^[a-z]/.test(s.text) && s.text.length<30)) ? p : null
        })
        if (joins.every(Boolean)) {
          l.segs.forEach((s,i) => { const p = joins[i]!; p.chars.push({ ...s.chars[0]!, c:' ', x1:s.x0 }, ...s.chars); p.text += ' '+s.text; p.x1=Math.max(p.x1,s.x1) })
          continue
        }
      }
      lines.push(l)
    }
    const counts = new Map<number, number>(); for (const l of lines) if (l.segs.length > 1 && l.segs.slice(1).filter(s => isNum(s.text) && !/^\d+[a-zA-Z]/.test(s.text)).length >= (l.segs.length - 1) * .5) counts.set(l.segs.length, (counts.get(l.segs.length) ?? 0) + 1)
    let [cols, modal] = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0] ?? [0, 0], model = lines.filter(l => l.segs.length === cols && l.segs.slice(1).some(s => isNum(s.text) && !/^\d+[a-zA-Z]/.test(s.text)))
    // Alternating columns of counts and p-values may never all be filled
    // in the same row. Use a denser header only when each stop recurs.
    const head=lines.slice(0,5).find(l=>l.segs.length>=cols+1 && l.segs.every(s=>!isNum(s.text)))
    if(head && model.length>2 && head.segs.length<36) {
      const starts=head.segs.map(s=>s.x0)
      if(starts[0]! > model[0]!.segs[0]!.x1) starts.unshift(model[0]!.segs[0]!.x0)
      const colsAt=starts.map(x=>lines.flatMap(l=>l.segs.filter(s=>Math.abs(s.x0-x)<4)))
      if(colsAt.every(group=>group.length>=3)) {
        cols=starts.length
        model=[{...head,segs:colsAt.map(group=>group[0]!)}]
      }
    }
    const span = Array.from({ length: cols }, (_, c) => ({ x0: Math.min(...model.map(l => l.segs[c]!.x0)), x1: Math.max(...model.map(l => l.segs[c]!.x1)) })); let clash = 0; for (let c = 1; c < cols; c++) if (span[c]!.x0 < span[c - 1]!.x1 - 1) clash++
    let bodyOn = false; const rows: Row[] = lines.map((l, r) => {
      let sure = true; const cells: Cell[] = l.segs.map(s => { const o = span.map((k, c) => ({ c, n: Math.min(k.x1, s.x1) - Math.max(k.x0, s.x0), m: Math.abs((k.x0 + k.x1) / 2 - (s.x0 + s.x1) / 2) })), over = o.filter(k => k.n > 1), pick = (over.length ? over : o).sort((a, b) => b.n - a.n || a.m - b.m)[0]; if (over.length !== 1) sure = false; const a = text.length; s.chars.forEach(c => put(c.c, t.page, c)); const b = text.length; put(' ', t.page); return { a, b, r, c: pick?.c ?? 0, text: s.text, span: over.length > 1 ? over.length : undefined, x0: s.x0, x1: s.x1 } })
      const nums = cells.filter(s => s.c > 0 && isNum(s.text) && !/^\d+[a-zA-Z]/.test(s.text) && !/^\(?n\s*=/i.test(s.text)).length; if (!bodyOn && nums >= Math.max(1, (cols - 1) * .5)) bodyOn = true
      const inner = cells.filter(c => c.c > 0); if (new Set(inner.map(c => c.c)).size !== inner.length) sure = false; put('\n', t.page); return { cells, y: l.y, head: !bodyOn, sure }
    })
    const heads = span.map((k, c) => rows.filter(r => r.head).flatMap(r => r.cells.filter(s => (s.x0 < k.x1 && s.x1 > k.x0) || s.c === c).map(s => s.text)).join(' '))
    const id = text.slice(ca, cb).join('').match(CAPTION)?.[3] ?? (t.cap.length ? String(ti + 1) : tabs[ti-1]?.cap[0]?.text.match(CAPTION)?.[3] ?? String(ti)); return { id: `Table ${id}`, page: t.page, caption: [ca, cb], rows, heads, cols, sure: cols >= 2 && clash === 0 && modal >= 2 && modal / Math.max(1, rows.filter(r => !r.head && r.cells.length > 1).length) >= .6 }
  })
  for (const [i,t] of tables.entries()) {
    const prev = tables[i-1]
    if (prev && prev.page+1 === t.page && prev.id === t.id && prev.cols === t.cols && !t.heads.some(Boolean)) t.heads = prev.heads
    for (const r of t.rows.filter(r => r.head && r.cells.length > 1 && r.cells.length < t.cols-1)) {
      for (let k=0;k<r.cells.length;k++) {
        const h = r.cells[k]!, end = r.cells[k+1]?.c ?? t.cols
        if (end-h.c < 2 || h.c < 1 || /\d\s*$/.test(h.text) && !/[a-z]/i.test(h.text)) continue
        h.span = end-h.c
        for (let j=h.c+1;j<end;j++) if (!t.heads[j]?.includes(h.text)) t.heads[j] = h.text+' '+t.heads[j]
      }
    }
  }
  verifyTables(input,tables)
  const T = text.join('')
  // A structured abstract has its own small headings. They belong to the abstract.
  const ai = sections.findIndex(s => s.name === 'abstract'); if (ai >= 0 && sections[ai]!.b - sections[ai]!.a < 700) { const used = new Set<string>(); let j = ai + 1; while (j < sections.length && ['introduction', 'methods', 'results', 'discussion', 'conclusion'].includes(sections[j]!.name) && !used.has(sections[j]!.name) && sections[j]!.b - sections[ai]!.a < 5200) { used.add(sections[j]!.name); j++ } const more = sections.slice(j).some(s => s.name === 'results' || s.name === 'introduction'); if (used.size >= 2 && more) { sections[ai]!.b = sections[j - 1]!.b; sections.splice(ai + 1, j - ai - 1) } }
  const refsSec = sections.filter(s => s.name === 'references').at(-1), refs: [number, number][] = []
  if (refsSec) { let a = refsSec.a; for (const m of T.slice(refsSec.a, refsSec.b).matchAll(/\n/g)) { const b = refsSec.a + m.index; if (b - a > 25) refs.push([a, b]); a = b + 1 } if (refsSec.b - a > 25) refs.push([a, refsSec.b]) }
  if (!sections.some(s => s.name === 'abstract')) { // no heading: the first long paragraph before the introduction
    const intro = sections.find(s => s.name !== 'front'), end = intro?.a ?? Math.min(prose, 6000); const paras: { a: number; t: string }[] = []; { let q = title[1]; for (const t of T.slice(title[1], end).split('\n')) { paras.push({ a: q, t }); q += t.length + 1 } } const s0 = paras.findIndex(k => /^\s*(Background|Objectives?|Aims?|Importance|Purpose|Introduction|Context)\s?[.:]\s/i.test(k.t)); if (s0 >= 0) { let e = s0; while (paras[e + 1] && /^\s*(Methods?|Design|Setting|Participants|Patients|Main|Results?|Findings|Interpretation|Conclusions?|Measurements|Interventions?|Discussion)\b/i.test(paras[e + 1]!.t)) e++; if (e > s0) sections.push({ name: 'abstract', a: paras[s0]!.a, b: paras[e]!.a + paras[e]!.t.length }) }
    let a = title[1]; if (!sections.some(s => s.name === 'abstract')) for (const para of T.slice(title[1], end).split('\n')) { if (para.length > 380) { sections.push({ name: 'abstract', a, b: a + para.length }); break } a += para.length + 1 } }
  const secAt = (i: number) => sections.filter(s => s.a <= i && s.b > i && s.b > s.a).sort((x, y) => x.b - x.a - (y.b - y.a))[0]?.name ?? 'front', sentences: Sentence[] = []
  const ABB = /(\b(vs|e\.g|i\.e|cf|al|Fig|Figs|Eq|No|Dr|Mr|Mrs|St|approx|resp|ca|Ref|Refs|Tab|SD|Prof|Inc|Ltd|etc|n|N|p|P|M|d)|\b[A-Z])\.$/; let a = 0
  for (let i = 0; i < prose; i++) { const c = T[i]!; const br = c === '\n' || (/[.!?]/.test(c) && /^["”)\]]*(\^[\d,–\-\s]+)?\s+["“(\[]?[A-Z0-9]/.test(T.slice(i + 1, i + 14)) && !ABB.test(T.slice(Math.max(0, i - 8), i + 1)) && !/\d\.$/.test(T.slice(i - 1, i + 1) + (/^\d/.test(T.slice(i + 1)) ? '' : 'x'))); if (br) { let s = a, e = i + (c === '\n' ? 0 : 1); while (s < e && /\s/.test(T[s]!)) s++; if (e - s > 2) sentences.push({ a: s, b: e, text: T.slice(s, e), section: secAt(s) }); a = i + 1 } }
  const low = T.slice(0, 40000).toLowerCase(), w = low.match(/[a-zà-ÿ]+/g) ?? [], common = w.filter(k => /^(the|of|and|in|to|a|was|were|with|for|that|is|we|on|this)$/.test(k)).length
  const have = new Set(sections.map(s => s.name)); const signs = ['abstract', 'methods', 'results', 'references', 'discussion', 'introduction'].filter(s => have.has(s)).length
  input.forEach((p,i) => { if (p.turn) pages[i] = { ...pages[i]!, w:p.h, h:p.w, left:0, right:p.h, mid:null } })
  return { source:input, text: T, prose, pages, page: Uint16Array.from(pg), x0: Float32Array.from(X0), x1: Float32Array.from(X1), y: Float32Array.from(Y), fs: Float32Array.from(F), title, sections, sentences, tables, refs, chars: T.length, english: w.length < 60 || common / w.length > .17, looksLikePaper: signs >= 2, imagePages }
}
/** The boxes that cover a stretch of text, measured in page units from the top of its own page. */
export function boxes(P: Paper, a: number, b: number): { page: number; rects: Rect[] } | null {
  const out: Rect[] = []; let page = 0
  for (let i = a; i < b; i++) { if (!P.fs[i] || P.text[i] === '^') continue; if (!page) page = P.page[i]!; if (P.page[i] !== page) break; const y = P.y[i]! - P.fs[i]! * .74, h = P.fs[i]!, l = out[out.length - 1]; if (l && Math.abs(l.y - y) < h * .5 && P.x0[i]! >= l.x - 2 && P.x0[i]! - (l.x + l.w) < h * 3) l.w = Math.max(l.w, P.x1[i]! - l.x); else out.push({ x: P.x0[i]!, y, w: P.x1[i]! - P.x0[i]!, h }) }
  const src = P.source[page-1]
  if (src?.turn) for (const q of out) {
    const { x,y,w,h }=q
    q.x=src.turn===1 ? y : src.h-y-h; q.y=src.turn===1 ? src.w-x-w : x; q.w=h; q.h=w
  }
  return out.length ? { page, rects: out } : null
}
export const sectionText = (P: Paper, name: string) => P.sections.filter(s => s.name === name).map(s => P.text.slice(s.a, s.b)).join('\n')
