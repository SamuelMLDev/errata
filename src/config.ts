export const NAME = 'Errata'
/** Change this whenever a check changes, so that a saved paper is checked again instead of showing old results. */
export const VERSION = '2.9'
export const MAX_MB = 40
/** Deep check reads the whole paper with the AI. It is off because three of the four problems it raised in testing were wrong (see TESTING.md). Build with VITE_DEEP=1 to test it. */
export const DEEP: boolean = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_DEEP === '1'
