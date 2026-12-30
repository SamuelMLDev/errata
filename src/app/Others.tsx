import { useEffect, useRef, useState } from 'preact/hooks'
import { copy, labels, verdicts } from '../copy/copy'
import { VERSION } from '../config'
import { active, minor, say, serious, standing } from '../findings/summary'
import { Close, Field, PenCaret, PenStrike, PenWord, Under, Wordmark } from '../design/Art'
import { progressOf, set, state, type UploadError } from '../store/store'
import { go, report as getReport } from './actions'
import type { Finding } from '../findings/types'
import { still } from './motion'

export function Settings() {
  const s = copy.settings, box = useRef<HTMLDialogElement>(null), [shut, setShut] = useState(false)
  useEffect(() => { const d = box.current!; d.showModal(); const was = document.activeElement; d.focus(); return () => { void was } }, [])
  const close = () => { if (still()) return set({ settingsOpen: false }); setShut(true); setTimeout(() => set({ settingsOpen: false }), 240) }
  const put = (p: Partial<typeof state.settings>) => set({ settings: { ...state.settings, ...p } })
  const Toggle = ({ k, t }: { k: 'ai' | 'lookups'; t: string[] }) => <div class="set-row"><div><h3 id={'l-' + k}>{t[0]}</h3><p id={'d-' + k}>{t[1]}</p></div><label class="switch"><input id={'set-' + k} type="checkbox" role="switch" aria-labelledby={'l-' + k} aria-describedby={'d-' + k} checked={state.settings[k]} onChange={e => put({ [k]: e.currentTarget.checked })} /><i aria-hidden="true" /><span>{state.settings[k] ? s.on : s.off}</span></label></div>
  return <dialog class={'settings' + (shut ? ' shut' : '')} ref={box} tabIndex={-1} aria-labelledby="set-title" onCancel={e => { e.preventDefault(); close() }} onClick={e => { if (e.target === box.current) close() }}>
    <div class="set-in"><div class="set-top"><Field kind="strip" /><button type="button" class="x" aria-label={copy.nav.close} onClick={close}><Close /></button></div>
      <div class="set-body"><h2 id="set-title">{s.title}</h2>
        {Toggle({ k: "ai", t: s.ai })}{Toggle({ k: "lookups", t: s.look })}
        <div class="set-row tall"><div><h3 id="l-m">{s.motion[0]}</h3><p>{s.motion[1]}</p></div><div class="choices" role="radiogroup" aria-labelledby="l-m">{(['device', 'on', 'off'] as const).map(k => <label class="choice"><input type="radio" name="motion" checked={state.settings.motion === k} onChange={() => put({ motion: k })} /><span>{s.motionOptions[k]}</span></label>)}</div></div>
        <div class="set-row"><div><h3>{s.saved}</h3><p>{state.papers.length || s.noneSaved}</p></div>{state.papers.length > 0 && <button type="button" class="btn line" onClick={() => set({ papers: [], progress: {}, returning: null })}>{s.delete}</button>}</div>
        <div class="set-text"><h3>{s.decides}</h3><dl>{s.decidesText.map(([a, b], i) => <div><dt>{a}<Under label={(['proven', 'likely', 'expert'] as const)[i]!} w={[49, 39, 96][i]!} /></dt><dd>{b}</dd></div>)}</dl><p>{s.limits}</p></div>
        <div class="set-text"><h3>{s.about}</h3><p>{s.aboutText}</p></div></div></div>
  </dialog>
}
export function Report() {
  const r = getReport(), who = state.reader, p = progressOf(r.paperId), c = copy.report, live = active(r.findings, p), [blocked, setBlocked] = useState(false)
  const saved = state.papers.find(x => x.id === r.paperId)?.date ?? Date.now(), gone = Object.keys(p.aside).length
  const print = () => { let ran = false; const f = () => { ran = true }; addEventListener('beforeprint', f, { once: true }); try { window.print() } catch { /* not allowed here */ } setTimeout(() => { if (!ran) setBlocked(true) }, 500) }
  const Entry = ({ f }: { f: Finding }) => { const q = f.quotes[0]!, done = p.fixed.includes(f.id), at = f.correction ? q.text.indexOf(f.id === 'share' ? '60%' : '.03') : -1, len = 3
    return <li class="entry"><p class="e-label"><span class="lab"><b>{labels[f.label]}</b><Under label={f.label} w={{ proven: 49, likely: 39, expert: 96 }[f.label]} /></span>{done && <span>{c.fixed}</span>}</p><h3>{say(f.headline, who)}</h3>
      <blockquote class={done && f.correction ? 'pen-room' : ''}>{at >= 0 && done ? <>{q.text.slice(0, at)}<span class="wrong">{q.text.slice(at, at + len)}<svg viewBox="0 0 60 50" aria-label={`corrected to ${f.correction}`}><PenStrike r={{ x: 6, y: 21, w: 32, h: 18 }} seed={1} on /><PenWord text={f.correction!} x={2} y={2} on /></svg></span>{q.text.slice(at + len)}</> : q.text}{done && !f.correction && <svg class="cr" viewBox="0 0 14 12" aria-hidden="true"><PenCaret x={7} y={2} on /></svg>}<cite>{copy.results.whereNext(q.where, q.page)}</cite></blockquote>
      {f.working && <p class="e-work">{f.working.map(t => t.t).join(' ')}</p>}<p>{f.explain}</p>
      <dl>{f.serious && !(!state.settings.ai) && <div><dt>{c.stands}</dt><dd><b>{verdicts[f.verdict.value]}.</b> {say(f.verdict.why, who)}</dd></div>}<div><dt>{c.innocent}</dt><dd>{f.innocent}</dd></div><div><dt>{copy.note.todo[who]}</dt><dd>{say(f.action, who)}</dd></div></dl></li> }
  return <div class="report"><div class="wrap report-bar"><button type="button" class="text-link" onClick={() => go('results', { selected: state.selected ?? 'share' })}>{c.back}</button><div><button type="button" class="btn" onClick={print}>{c.print}</button>{blocked && <p role="status">{c.blocked}</p>}</div></div>
    <article class="doc"><header><Wordmark /><h1>{r.title}</h1><p>{c.made(new Date(saved).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }), copy.results.pages(r.pages), VERSION)}</p></header>
      <section class="d-answer"><h2>{copy.results.question}</h2><p>{state.settings.ai ? standing(r, p) : r.overall.codeOnly}</p></section>
      <section><h2>{c.heading}</h2><ol class="entries">{serious(live).map(f => Entry({ f }))}</ol>{gone > 0 && <p>{c.asideNote(gone)}</p>}</section>
      {minor(live).length > 0 && <section><h2>{copy.minor.title}</h2><ol class="entries">{minor(live).map(f => Entry({ f }))}</ol></section>}
      <section class="d-lists"><div><h2>{copy.checked.title}</h2><table><tbody>{r.checked.map(k => <tr><td>{k.name}</td><td>{k.summary}</td></tr>)}</tbody></table></div><div><h2>{copy.unchecked.title}</h2><dl>{r.unchecked.map(u => <div><dt>{u.what}</dt><dd>{u.why}</dd></div>)}</dl></div></section>
      <p class="caution">{copy.results.foot}</p></article></div>
}
export function Missing() {
  const m = copy.missing
  return <div class="missing"><Field kind="upload" /><div class="wrap"><div class="hero-words"><h1>{m.title}</h1><p class="lede">{m.text}</p><button type="button" class="btn" onClick={() => go('home')}>{m.go}</button></div><div class="sheet blank" style={{ viewTransitionName: 'paper' }} aria-hidden="true"><svg viewBox="0 0 60 60"><PenCaret x={30} y={30} on /></svg></div></div></div>
}
export function States() {
  const s = copy.states, e = copy.errors, kinds: UploadError[] = ['type', 'size', 'password', 'damaged', 'scan', 'language', 'notPaper', 'notConnected'], back = new Date(); back.setUTCHours(24, 0, 0, 0)
  const rows: [string, string, string, () => void][] = kinds.map(k => [e[k]![0]!, e[k]![1]!, s.tryIt, () => go('home', { error: k, returning: null })])
  return <div class="wrap states"><h1>{s.title}</h1><p class="lede">{s.text}</p><ul>{rows.map(([t, b, a, f]) => <li><h2>{t}</h2><p>{b}</p><button type="button" class="text-link" onClick={f}>{a}</button></li>)}
    <li><h2>{s.used}</h2><p>{s.usedText(back.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}</p></li><li><h2>{s.lookup}</h2><p>{s.lookupText}</p></li>
    <li><h2>{s.empty}</h2><p>{copy.papers.empty}</p></li><li><h2>{s.loading}</h2><p class="loading" aria-hidden="true"><i /><i /><i /></p></li><li><h2>{s.missing}</h2><p>{copy.missing.text}</p><button type="button" class="text-link" onClick={() => go('missing')}>{copy.papers.open}</button></li></ul></div>
}
