import type { Progress, Reader, Report } from '../findings/types'
import type { PaperDoc } from '../pdf/open'
export type Screen = 'home' | 'checking' | 'results' | 'report' | 'missing'
export type UploadError = 'type' | 'size' | 'password' | 'damaged' | 'scan' | 'language' | 'notPaper' | 'trouble'
export interface Saved { id: string; title: string; date: number; serious: number; sample: boolean }
export interface Settings { ai: boolean; lookups: boolean; motion: 'device' | 'on' | 'off' }
export interface Job { id: string; name: string; doc: PaperDoc | null; pages: number; read: number; numbers: number | null; calculations: number | null; claims: number | null; refs: number | null; again: boolean; spots: { page: number; x: number; y: number }[]; settings: { ai: boolean; lookups: boolean }; sample: boolean }
export interface State {
  screen: Screen; settingsOpen: boolean; reader: Reader; settings: Settings; papers: Saved[]; progress: Record<string, Progress>
  error: UploadError | null; selected: string | null; message: string; returning: string | null; job: Job | null; report: Report | null; doc: PaperDoc | null; opening: boolean
}
const KEY = 'errata.v2'
const load = (): Partial<State> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<State> } catch { return {} } }
const kept = load()
export let state: State = {
  screen: 'home', settingsOpen: false, error: null, selected: null, message: '', returning: null, job: null, report: null, doc: null, opening: false, papers: [],
  reader: kept.reader ?? 'skip', settings: { ai: true, lookups: true, motion: 'device', ...kept.settings }, progress: kept.progress ?? {},
}
let listener = () => {}
export const subscribe = (f: () => void) => { listener = f }
export function set(p: Partial<State>) {
  state = { ...state, ...p }
  try { localStorage.setItem(KEY, JSON.stringify({ reader: state.reader, settings: state.settings, progress: state.progress })) } catch { /* private window: carry on without saving */ }
  listener()
}
const EMPTY: Progress = { fixed: [], aside: {} }
export const progressOf = (id: string): Progress => state.progress[id] ?? EMPTY
export const setProgress = (id: string, p: Progress) => set({ progress: { ...state.progress, [id]: p } })
