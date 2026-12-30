import { useEffect, useState } from 'preact/hooks'
import { copy } from '../copy/copy'
import { Bars, Close, Wordmark } from '../design/Art'
import { state, set } from '../store/store'
import { checkAnother, go, goSection, openSample } from './actions'
let drawn = false
export function TopBar({ screen }: { screen: string }) {
  const [line, setLine] = useState(false), [menu, setMenu] = useState(false), n = copy.nav
  const [draw] = useState(() => { const d = !drawn; drawn = true; return d })
  useEffect(() => { const f = () => setLine(scrollY > 6); f(); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f) }, [])
  const on = (f: () => void) => () => { setMenu(false); f() }
  const links: [string, () => void][] = [[n.how, () => goSection('how-it-works')], [n.sample, openSample], [n.papers, () => goSection('your-papers')], [n.settings, () => set({ settingsOpen: true })]]
  const check = () => { if (state.screen === 'home') { scrollTo({ top: 0, behavior: 'instant' }); document.getElementById('file')?.click() } else if (state.screen === 'checking') go('home', { job: null }); else checkAnother() }
  return <header class={'top' + (line ? ' scrolled' : '') + (menu ? ' open' : '')}>
    <a class="skip" href="#page" onClick={e => { e.preventDefault(); document.getElementById('page')?.focus() }}>{n.skip}</a>
    <div class="wrap">
      <button type="button" class="home-link" aria-label={n.home} onClick={on(() => state.screen === 'home' ? scrollTo({ top: 0, behavior: 'smooth' }) : go('home'))}><Wordmark draw={draw} /></button>
      <nav id="menu">{links.map(([t, f]) => <button type="button" onClick={on(f)}>{t}</button>)}</nav>
      <button type="button" class="btn small" onClick={on(check)}>{screen === 'results' || screen === 'report' ? n.another : n.check}</button>
      <button type="button" class="menu-btn" aria-expanded={menu} aria-controls="menu" aria-label={menu ? n.close : n.menu} onClick={() => setMenu(!menu)}>{menu ? <Close /> : <Bars />}</button>
    </div>
  </header>
}
