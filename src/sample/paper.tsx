/* The sample paper, set as a journal article. All of it is made up. */
import type { ComponentChildren } from 'preact'
import { memo } from '../app/memo'
export const PAGE = { w: 640, h: 828, left: 60, right: 580, gap: 10 }
const A = ({ id, children }: { id: string; children: ComponentChildren }) => <span data-a={id}>{children}</span>
const Foot = ({ n }: { n: number }) => <p class="pp-foot"><span>Sample paper, made up for Errata</span><span>{n}</span></p>

export const SamplePage = memo(({ n }: { n: number }) => {
  if (n === 1) return <section class="pp" aria-label="Page 1">
    <p class="pp-sample">This is a sample. The trial, the people and the results are all made up.</p>
    <h2 class="pp-title">Daily and weekly sessions compared: a twelve-week trial</h2>
    <p class="pp-by">Ada Marlow, Jonah Fenwick and Ruth Oseley</p>
    <div class="pp-abs">
      <h3>Abstract</h3>
      <p><b>Background.</b> Short daily sessions are often offered in place of one long weekly session, but the two have rarely been compared.</p>
      <p><b>Methods.</b> Adults with low mood were assigned at random to daily or weekly guided sessions.</p>
      <p><b>Results.</b> <A id="c1">After twelve weeks, <A id="abs60">60%</A> of patients improved</A>. Symptoms fell more with daily sessions.</p>
      <p><b>Conclusion.</b> <A id="c2">Daily sessions work better than weekly sessions for adults with low mood.</A></p>
    </div>
    <h3>1 Introduction</h3>
    <p>Guided sessions are a common first step for adults with low mood. Most clinics offer them once a week, because that is easiest to arrange (1, 2). Short daily contact may suit people who find a long session tiring (3). We know of no trial that has set the two side by side.</p>
    <Foot n={1} />
  </section>
  if (n === 2) return <section class="pp" aria-label="Page 2">
    <h3>2 Methods</h3>
    <p><b>Patients.</b> <A id="m94"><A id="n94">94</A> patients were enrolled at three clinics</A> and assigned to daily or weekly sessions, using a random list held by a colleague outside the study. We aimed for 90 patients, enough to detect a difference of 3.6 points with 80% power.</p>
    <p><b>Pilot study.</b> Before the trial, <A id="n20">twenty people</A> tried both formats. All of them rated each format in whole numbers from 1 to 5. Daily sessions had <A id="m347">a mean rating of <A id="n347">3.47</A></A>, and weekly sessions 3.10.</p>
    <p><b>Sessions.</b> Daily sessions lasted fifteen minutes and weekly sessions ninety. Both used the same workbook (4) and ran for twelve weeks.</p>
    <p><b>Outcomes.</b> The main outcome was the fall in symptom score at twelve weeks. <A id="six">Six outcomes were compared</A>: symptoms, sleep, energy, concentration, daily activity and quality of life. The staff who scored them did not know who was in which group.</p>
    <p><b>Analysis.</b> Groups were compared with t-tests, keeping patients in the group they were assigned to. We treated <A id="cut">p below .05</A> as significant. The clinics’ review board approved the study.</p>
    <table class="small tight"><caption><b>Table 1.</b> The groups at the start</caption>
      <thead><tr><th>Average</th><th>Daily</th><th>Weekly</th></tr></thead>
      <tbody><tr><td>Age in years</td><td>41.2</td><td>40.6</td></tr><tr><td>Symptom score</td><td>31.4</td><td>31.1</td></tr></tbody></table>
    <Foot n={2} />
  </section>
  if (n === 3) return <section class="pp" aria-label="Page 3">
    <h3>3 Results</h3>
    <p>The groups were alike at the start (Table 1). Table 2 shows how many patients improved by at least five points.</p>
    <table><caption><b>Table 2.</b> Patients who improved</caption>
      <thead><tr><th>Group</th><th>Patients</th><th>Improved</th></tr></thead>
      <tbody><tr><td>Daily sessions</td><td>45</td><td>24</td></tr><tr><td>Weekly sessions</td><td>45</td><td>21</td></tr>
        <tr class="sum"><td>Total</td><td><A id="t90">90</A></td><td><A id="t45">45</A></td></tr></tbody></table>
    <p><A id="res"><A id="fell">Symptoms fell more with daily sessions</A>, <A id="t180">t(88) = 1.80</A>, <A id="p03">p = <A id="v03">.03</A></A></A>, with a mean difference of 2.3 and a 95% interval from −0.24 to 4.84 (Table 3).</p>
    <table class="small"><caption><b>Table 3.</b> Average fall in score at twelve weeks</caption>
      <thead><tr><th>Outcome</th><th>Daily</th><th>Weekly</th><th>Difference</th><th>95% interval</th></tr></thead>
      <tbody>{TABLE3.map(([o, d, w, x, lo, hi], i) => <tr><td>{o}</td><td>{d}</td><td>{w}</td><td>{x}</td><td>{i ? `${lo} to ${hi}` : <A id="ci">{lo} to {hi}</A>}</td></tr>)}</tbody></table>
    <p><A id="att">Patients attended 82% of daily sessions and 85% of weekly sessions.</A></p>
    <Foot n={3} />
  </section>
  return <section class="pp" aria-label="Page 4">
    <h3>4 Discussion</h3>
    <p>Short daily sessions were as easy to run as weekly ones. <A id="c3">Attendance was high in both groups.</A> There was no untreated group, so we cannot say how many patients would have improved without any sessions.</p>
    <h3>5 Conclusion</h3>
    <p>In this trial, <A id="con60">60%</A> of patients improved over twelve weeks. Daily sessions work better than weekly sessions, and clinics should consider offering them.</p>
    <div class="pp-end">
      <p><b>Funding.</b> None. This study is made up. <b>Conflicts of interest.</b> None declared. <b>Data.</b> All of the data are in the tables. <b>Registration.</b> Made-up trials are not registered.</p>
      <h3>References</h3>
      <ol>{REFS.map(r => <li>{r}</li>)}</ol>
    </div>
    <Foot n={4} />
  </section>
})
export const TABLE3 = [
  ['Symptoms', '14.2', '11.9', '2.3', '−0.24', '4.84'], ['Sleep', '3.1', '2.6', '0.5', '−0.41', '1.41'], ['Energy', '2.8', '2.7', '0.1', '−0.77', '0.97'],
  ['Concentration', '2.2', '1.8', '0.4', '−0.38', '1.18'], ['Daily activity', '4.0', '3.3', '0.7', '−0.52', '1.92'], ['Quality of life', '5.6', '4.9', '0.7', '−1.10', '2.50'],
] as const
const REFS = [
  'Marlow A. Weekly sessions in a made-up clinic. J Invented Trials. 2019;4:11–19.', 'Fenwick J, Marlow A. How clinics plan their week. J Invented Trials. 2020;5:40–52.',
  'Oseley R. Short contact, often. Imaginary Med. 2021;12:101–9.', 'Harrow V. A workbook for low mood. Harrow Vale: Sample Press; 2018.',
  'Tallis P, Wren E. Scoring symptoms over time. Imaginary Med. 2017;8:77–85.', 'Wren E. What counts as improving? J Invented Trials. 2022;7:3–12.',
  'Oseley R, Tallis P. Keeping people in long trials. Imaginary Med. 2020;11:210–18.', 'Quill D. Ninety minutes is a long time. J Invented Trials. 2016;1:1–6.',
]
/** Counts the numbers printed on a set of pages, cell by cell. */
export function countNumbers(root: Element): number {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let t = ''; while (w.nextNode()) t += ' ' + w.currentNode.textContent
  return (t.match(/−?\d+(?:[.,]\d+)*|\.\d+/g) ?? []).length
}
export const REF_COUNT = REFS.length
