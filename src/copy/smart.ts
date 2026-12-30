/** Turns typed quotes into proper ones, everywhere in a set of words. */
const fix = (s: string) => s.replace(/(^|[\s(])"/g, '$1\u201c').replace(/"/g, '\u201d').replace(/(\w)'/g, '$1\u2019')
export function smart<T>(v: T): T {
  if (typeof v === 'string') return fix(v) as T
  if (typeof v === 'function') return ((...a: unknown[]) => smart((v as (...x: unknown[]) => unknown)(...a))) as T
  if (Array.isArray(v)) return v.map(smart) as T
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, smart(x)])) as T
  return v
}
