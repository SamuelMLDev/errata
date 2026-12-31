import type { Rect } from '../findings/types'
export interface Item { s: string; x: number; y: number; w: number; fs: number; font: string; sans?: boolean }
export interface PageIn { w: number; h: number; items: Item[]; turn?: 1 | -1 }
export interface Seg { a: number; b: number; x0: number; x1: number; y: number; fs: number }
export interface Cell { read?: import("./verify").Reading; span?: number; a: number; b: number; r: number; c: number; text: string; x0: number; x1: number }
export interface Row { cells: Cell[]; y: number; head: boolean; sure: boolean }
export interface Table { id: string; page: number; caption: [number, number]; rows: Row[]; heads: string[]; cols: number; sure: boolean }
export interface PageOut { w: number; h: number; left: number; right: number; mid: number | null; lead: number }
export interface Section { name: string; a: number; b: number }
export interface Sentence { a: number; b: number; text: string; section: string }
export interface Paper {
  source: PageIn[];
  text: string; pages: PageOut[]; page: Uint16Array; x0: Float32Array; x1: Float32Array; y: Float32Array; fs: Float32Array
  title: [number, number]; sections: Section[]; sentences: Sentence[]; tables: Table[]; refs: [number, number][]; prose: number
  chars: number; english: boolean; looksLikePaper: boolean; imagePages: number[]
}
export type { Rect }
