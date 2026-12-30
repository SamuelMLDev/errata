/** The final shape of a result. Part B fills these in from the real checks. */
export type Reader = 'author' | 'reviewer' | 'skip'
export type Label = 'proven' | 'likely' | 'expert'
export type Verdict = 'no' | 'weaker' | 'stands' | 'unclear'
/** Words that change with the reader. `you` for authors, `ask` for reviewers. */
export type Say = string | { they: string; you?: string; ask?: string }

export interface Rect { x: number; y: number; w: number; h: number }
/** A stored position in the paper, in page units measured from the top of page 1. */
export interface Anchor { id: string; page: number; rects: Rect[] }
export interface Quote { anchor: string; text: string; where: string; page: number }
export interface Token { t: string; kind: 'num' | 'op' | 'ans'; from?: string }

export interface Finding {
  id: string
  label: Label
  serious: boolean
  /** 'claim' and 'result' come first in the list. */
  affects: 'claim' | 'result' | 'trust' | 'minor'
  name: string
  headline: Say
  /** Every place the same mistake appears. */
  marks: string[]
  evidence: string[]
  evidenceName: string
  working?: Token[]
  explain: string
  verdict: { claim: string | null; value: Verdict; firm: boolean; why: Say }
  innocent: string
  action: Say
  /** Only set when there is one certain correction. */
  correction: string | null
  /** The exact words the correction replaces, when a mark covers more than that. */
  replaces?: string[]
  /** From the wrong number, to the result, to the claim. */
  chain: { number: string; result: string; numberText: string; resultText: string } | null
  quotes: Quote[]
  needs?: 'claims'
}
export interface Claim { id: string; anchor: string; result: string; text: string; resultText: string; tag: string }
export interface Checked { name: string; summary: string; items: string[] }
export interface Unchecked { what: string; why: string }
export interface Report {
  paperId: string; fileName: string; title: string; pages: number; numbers: number; calculations: number
  findings: Finding[]; claims: Claim[]; checked: Checked[]; unchecked: Unchecked[]
  /** One sentence for each claim, used to answer "does the research still stand?" */
  overall: { broken: Record<string, string>; intact: Record<string, string>; codeOnly: string }
}
export interface Progress { fixed: string[]; aside: Record<string, string> }
