import type { Cell, Item, PageIn, Paper, Table } from './types'

export type Reading = 'both' | 'single' | 'conflict'
const clean = (s: string) => s.replace(/(\d)[·¢∙⋅•](?=\d)/g, '$1.').replace(/[−–]/g, '-').replace(/\s/g, '').replace(/(?:\^.*|[*†‡§]+)$/, '')
const numeric = (s: string) => /^[<>=≤≥~(+-]*[.,]?\d[\d.,%()[\]±/+-]*(?:to-?\d[\d.,%)]*)?$/.test(clean(s))
interface Band { y: number; cells: Item[] }

// A separate reading in PDF stream order. Group runs by baseline, then vote for
// repeated right, left or centre stops. No first-pass row or column is an input.
export function streamGrid(page: PageIn): Band[] {
  const bands = new Map<number, Band>()
  for (const t of page.items) {
    if (!t.s.trim() || !t.w) continue
    const key = Math.round(t.y), band = bands.get(key) ?? { y: t.y, cells: [] }
    const last = band.cells.at(-1), gap = last ? t.x - last.x - last.w : Infinity
    if (last && gap >= -1 && gap < .48 * t.fs) { last.s += t.s; last.w = t.x + t.w - last.x }
    else band.cells.push({ ...t })
    bands.set(key, band)
  }
  return [...bands.values()].sort((a,b) => a.y-b.y).map(b => ({ ...b, cells: b.cells.sort((a,b) => a.x-b.x) }))
}

function compare(t: Table, bands: Band[]) {
  // Restrict the independent grid to the same physical rectangle.
  if (!t.rows.length) return
  const cells = t.rows.flatMap(r => r.cells), left = Math.min(...cells.map(q => q.x0)), right = Math.max(...cells.map(q => q.x1))
  const rows = bands.filter(b => b.y >= t.rows[0]!.y - 1 && b.y <= t.rows.at(-1)!.y + 1)
    .map(b => ({ y: b.y, cells: b.cells.filter(v => v.x >= left-3 && v.x+v.w <= right+3 && numeric(v.s)) }))
  const stops = new Map<number, number>()
  for (const r of rows) if (r.cells.length) stops.set(r.cells.length, (stops.get(r.cells.length) ?? 0)+1)
  const width = [...stops].filter(([,n]) => n >= 2).sort((a,b) => b[1]-a[1] || b[0]-a[0])[0]?.[0]
  const full = rows.filter(r => r.cells.length === width)
  const aligned = (it: Item, i: number) => [0, .5, 1].some(k => full.filter(r => {
    const v = r.cells[i]!
    return Math.abs(v.x + k*v.w - it.x - k*it.w) < Math.max(2, it.fs*.45)
  }).length >= Math.max(2, full.length*.65))
  const complete=t.rows.filter(r=>!r.head && r.cells.length>1).every(r=>r.cells.length===t.cols && r.sure)
  for (const row of t.rows) for (const q of row.cells) {
    if (!/\d/.test(q.text)) continue
    q.read = 'single'
    const b = rows.find(b => Math.abs(b.y-row.y) < 1)
    if (!b || !width || row.head || !numeric(q.text)) continue
    const i = q.c - (t.cols - width)
    if (i < 0 || i >= width) continue
    const at = b.cells.filter(it => it.x < q.x1-.1 && it.x+it.w > q.x0+.1)
    if (at.length !== 1) continue
    const it = at[0]!
    if (clean(it.s) !== clean(q.text)) { q.read = 'conflict'; continue }
    if (b.cells.length !== width || !aligned(it,b.cells.indexOf(it))) continue
    if (b.cells[i] !== it) { q.read = 'conflict'; continue }
    if (complete && t.sure && row.sure && q.c && !q.span && width===t.cols-1 && row.cells.length===t.cols && row.cells[0]?.c===0 &&
        t.heads[q.c]?.trim() && !t.rows.some(r=>r.head && r.cells.length>t.cols) && !/^\d+\.$/.test(row.cells[0].text)) q.read = 'both'
  }
}

export function verifyTables(input: PageIn[], tables: Table[]) {
  const grids = new Map<number,Band[]>()
  for (const t of tables) {
    const grid = grids.get(t.page) ?? streamGrid(input[t.page-1]!)
    grids.set(t.page,grid)
    compare(t,grid)
  }
}

export function reading(P: Paper, a: number, b: number): Reading {
  let quality: Reading = 'both'
  if (b > P.prose) {
    for (const t of P.tables) for (const r of t.rows) for (const q of r.cells) {
      if (q.a >= b || q.b <= a) continue
      if (q.read === 'conflict') return 'conflict'
      if (q.read === 'single') quality = 'single'
    }
  }
  for (const m of P.text.slice(a,b).matchAll(/[-−]?(?:\d+[.,])*\d+|\.\d+/g)) {
    const x = a+m.index, y = x+m[0].length-1
    const items = P.source[P.page[x]!-1]?.items.filter(t => Math.abs(t.y-P.y[x]!) < 1 && t.x < P.x1[y]!-.05 && t.x+t.w > P.x0[x]!+.05 && t.s.trim())
    if (!items?.length || P.y[x] !== P.y[y]) { quality = 'single'; continue }
    const digits = clean(items.map(i => i.s).join(''))
    if (!digits.includes(clean(m[0]))) return 'conflict'
  }
  return quality
}

export function cellValues(q: Pick<Cell,'text'>, header: string) {
  const s = q.text.replace(/\^.*$|[*†‡§]+$/g,'').trim().replace(/[−]/g,'-')
  const pair = s.match(/^(-?\d*\.?\d+)\s*(±|\()\s*(-?\d*\.?\d+)(%?)\)?$/)
  if (pair && pair[2] === '(' && (pair[4] || /\bn\s*\(%\)/i.test(header))) return { count: pair[1], percent: pair[3] }
  if (pair && /\bSD\b|standard deviation/i.test(header)) return { mean: pair[1], sd: pair[3] }
  const limits = s.match(/^(?:(-?\d*\.?\d+)\s*[(\[])?(-?\d*\.?\d+)\s*(?:to|[,–-])\s*(-?\d*\.?\d+)[)\]]?$/)
  if (limits) return { mean: limits[1], lo: limits[2], hi: limits[3] }
  return {}
}
