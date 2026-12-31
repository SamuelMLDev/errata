/* Every word a visitor sees on the site, apart from the sample paper and its results
   (those are in src/sample). Edit freely. */
import type { Label, Reader, Verdict } from '../findings/types'
import { NAME, MAX_MB } from '../config'
import { smart } from './smart'

const NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']
export const count = (n: number) => NUM[n] ?? String(n)
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`
const your = (r: Reader) => (r === 'author' ? 'your' : 'the')

export const labels: Record<Label, string> = { proven: 'Proven', likely: 'Likely', expert: 'Ask an expert' }
export const verdicts: Record<Verdict, string> = smart({ no: "Doesn't hold", weaker: 'Weaker', stands: 'Still stands', unclear: "Can't tell" })

export const copy = smart({
  title: { home: `${NAME}: check a research paper for mistakes`, checking: `Checking your paper, ${NAME}`, results: `Results, ${NAME}`, report: `Report, ${NAME}`, missing: `Page not found, ${NAME}` },
  nav: { how: 'How it works', sample: 'Sample report', papers: 'Your papers', settings: 'Settings', check: 'Check a paper', another: 'Check another', menu: 'Menu', close: 'Close', skip: 'Skip to the page', home: `${NAME}, home` },
  home: {
    headline: ['Check a research', 'paper for mistakes'],
    sub: "Upload a PDF. See what's wrong, why it matters, and whether the main conclusion still holds.",
    drop: 'Drop a PDF here', dropping: 'Let go to add it', choose: 'Choose a file', limits: `Up to ${MAX_MB} MB. Text PDFs only for now, not scans.`,
    whose: 'Is this your paper?', whoseOptions: { author: 'Yes', reviewer: "No, I'm reviewing it", skip: 'Skip' } as Record<Reader, string>,
    sample: 'Try it on a sample paper',
    privacy: 'The PDF and pictures stay here. With AI on, we send selected sentences for an ordinary check, or the paper’s text if you choose Deep check. References can be looked up separately.', change: 'Change this',
  },
  papers: { title: 'Your papers', kept: 'Kept only on this device.', open: 'Open', remove: 'Remove', clear: 'Remove them all', empty: "Papers you check will be listed here. They're kept only on this device.", problems: (n: number) => plural(n, 'serious problem'), none: 'No serious problems', removed: (t: string) => `Removed ${t}`, sampleTag: 'Sample' },
  how: {
    title: 'How it works',
    steps: [
      ['Upload your paper', 'Choose a PDF. It opens on your own device.'],
      ['We check it', 'We redo the math, compare the claims with the results, and look for things left out.'],
      ['See what matters', 'Each problem is marked on the page, with the math beside it and the worst one first.'],
    ],
  },
  what: {
    title: 'What we check',
    items: [
      ['Numbers', 'Percentages, averages, p-values and totals are worked out again from what the paper gives.'],
      ['Main claims', 'Each main claim is compared with the result it rests on.'],
      ['Study design', 'How people were chosen, grouped and counted, using a checklist for that kind of study.'],
      ['Changed plans', 'For registered trials, the paper is compared with the public record.'],
      ['Retracted references', 'Each reference is looked up, to see if it has since been withdrawn.'],
      ['Missing information', 'Things a paper should say but may leave out, such as who paid for it.'],
    ],
  },
  sample: { title: 'A sample report', text: 'Pick a problem, or click a marked line in the paper. The paper is made up, and so are its mistakes.', open: 'Open the full report' },
  privacy: {
    title: 'Your privacy',
    stays: ['Stays on your device', ['The PDF and its pictures', 'The list of papers you checked', 'The results, and anything you marked as fixed']],
    sent: ['Is sent', ['Selected sentences to an AI for an ordinary check, or the paper’s text for a Deep check. Long papers may be checked in part.', 'Reference numbers (DOIs), to public records of retractions', 'Trial numbers, to the public trial register']],
    note: "You can switch off either kind of sending in settings. The number checks don't send anything.",
  },
  questions: {
    title: 'Common questions',
    items: [
      ['Is it free?', "Yes. There's no account and nothing to pay. There's a daily limit on some checks. When it's reached, the number checks still work."],
      ['Can it be wrong?', "Yes. It can miss problems, and it can misread a table. Each problem shows the exact line it came from, so you can look for yourself."],
      ['What kinds of papers work?', "Psychology and clinical studies in English, as PDFs with text you can select. Scans don't work yet."],
      ['Do you keep my paper?', "No. Your PDF and pictures stay on your device. An ordinary check can send selected sentences. Deep check sends the paper’s text, within a daily limit. The results are saved on your device, and you can delete them whenever you like."],
      ['What does "Proven" mean?', 'That the mistake can be shown with arithmetic, or with an exact match in an official record. Anything less certain says "Likely" or "Ask an expert".'],
      ['Does a mistake mean the paper is wrong?', "Often it doesn't. Many mistakes change nothing important, so each one says whether the main claim still stands."],
    ],
  },
  foot: { line: `${NAME} can make mistakes. Check each problem yourself.` },
  errors: {
    type: ["That isn't a PDF", 'Only PDF files work here. If you have the paper in another format, save it as a PDF and add that.'],
    size: ['That file is too large', `The limit is ${MAX_MB} MB. A version without high-quality images is often much smaller.`],
    password: ['That PDF is locked with a password', 'Open it in your PDF reader, save a copy without the password, and add the copy.'],
    damaged: ["We couldn't open that PDF", 'The file seems to be damaged. Try downloading it again.'],
    scan: ['That PDF is a scan', "It's made of pictures, so there's no text to check. Look for a version where you can select the words."],
    language: ["This paper doesn't look like it's in English", "We can still check the numbers, but we may miss things in the text."],
    notPaper: ["This doesn't look like a research paper", "We didn't find an abstract, methods or references. You can check it anyway, but there may not be much to find."],
    trouble: ['Something stopped us from checking that PDF', 'Try adding it again. If it happens twice, try another copy of the paper.'],
    again: 'Choose another file', anyway: 'Check it anyway', sample: 'Try the sample paper', cancel: 'Cancel',
  },
  checking: {
    title: 'Checking', stop: 'Stop', stopped: 'Stopped. Nothing was saved.',
    reading: 'Reading', read: 'Read', opening: 'Opening the paper',
    found: 'Found', numbers: 'numbers', finding: 'Finding the numbers',
    math: 'Checking the math', mathDone: ['Checked', 'calculations'], claims: 'Checking the main claims', claimsDone: (n: number) => `Checked ${plural(n, 'main claim')}`,
    refs: 'Looking up the references', refsN: (n: number) => `Looking up ${plural(n, 'reference')}`, again: 'Double-checking the results', soFar: (n: number) => plural(n, 'problem') + ' so far',
  },
  deep: { button:'Deep check', note:"Sends the paper's text to an AI, which reads every section. It takes longer.", done:'Deep check saved on this device.', stopped:'Deep check stopped.', failed:'Deep check stopped before it finished.', limit:'We checked the parts closest to the main claims first. See below for what we left out.' },
  results: {
    oneBroken: (r: Reader) => `One number changes ${your(r)} main claim`,
    manyBroken: (n: number, r: Reader) => `${count(n)} problems affect ${your(r)} main claims`,
    closer: (n: number) => (n === 1 ? 'One thing needs a closer look' : `${count(n)} things need a closer look`),
    nothingNumbers: 'We found no serious problems in the numbers',
    nothing: (r: Reader) => `Nothing here breaks ${your(r)} main claims`,
    question: 'Does the research still stand?',
    next: 'Start with the first one. Each shows what to do about it.',
    nextNone: 'You can still look through the minor issues below.',
    still: 'Still checking the claims', stillRefs: 'Still looking up the references', stillAnswer: "We're still working out what this means for the main claims.",
    noneFound: 'None found.', save: 'Save as PDF', list: 'Serious problems', rest: 'Show the rest', pages: (n: number) => plural(n, 'page'),
    done: (a: number, b: number, r: Reader) => `${a} of ${b} marked as ${r === 'reviewer' ? 'dealt with' : 'fixed'}`,
    claimsSwitch: 'Show main claims', claimsHint: 'Pick a problem to see which claim it reaches.',
    paper: 'The paper', page: (n: number) => `Page ${n}`, mapPage: (n: number, k: number) => `Go to page ${n}${k ? `, ${plural(k, 'problem')}` : ''}`,
    mark: (label: string, name: string) => `${label}: ${name}`, whereNext: (w: string, p: number) => `${w}, page ${p}`,
    announce: (n: number) => plural(n, 'serious problem') + ' found',
    foot: `${NAME} can miss problems and can be wrong. Check each one yourself before acting on it, especially before raising it with someone else.`,
  },
  note: {
    affects: { claim: (r: Reader) => (r === 'author' ? 'This affects your main claim.' : 'This affects a main claim.'), result: (_: Reader) => 'This affects the main result.', trust: (_: Reader) => 'This makes the results less certain.', minor: (_: Reader) => "This doesn't affect a main claim." },
    stands: 'Does the main claim still stand?', mayNot: 'This may not hold', working: 'Working this out now.', notWorked: "We didn't work this out, because the main claims weren't checked.",
    innocent: 'Is there a simple explanation?', todo: { author: 'What to do', skip: 'What to do', reviewer: 'What to ask the authors' } as Record<Reader, string>,
    quotes: 'Where this comes from', fix: { author: 'Mark as fixed', skip: 'Mark as fixed', reviewer: 'Mark as dealt with' } as Record<Reader, string>,
    undo: 'Undo', next: 'Next problem', not: 'Not a mistake', reason: 'Why not? (optional)', aside: 'Set it aside', cancel: 'Cancel',
    asideDone: 'You set this aside', asideRow: 'Set aside', putBack: 'Put it back', kept: 'Kept only on this device.',
    ladder: ['The claim', 'What it rests on', 'The problem'], noClaim: 'No main claim rests on this.', up: 'Show more', down: 'Show less', panel: 'About this problem',
  },
  minor: { title: 'Minor issues', text: "These don't weaken a main claim.", show: 'Show it on the page' },
  checked: { title: 'What we checked' }, unchecked: { title: "What we couldn't check" },
  settings: {
    title: 'Settings', on: 'On', off: 'Off',
    ai: ['Check claims with AI', "Sends selected sentences to an AI. Choosing Deep check also sends the paper’s text. The PDF and pictures stay here. Switch this off to keep Deep check off too."],
    look: ['Look up references and trials', 'Sends reference numbers (DOIs) and trial numbers to public databases.'],
    motion: ['Reduce motion', 'Keeps everything still.'], motionOptions: { device: 'Follow my device', on: 'On', off: 'Off' } as Record<string, string>,
    saved: 'Papers saved on this device', delete: 'Delete them all', noneSaved: 'None',
    decides: 'How Errata decides', decidesText: [
      ['Proven', 'The mistake can be shown with arithmetic from the paper itself, or with an exact match in an official record. No normal way of rounding explains it.'],
      ['Likely', 'The evidence points to a problem, but there could be an ordinary reason for it.'],
      ['Ask an expert', 'It depends on judgement, or on what is usual in that subject.'],
    ],
    limits: 'Tables can be misread, and some papers explain things in a separate file we never see. "Doesn\'t hold" means this paper doesn\'t show the claim. The claim may still be true.',
    about: 'About', aboutText: `${NAME} checks psychology and clinical papers for mistakes. It's free, and it can be wrong.`,
  },
  report: { back: 'Back to the results', print: 'Print or save as PDF', blocked: "This preview window can't print. It will on the finished site.", heading: 'Problems to look at', made: (d: string, p: string, v: string) => `Checked on ${d}. ${p}. ${NAME} version ${v}.`, page: 'page', stands: 'Does the main claim still stand?', innocent: 'A simple explanation?', fixed: 'Marked as fixed', asideNote: (n: number) => `${plural(n, 'problem')} set aside by the reader and left out.` },
  missing: { title: "This page doesn't exist", text: 'The link may be old, or mistyped.', go: 'Go to the home page' },
standing: {
    corrected: (t: string) => `Corrected, it can still say that ${t}.`, broken: (t: string, firm: boolean) => `The paper ${firm ? "doesn't" : 'may not'} show that ${t}.`, brokenQuote: (t: string, firm: boolean) => `This claim ${firm ? "isn't supported" : 'may not be supported'} by the paper: "${t}"`,
    others: (n: number) => (n === 1 ? "We didn't find a problem with its other main claim." : `We didn't find a problem with its other ${count(n).toLowerCase()} main claims.`), all: (n: number) => `We checked ${n === 1 ? 'its main claim' : `its ${count(n).toLowerCase()} main claims`} and found nothing that rules ${n === 1 ? 'it' : 'them'} out.`,
    soft: (n: number, all: number) => `${n === all ? (n === 1 ? 'Its main claim has' : 'Its main claims have') : n === 1 ? 'One of its main claims has' : `${count(n)} of its main claims have`} less support than it seems, or can't be settled from what the paper gives.`.replace('have less support than it seems', 'have less support than they seem to'), noneInNumbers: 'We found nothing in the numbers that changes what the paper says.',
    off: "We didn't work out the rest, because checking claims is switched off.", usedUp: "We couldn't work out the rest, because today's free checks of this kind are used up.", failed: "We couldn't work out the rest this time.",
  },
  used: { title: "Today's free checks of this kind are used up", text: (t: string) => `The number checks still work, and the rest will be back at ${t}.` },
  opening: 'Opening the paper',
})
