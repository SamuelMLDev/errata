import { render } from 'preact'
import './design/style.css'
import { state, subscribe } from './store/store'
import { onMotionChange, still, watchFrames } from './app/motion'
import { TopBar } from './app/TopBar'
import { Home } from './app/Home'
import { Checking } from './app/Checking'
import { Results } from './app/Results'
import { Missing, Report, Settings, States } from './app/Others'
import { route } from './app/actions'
const SCREENS = { home: Home, checking: Checking, results: Results, report: Report, missing: Missing, states: States }
function App() { const S = SCREENS[state.screen]; return <><TopBar screen={state.screen} /><main id="page" tabIndex={-1} class={'at-' + state.screen} key={state.screen}><S /></main>{state.settingsOpen && <Settings />}</> }
const root = document.getElementById('app')!
const draw = () => { document.documentElement.classList.toggle('still', still()); render(<App />, root) }
subscribe(draw); onMotionChange(draw); draw()
addEventListener('hashchange', route); if (location.hash.length > 1) route()
watchFrames()
