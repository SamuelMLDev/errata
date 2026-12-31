import { readFileSync } from 'node:fs'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { readItems, type PdfDoc } from '../../src/pdf/items'
import { readPaper } from '../../src/pdf/layout'
const std = new URL('../../node_modules/pdfjs-dist/standard_fonts/', import.meta.url).pathname, cm = new URL('../../node_modules/pdfjs-dist/cmaps/', import.meta.url).pathname
export async function pagesOf(file: string) { const doc = await getDocument({ data: new Uint8Array(readFileSync(file)), standardFontDataUrl: std, cMapUrl: cm, cMapPacked: true, verbosity: 0 }).promise; try { return await readItems(doc as unknown as PdfDoc) } finally { await doc.loadingTask.destroy() } }
export const load = async (file: string) => readPaper(await pagesOf(file))
