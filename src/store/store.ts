import type { Progress, Reader } from '../findings/types'
export type Screen = 'home' | 'checking' | 'results' | 'report' | 'missing' | 'states'
export type UploadError = 'type' | 'size' | 'password' | 'damaged' | 'scan' | 'language' | 'notPaper' | 'notConnected'
export interface Saved { id: string; title: string; date: number; serious: number; sample: boolean }
export interface Settings { ai: boolean; lookups: boolean; motion: 'device' | 'on' | 'off' }
export interface State {
  screen: Screen; settingsOpen: boolean; reader: Reader; settings: Settings; papers: Saved[]; progress: Record<string, Progress>
  error: UploadError | null; claimsReady: boolean; selected: string | null; message: string; returning: string | null
}
const KEY = 'errata.v1'
const load = (): Partial<State> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<State> } catch { return {} } }
const kept = load()
export let state: State = {
  screen: 'home', settingsOpen: false, error: null, claimsReady: true, selected: null, message: '', returning: null,
  reader: kept.reader ?? 'skip', settings: { ai: true, lookups: true, motion: 'device', ...kept.settings }, papers: kept.papers ?? [], progress: kept.progress ?? {},
}
let listener = () => {}
export const subscribe = (f: () => void) => { listener = f }
export function set(p: Partial<State>) {
  state = { ...state, ...p }
  try { localStorage.setItem(KEY, JSON.stringify({ reader: state.reader, settings: state.settings, papers: state.papers, progress: state.progress })) } catch { /* private window: carry on without saving */ }
  listener()
}
const EMPTY: Progress = { fixed: [], aside: {} }
export const progressOf = (id: string): Progress => state.progress[id] ?? EMPTY
export const setProgress = (id: string, p: Progress) => set({ progress: { ...state.progress, [id]: p } })
