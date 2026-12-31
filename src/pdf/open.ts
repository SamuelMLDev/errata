/* Opens a PDF in the browser. pdf.js is loaded only when someone adds a paper. */
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
export class OpenError extends Error { constructor(public kind: 'password' | 'damaged' | 'scan') { super(kind) } }
export interface PaperDoc { doc: PDFDocumentProxy; pages: number; draw(n: number, host: HTMLElement, width: number, preview?: boolean): Promise<void>; close(): void }
const base = new URL('pdf/', document.baseURI).href
/** Gets the reading code ready, so that opening a paper feels quick. */
export const ready = () => Promise.all([import('pdfjs-dist'), fetch(workerUrl, { priority: 'low' } as RequestInit).then(r => r.arrayBuffer())])
export async function openPdf(data: ArrayBuffer): Promise<PaperDoc> {
  const js = await import('pdfjs-dist'); js.GlobalWorkerOptions.workerSrc = workerUrl
  let doc: PDFDocumentProxy
  try { doc = await js.getDocument({ data, standardFontDataUrl: base + 'standard_fonts/', cMapUrl: base + 'cmaps/', cMapPacked: true, wasmUrl: base + 'wasm/', enableXfa: false, verbosity: 0 }).promise } catch (e) { throw new OpenError((e as Error).name === 'PasswordException' ? 'password' : 'damaged') }
  const running = new WeakMap<HTMLElement, RenderTask>()
  return {
    doc, pages: doc.numPages, close: () => void doc.loadingTask.destroy(),
    /** Draws one page, with its text on top so it can be selected and read aloud. */
    async draw(n, host, width, preview = false) {
      running.get(host)?.cancel(); const page = await doc.getPage(n), one = page.getViewport({ scale: 1 }), dpr = preview ? 1 : Math.min(2, devicePixelRatio || 1), v = page.getViewport({ scale: (width / one.width) * dpr }), canvas = document.createElement('canvas')
      canvas.width = Math.floor(v.width); canvas.height = Math.floor(v.height); canvas.setAttribute('aria-hidden', 'true'); const task = page.render({ canvas, viewport: v }); running.set(host, task)
      try { await task.promise } catch (e) { if ((e as Error).name === 'RenderingCancelledException') return; throw e }
      // The changing preview is hidden from assistive technology. Only
      // the actual reader needs a second pass for text selection.
      if (preview) { host.replaceChildren(canvas); return }
      const text = document.createElement('div'); text.className = 'textLayer'; const k = host.clientWidth / one.width || 640 / one.width; text.style.setProperty('--total-scale-factor', String(k)); host.replaceChildren(canvas, text)
      await new js.TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport: page.getViewport({ scale: k }) } as ConstructorParameters<typeof js.TextLayer>[0]).render().catch(() => {})
    },
  }
}
