import { defineConfig } from 'vite'
export default defineConfig({ base:'/', worker:{ format:'es' }, oxc:{ jsx:{ runtime:'automatic', importSource:'preact' } }, build:{ target:'es2022', assetsInlineLimit:0, modulePreload:false } })
