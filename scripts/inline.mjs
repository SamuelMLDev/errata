// Preview only: folds the built site into one page, because the preview host can't serve separate fonts and scripts.
import { readFileSync as R, writeFileSync as W, copyFileSync, readdirSync, mkdirSync } from 'node:fs'
const D='dist/', b=(f,t)=>`data:${t};base64,`+R(f).toString('base64'); let h=R(D+'index.html','utf8')
const as=readdirSync(D+'assets'); const type=f=>f.endsWith('png')?'image/png':f.endsWith('webp')?'image/webp':'font/woff2'
let css=R(D+'assets/'+as.find(f=>f.endsWith('.css')),'utf8').replace(/url\(([^)]*?\.(?:woff2|png|webp))\)/g,(_,u)=>{const n=u.split('/').pop();const p=as.includes(n)?D+'assets/'+n:D+'fonts/'+n;return `url(${b(p,type(n))})`})
let js=R(D+'assets/'+as.find(f=>f.endsWith('.js')),'utf8')
js=js.replace(/(?:""\s*\+\s*)?new URL\(\s*[`"']([^`"']+\.(?:png|webp))[`"'],\s*import\.meta\.url\s*\)\.href/g,(_,u)=>JSON.stringify(b(D+'assets/'+u.split('/').pop(),type(u)))).replace(/<\/script/g,'<\\/script')
if(/import\.meta\.url/.test(js)) throw new Error('an asset was left outside the page')
h=h.replace(/<link rel="preload"[^>]*>\s*/g,'').replace(/<link rel="stylesheet"[^>]*>/,()=>`<style>${css}</style>`).replace(/<script type="module"[^>]*><\/script>/,'').replace('</body>',()=>`<script type="module">${js}</script></body>`).replace(/<meta property="og:image"[^>]*>/,'<link rel="artifact-thumbnail" href="thumb.png">')
mkdirSync('preview',{recursive:true}); W('preview/index.html',h); copyFileSync('public/share.png','preview/thumb.png'); console.log('preview/index.html',Math.round(h.length/1024)+' KB')
