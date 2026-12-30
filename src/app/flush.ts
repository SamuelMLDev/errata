import { options } from 'preact'
/** Runs an update and applies it at once, so a screen change can be captured whole. */
export function flushSync(f: () => void) { const was = options.debounceRendering; options.debounceRendering = cb => cb(); try { f() } finally { options.debounceRendering = was } }
