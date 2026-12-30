/* Reads the text of a PDF, with positions, using pdf.js. The same code runs in the browser and in tests. */
import type { Item, PageIn } from './types'
interface TextItem { str: string; transform: number[]; width: number; height: number; fontName: string }
interface PdfPage { getViewport(o: { scale: number }): { width: number; height: number; transform: number[] }; getTextContent(): Promise<{ items: unknown[]; styles: Record<string, { fontFamily?: string }> }>; commonObjs?: { has(k: string): boolean; get(k: string): { name?: string } } }
export interface PdfDoc { numPages: number; getPage(n: number): Promise<PdfPage> }
export async function readItems(doc: PdfDoc, onPage?: (n: number) => void, stopped?: () => boolean): Promise<PageIn[]> {
  const out: PageIn[] = []
  for (let n = 1; n <= doc.numPages; n++) {
    if (stopped?.()) throw new Error('stopped')
    const page = await doc.getPage(n), v = page.getViewport({ scale: 1 }), [a, b, c, d, e, f] = v.transform as [number, number, number, number, number, number], items: Item[] = []
    const tc = await page.getTextContent()
    for (const raw of tc.items) {
      const t = raw as TextItem; if (!t.str) continue
      const [m0, m1, m2, m3, m4, m5] = t.transform as [number, number, number, number, number, number], ux = a * m0 + c * m1, uy = b * m0 + d * m1
      if (Math.abs(uy) > Math.abs(ux) * .05) continue // turned on its side
      if (ux < 0) continue
      let font = t.fontName; try { if (page.commonObjs?.has(font)) font = page.commonObjs.get(font).name ?? font } catch { /* not loaded */ }
      items.push({ s: t.str, x: a * m4 + c * m5 + e, y: b * m4 + d * m5 + f, w: t.width * Math.hypot(a, b), fs: Math.hypot(a * m2 + c * m3, b * m2 + d * m3) || t.height, font, sans: tc.styles[t.fontName]?.fontFamily === 'sans-serif' })
    }
    out.push({ w: v.width, h: v.height, items }); onPage?.(n)
  }
  return out
}
