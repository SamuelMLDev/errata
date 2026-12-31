import type { Paper, Sentence, Table } from '../pdf/types'
import { num, type Num } from '../stats/dist'
export interface Span { a: number; b: number }
export interface Tok { t: string; kind: 'num' | 'op' | 'ans'; at?: Span }
export type Effect =
  | { kind: 'p'; now: number; range: [number, number]; was: string; alpha: number; crossed: boolean; backed: boolean }
  | { kind: 'share'; now: number; was: number; close: boolean }
  | { kind: 'people'; missing: number; of: number; rate?: [number, number, number]; word?: string }
  | { kind: 'interval'; text: string } | { kind: 'other' }
/** What a check returns, before the words and the main claims are worked out. */
export interface Raw { half?: boolean; reviewed?: boolean; search?: RegExp;
  key: string; check: string; label: 'proven' | 'likely' | 'expert'; size: number
  marks: Span[]; evidence: Span[]; evidenceName: string; working?: Tok[]
  name: string; headline: string | { they: string; you: string; ask?: string }; explain: string; innocent: string; action: { they: string; ask: string }
  correction: string | null; replaces?: Span[]; effect: Effect; numberText: string; resultText: string
  /** Small mistakes stay small wherever they appear. */
  slight?: boolean
  /** How much this alone hurts trust in the paper, when no claim is touched. */
  weight: 'minor' | 'trust'
  needs?: 'claims'
}
export interface Ctx { P: Paper; T: string; body: Sentence[]; alpha: number; alphaSaid: Span | null; has(r: RegExp): boolean; key(a: number): boolean; where(a: number): string }
export interface Result { found: Raw[]; looked: number; what: string; could?: { what: string; why: string }[] }

const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }
export const NUMWORD = '(?:' + ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'].map(w => w + '(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?').join('|') + '|' + Object.keys(WORDS).filter(w => WORDS[w]! < 20).sort((a, b) => b.length - a.length).join('|') + ')'
export function int(s: string): number { const t = s.toLowerCase().trim(); if (/^\d/.test(t)) return Number(t.replace(/[,\s]/g, '')); return t.split(/[- ]/).reduce((n, w) => n + (WORDS[w] ?? NaN), 0) }
export const INT = '(\\d{1,3}(?:,\\d{3})+|\\d+)'
export const DEC = '([-−–]?\\s?\\d*\\.?\\d+)'
export const val = (s: string): Num => num(s.replace(/\s/g, ''))
export const PEOPLE = '(?:patients?|participants?|people|persons?|subjects?|adults?|children|women|men|individuals?|students?|volunteers?|respondents?|infants?|cases|households?|girls|boys|mothers)'

export function* match(c: Ctx, r: RegExp, where: Sentence[] = c.body): Generator<{ m: RegExpMatchArray; at(i: number): Span; s: Sentence; a: number }> {
  const g = new RegExp(r.source, r.flags.replace('g', '').replace('d', '') + 'gd')
  for (const s of where) for (const m of s.text.matchAll(g)) { const ix = (m as RegExpMatchArray & { indices: ([number, number] | undefined)[] }).indices; yield { m, s, a: s.a + m.index!, at: i => { const [x, y] = ix[i]!; let a = x, b = y; while (a < b && /\s/.test(s.text[a]!)) a++; while (b > a && /\s/.test(s.text[b - 1]!)) b--; return { a: s.a + a, b: s.a + b } } } }
}
const NAMES: Record<string, string> = { abstract: 'Abstract', introduction: 'Introduction', methods: 'Methods', results: 'Results', discussion: 'Discussion', conclusion: 'Conclusion', front: 'First page', front2: 'First page', funding: 'Funding', conflicts: 'Conflicts of interest', data: 'Data', end: 'End of the paper' }
export function context(P: Paper): Ctx {
  const T = P.text, body = P.sentences.filter(s => s.section !== 'references')
  let alpha = .05, alphaSaid: Span | null = null
  for (const s of body) { const m = s.text.match(/(?:\bp\b|alpha|α|significan\w+)[^.]{0,60}?(?:<|≤|=|below|under|less than|of|at)\s*(0?\.(?:05|01|005|001|10|1))\b/i); if (m && (/significan|alpha|α/i.test(s.text)) && ['methods', 'results', 'front', 'end', 'discussion'].includes(s.section) && /consider|defin|set at|treated|regarded|threshold|level|cut-?off|alpha|α|statistical(ly)? significan/i.test(s.text)) { alpha = Number(m[1]); const i = s.text.indexOf(m[0]); alphaSaid = { a: s.a + i, b: s.a + i + m[0].length }; break } }
  const keys = P.sections.filter(s => s.name === 'abstract' || s.name === 'conclusion'), secOf = (a: number) => P.sentences.find(s => s.a <= a && s.b > a)?.section ?? 'front'
  return { P, T, body, alpha, alphaSaid, has: r => r.test(T.slice(0, P.prose)), key: a => (a >= P.title[0] && a < P.title[1]) || keys.some(k => k.a <= a && a < k.b),
    where: a => { const t = P.tables.find(t => a >= t.caption[0] && t.rows.some(r => r.cells.some(c => c.a <= a && a <= c.b))); return t ? t.id.replace(/^table/i, 'Table') : NAMES[secOf(a)] ?? 'Text' } }
}
export const dataRows = (t: Table) => t.rows.filter(r => !r.head)
export const cellNum = (s: string): number | null => { const m = s.replace(/\^.*$/, '').trim().match(/^(\d{1,3}(?:[, ]\d{3})+|\d+)$/); return m ? int(m[1]!) : null }
export const round = (x: number, d: number) => x.toFixed(d)
export const near = (a: Span, b: Span) => Math.abs(a.a - b.a)
