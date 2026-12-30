// Copies the font and image helpers pdf.js needs, so nothing is loaded from another site.
import { cpSync, mkdirSync, rmSync } from 'node:fs'
rmSync('public/pdf', { recursive: true, force: true }); mkdirSync('public/pdf', { recursive: true })
for (const d of ['standard_fonts', 'cmaps', 'wasm']) cpSync(`node_modules/pdfjs-dist/${d}`, `public/pdf/${d}`, { recursive: true })
