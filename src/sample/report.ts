/* PART A ONLY. The sample's results, written by hand. Part B removes this and runs the real checks. */
import type { Finding, Report } from '../findings/types'
import { REF_COUNT } from './paper'
import { smart } from '../copy/smart'
export const SAMPLE_ID = 'sample'
const findings: Finding[] = smart([
  {
    id: 'share', label: 'proven', serious: true, affects: 'claim', name: 'How many people improved',
    headline: { they: 'The paper says 60%. Its own table says 50%.', you: 'You wrote 60%. Your own table says 50%.' },
    marks: ['abs60', 'con60'], evidence: ['t90', 't45'], evidenceName: 'Table 2',
    working: [{ t: '45', kind: 'num', from: 't45' }, { t: '÷', kind: 'op' }, { t: '90', kind: 'num', from: 't90' }, { t: '=', kind: 'op' }, { t: '0.50', kind: 'ans' }],
    explain: 'Table 2 has 45 people improving out of 90. Neither group reaches 60% either: daily sessions come to 53% and weekly sessions to 47%.',
    verdict: { claim: 'c1', value: 'no', firm: true, why: "The paper supports 50%, not 60%. That people improved at all is a separate point, and there was no untreated group to compare them with." },
    innocent: "60% could describe a smaller group or a different date. The paper doesn't mention one.",
    action: { they: 'Change 60% to 50% in the abstract and the conclusion.', ask: 'Ask which people the 60% describes, and whether it should be 50%.' },
    correction: '50%', chain: { number: 't45', result: 't90', numberText: '45 improved', resultText: 'Table 2: 45 of 90 people improved' },
    quotes: [{ anchor: 'abs60', page: 1, where: 'Abstract', text: 'After twelve weeks, 60% of patients improved' }, { anchor: 't45', page: 3, where: 'Table 2', text: 'Total, 90, 45' }, { anchor: 'con60', page: 4, where: 'Conclusion', text: '60% of patients improved over twelve weeks' }],
  },
  {
    id: 'pvalue', label: 'proven', serious: true, affects: 'result', name: 'Daily against weekly sessions',
    headline: { they: 'The paper says p = .03. Its own test gives .075.', you: 'You wrote p = .03. Your own test gives .075.' },
    marks: ['p03'], evidence: ['t180', 'ci'], evidenceName: 'Table 3',
    working: [{ t: 't(88) = 1.80', kind: 'num', from: 't180' }, { t: 'gives', kind: 'op' }, { t: 'p = .075', kind: 'ans' }],
    explain: 'A p-value says how surprising a result would be if nothing were really going on. This paper counts anything below .05, and .075 is above it. The 95% interval in Table 3 includes zero, which agrees.',
    verdict: { claim: 'c2', value: 'no', firm: true, why: "With p = .075, this trial doesn't show that daily sessions work better than weekly ones. They may still be better, but nothing else in this paper supports it." },
    innocent: "A one-sided test would give .038, which rounds to .04, so it doesn't match either. The paper doesn't mention one.",
    action: { they: 'Check the test output. If t(88) = 1.80 is right, correct the p-value and reword the conclusion.', ask: 'Ask for the test output, and whether the conclusion still holds with p = .075.' },
    correction: '.075', replaces: ['v03'], chain: { number: 'p03', result: 'fell', numberText: 'p = .03, which should be .075', resultText: 'Symptoms fell more with daily sessions' },
    quotes: [{ anchor: 'res', page: 3, where: 'Results', text: 'Symptoms fell more with daily sessions, t(88) = 1.80, p = .03' }, { anchor: 'ci', page: 3, where: 'Table 3', text: '−0.24 to 4.84' }],
  },
  {
    id: 'people', label: 'likely', serious: true, affects: 'trust', name: 'Four people go missing',
    headline: '94 people joined. Only 90 were counted.',
    marks: ['n94'], evidence: ['t90'], evidenceName: 'Table 2',
    working: [{ t: '94', kind: 'num', from: 'n94' }, { t: '−', kind: 'op' }, { t: '90', kind: 'num', from: 't90' }, { t: '=', kind: 'op' }, { t: '4', kind: 'ans' }],
    explain: "The paper doesn't say what happened to the other four, or which groups they were in.",
    verdict: { claim: 'c1', value: 'weaker', firm: false, why: 'The overall rate barely moves. If all four had improved it would be 52%, and if none had it would be 48%.' },
    innocent: "People often leave a trial or miss the last visit. That would be ordinary, but the paper doesn't say so.",
    action: { they: 'Say how many people left each group, and why.', ask: 'Ask how many people left each group, and why.' },
    correction: null, chain: { number: 'n94', result: 't90', numberText: '94 joined', resultText: 'Table 2: 45 of 90 people improved' },
    quotes: [{ anchor: 'm94', page: 2, where: 'Methods', text: '94 patients were enrolled at three clinics' }, { anchor: 't90', page: 3, where: 'Table 2', text: 'Total, 90, 45' }],
  },
  {
    id: 'six', label: 'expert', serious: true, affects: 'trust', name: 'Six comparisons, one cut-off', needs: 'claims',
    headline: 'Six outcomes were compared, with no mention of a correction.',
    marks: ['six'], evidence: ['cut'], evidenceName: 'Methods',
    explain: 'The more things you compare, the more likely it is that one looks different by chance. Many papers use a stricter cut-off to allow for that.',
    verdict: { claim: 'c2', value: 'weaker', firm: false, why: 'A stricter cut-off for six tests would make the comparison between daily and weekly sessions less certain still.' },
    innocent: "The paper names one main outcome, and some fields don't expect a correction in that case.",
    action: { they: 'Say whether the cut-off was adjusted for six comparisons, and why.', ask: 'Ask whether the cut-off was adjusted for six comparisons, and why.' },
    correction: null, chain: { number: 'six', result: 'p03', numberText: 'Six outcomes were compared', resultText: 'Symptoms fell more with daily sessions' },
    quotes: [{ anchor: 'six', page: 2, where: 'Methods', text: 'Six outcomes were compared' }, { anchor: 'cut', page: 2, where: 'Methods', text: 'p below .05' }],
  },
  {
    id: 'pilot', label: 'proven', serious: false, affects: 'minor', name: 'Average rating in the pilot study',
    headline: "Twenty whole-number ratings can't average 3.47.",
    marks: ['n347'], evidence: ['n20'], evidenceName: 'Methods',
    working: [{ t: '3.47', kind: 'num', from: 'n347' }, { t: '×', kind: 'op' }, { t: '20', kind: 'num', from: 'n20' }, { t: '=', kind: 'op' }, { t: '69.4', kind: 'ans' }],
    explain: 'Whole numbers must add up to a whole number, and 69.4 is not one. The nearest averages that work are 3.45 and 3.50.',
    verdict: { claim: null, value: 'stands', firm: true, why: 'This affects only the pilot study. No main claim rests on it.' },
    innocent: 'If one person had skipped the question, 3.47 would be possible. The paper says that all twenty answered.',
    action: { they: 'Check the pilot ratings and correct the average.', ask: 'Ask the authors to check the pilot ratings.' },
    correction: null, chain: null,
    quotes: [{ anchor: 'm347', page: 2, where: 'Methods', text: 'a mean rating of 3.47' }, { anchor: 'n20', page: 2, where: 'Methods', text: 'twenty people' }],
  },
] as Finding[])
const sums = [
  ['The share who improved, against Table 2', 1], ['The p-value from t(88) = 1.80', 1], ['The number of people against the t-test', 1], ['The p-value against its interval', 1],
  ['Differences between groups in Table 3', 6], ['Differences against their intervals', 6], ['Totals in Table 2', 2], ['Average ratings in the pilot study', 2], ['People enrolled against people counted', 1], ['60% in the abstract against the conclusion', 1],
] as const
export const CALCS = sums.reduce((n, s) => n + s[1], 0)

export function sampleReport(o: { ai: boolean; lookups: boolean; claimsReady: boolean; numbers: number }): Report {
  const claims = o.ai && o.claimsReady
  return smart({
    paperId: SAMPLE_ID, fileName: 'daily-and-weekly-sessions.pdf', title: 'Daily and weekly sessions compared: a twelve-week trial', pages: 4, numbers: o.numbers, calculations: CALCS,
    findings: findings.filter(f => claims || !f.needs).map(f => claims || f.id !== 'pvalue' ? f : { ...f, affects: 'trust' as const }),
    claims: claims ? [
      { id: 'c1', anchor: 'c1', result: 't90', tag: 'Improvement', text: 'After twelve weeks, 60% of patients improved', resultText: 'Table 2: 45 of 90 people improved' },
      { id: 'c2', anchor: 'c2', result: 'res', tag: 'Daily or weekly', text: 'Daily sessions work better than weekly sessions', resultText: 'Symptoms fell more with daily sessions' },
      { id: 'c3', anchor: 'c3', result: 'att', tag: 'Attendance', text: 'Attendance was high in both groups', resultText: 'Patients attended 82% of daily and 85% of weekly sessions' },
    ] : [],
    overall: {
      broken: { c2: "The trial doesn't show that daily sessions work better than weekly ones.", c1: 'It can still say that about half of its patients improved.' },
      intact: { c2: "We didn't find a mistake that rules out the comparison between daily and weekly sessions.", c1: 'The share of patients who improved still stands.' },
      codeOnly: "The abstract's 60% should be 50%, and the p-value for daily against weekly sessions is .075, above the paper's own cut-off. We didn't work out the rest, because checking claims is switched off.",
    },
    checked: [
      { name: 'Numbers', summary: `${CALCS} calculations`, items: sums.map(([t, n]) => (n > 1 ? `${t} (${n})` : t)) },
      ...(claims ? [
        { name: 'Main claims', summary: '3 claims', items: ['The share of patients who improved', 'Daily sessions against weekly sessions', 'Attendance in both groups'] },
        { name: 'Study design', summary: '8 questions for a randomised trial', items: ['How people were assigned', 'Whether the assignment was hidden', 'Who knew the groups', 'Differences at the start', 'People who left', 'Whether people were counted in their original groups', 'The main outcome', 'How the number of people was chosen'] },
        { name: 'Missing information', summary: '7 things a trial should say', items: ['Funding', 'Conflicts of interest', 'Ethics approval', 'Where the data are', 'The reason for the number of people', 'Results for every outcome', 'Why people left'] },
      ] : []),
    ],
    unchecked: [
      ...(o.ai ? [] : [{ what: 'Main claims, study design and missing information', why: 'Checking claims with AI is switched off in settings.' }]),
      { what: 'Attendance', why: 'The paper gives 82% and 85%, but not the counts behind them.' },
      { what: `The ${REF_COUNT} references`, why: o.lookups ? "They're made up for this sample, so there are no records to look up." : 'Looking up references is switched off in settings.' },
      { what: 'The original plan for the trial', why: 'A made-up trial has no public record to compare it with.' },
    ],
  })
}
