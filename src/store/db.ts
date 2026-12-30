/* Past papers, on this device only. */
import type { Progress, Report } from '../findings/types'
export interface Row { id: string; title: string; date: number; serious: number; sample: boolean; report: Report | null; file: Blob | null; log?: unknown }
let open: Promise<IDBDatabase | null> | null = null
const db = () => (open ??= new Promise(r => { try { const q = indexedDB.open('errata', 1); q.onupgradeneeded = () => { q.result.createObjectStore('papers', { keyPath: 'id' }) }; q.onsuccess = () => r(q.result); q.onerror = () => r(null) } catch { r(null) } }))
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> { const d = await db(); if (!d) return null; return new Promise(r => { try { const q = f(d.transaction('papers', mode).objectStore('papers')); q.onsuccess = () => r(q.result); q.onerror = () => r(null) } catch { r(null) } }) }
export const saveRow = (x: Row) => run('readwrite', s => s.put(x))
export const readRow = (id: string) => run<Row | undefined>('readonly', s => s.get(id))
export const dropRow = (id: string) => run('readwrite', s => s.delete(id))
export const dropAll = () => run('readwrite', s => s.clear())
export const allRows = async () => ((await run<Row[]>('readonly', s => s.getAll())) ?? []).sort((a, b) => b.date - a.date)
export type { Progress }
