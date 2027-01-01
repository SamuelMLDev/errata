# Stronger checks: final testing, version 2.8

This finishes the record below, which was written before Deep check could be tried with the real AI. Where the two differ, this part is right.

## Deep check with the real AI: switched off
- It was run on a private preview of the branch. At first it stopped early on 6 of 7 files, because one badly formed answer out of eight threw away the whole paper. That is fixed. A bad answer is now dropped by itself.
- 10 real papers were then read in full. It raised nothing at all. The AI answered "no" or "can't tell" to almost every question.
- The questions were rewritten in plainer words and 11 papers were read (the same 10 and one more). It raised 4 problems, all marked serious. Read by hand, 3 were wrong and 1 was fair (many tests with no correction, PMC7313005).
- It used 162 units per paper on average, 218 at most, and took 10 to 36 seconds. That would allow about 60 a day.
- The bar is 9 in 10. So the button is hidden, nothing extra is sent, and the wording on what is sent is back to a few sentences. The code is kept and can be tried with VITE_DEEP=1.
- A file containing fake instructions to the AI raised nothing false in either run.

## Code checks on 2,617 papers used before this branch existed
These papers had not been used by the people who wrote the new checks. The first run over 1,325 of them showed false alarms that the 831 papers below had not:
- "Two descriptions of one result", shown as serious, was wrong in 8 of 9 flags. It compared web links under figures, equation numbers, coordinates and notes under graphs.
- "A caption differs from the text" was wrong in all 7 flags.
- Text compared with single table values was wrong in all 6 flags. This one is now off.
- Limits (such as a p-value above 1) was wrong in 8 of 10 flags, mostly powers of ten and minus signs.
- Totals was wrong in 2 of 3 flags, from a shifted column. Shares that no whole count can give was wrong in 3 of 4 flags, from rounding.
All were tightened and every paper was run again. What was left was read:
- Contradictions, 2 flags: 1 real (eLife 75374, 24 or 22 variants) and 1 that was two different figures, since fixed.
- Captions, 5 flags: 1 real (eLife 67029). The other 4 compared mutant and normal mice shown in one panel, since fixed.
- Results outside their own range, shares and totals: no clear false alarms seen. Where a lost minus sign explains it, it is now minor.
- P-values: 45 of the serious ones were picked at random. About 42 are real mismatches. The other 3 fit a one-sided test, so those are now minor.
The totals for this run: 669 PMC papers and 1,948 eLife papers, about 97,000 calculations. The eLife ones were laid out again from the publisher's text.
The rules were changed after reading these papers, so they no longer count as unseen.

## Still short of the aims
- Table cells read: 56.9% by the strict measure, 77% by the older one. The aim was 90%.
- Known mistakes visible in the paper: 2 of 25. The aim was 7 in 10. Many of them are in pictures.
- Planted mistakes caught: 50 of 63. The aim was 9 in 10.
- eLife 11614 is found in the publisher's own PDF (see below), but not in the re-laid copy used here.

## Speed and tests
- The 13-page paper at a quarter of normal processor speed: 1.75 to 1.88 seconds, against 1.61 to 1.77 for the version before, on the same machine. The aim was under 3. The slower times below come from a slower computer.
- 52 unit tests, type checks and the build pass. 6 browser tests pass on the real build, and 9 with Deep check switched on.

---

# Earlier record for this branch

**Release held.** No production deployment. The live site rejects the new jobs, and the local Cloudflare CLI has no signed-in account. The real Deep check has not run. The earlier testing record follows below.

## Papers and separation

The 831 distinct publisher PDF/XML pairs in tests/benchmark.json comprise 312 previously used development papers, four regressions, 259 February papers, 224 June papers and 32 PLOS ONE papers with official notices. The last three sets contain 515 PMC IDs absent from tests/papers.json. The named regressions count separately.

February and June searches used English open-access papers with PDFs, randomized or cohort in the title or abstract, excluding published errata and eLife. Of the first 260 and 225 distinct candidate IDs respectively, 259 and 224 pairs downloaded. February was opened after the initial rules were written. Errors from that set informed revisions. June was kept separate until table safeguards were tightened. Both have since been inspected. PLOS papers were selected by notice content from a search of 1,000 notices. This set is heavy on pictures.

## Reading tables

| Measurement | Correct | Unread | Wrong |
| --- | ---: | ---: | ---: |
| June, strict grid | 20,199 (56.9%) | 14,149 (39.9%) | 1,132 (3.2%) |
| June, two readings agree | 6,384 | 29,071 excluded | 25 |
| February, earlier grid and reader | 17,938 | 13,832 | 1,395 |
| Development, earlier grid and reader | 25,995 | 16,525 | 1,750 |

The June denominator was 35,480 numeric cells after the first column. Of the unread cells, 915 had conflicting readings. The error rate among double readings was 25/6,409 (0.39%). Across all proposed readings, including single readings allowed for weaker results, it was 1,132/21,331 (5.31%). **The 90% coverage goal and the 0.5% error goal for all usable cells were missed.** Earlier double readings were wrong in 325/15,620 development cells and 311/10,035 February cells. The stricter method requires repeated alignment and complete rows, withholding many more cells.

The strict evaluator expands publisher spans, treats a leading merged row name as one column and removes entirely empty layout columns. It binds a row once within a numbered table by row name or at least two matching entries covering two thirds of numeric targets. It then scores the same column, including gaps. Split names can be missed and repeated row names can be ambiguous. The earlier evaluator was revised after inspecting XML spans, so the first two runs are diagnostic only.

Using the older text-match measure, the historical table scores were 74.0% and 77.4%. February gave 23,544/30,468 (77.27%) and June 24,372/31,590 (77.15%). Prose gave 33,172/36,819 (90.09%) and 28,455/31,399 (90.62%), against 93.6% and 89.9% historically. Different papers prevent a direct improvement claim.

## Code and false alarms

The five recorded batches produced 53,571 counted checks in 831 papers, including matching attempts. All 23 Proven items were read against the paper, with no false arithmetic identified. They comprise 18 shares, three intervals and two p-values, with 12 development, five February, four June and two PLOS. This is a smaller sample than the historical 149. Tests/audit-results.json records the rule, strength, seriousness, ID and pages for each nonempty report. It contains no paper text. The counts include trial omission candidates and two trailing-zero shares later suppressed. The full audit was not repeated after those final suppressions.

Per-rule counts are in src/checks/settings.ts. Null means unknown. A rule that never fired gives no evidence about precision. A matching calculation establishes a discrepancy in print, not which value the author intended. Absence checks use a separate keyword search of publisher XML excluding references and review of near matches. They cannot guarantee absence. One conflicts result was uncertain. Few rules produced 20 examples. Service-dependent rules still lack per-rule precision estimates. The retraction figures refer to earlier live tests.

Initial failures included 39 spurious page-number comparisons on the long fixture, five medians treated as means, totals computed from rates, an incorrectly read minus sign and two false serious coefficient warnings in PMC11033981. Later checks removed an apparent duplicate text layer in PMC11202969 and a regression coefficient treated as a correlation in PMC6858468. Two percentages in PMC6877935 were consistent with rounding to a whole percent then appending a zero, so that table case now stays silent.

| Switched off | Reason |
| --- | --- |
| Missing table or figure reference | 19 development alerts included missed captions and separate material. |
| Percentages with a guessed total | Rows can have different denominators. No reliable confirmation count. |
| Repeated pictures | One unconfirmed flag across 62 papers after tightening, on different figures than the notice. An earlier alert also paired unrelated panels. |
| Missing trial registration | Five candidates included a response letter and a methods paper. |
| Missing reason for sample size | Three candidates included follow-up work on an earlier trial. |

## Planted and documented errors

Changing one value in a source run before both readings produced 50 detections in 63 trials (79.4%). Text 27/29, abstract 10/10, table 7/8, total 4/14, caption 2/2. This was below 90%. The base reports had no non-omission alerts and the source arithmetic was checked. This does not certify entire papers as sound. Uniquely locatable edits only were applied. A new mark had to be near the edited number.

On the first PLOS pass, **0/32** matched the official issue. The 25 notices in tests/visible.json identify within-paper comparisons, including switched, duplicated or overlapping images. The remaining seven are not counted as established visible targets. This classification is retrospective. Some visual comparisons require specialist judgement. On that subset, **0/25 initially and 2/25 after revising the rules** (8%, goal 70%). These two are regression successes, not independent validation. PMC7437471 repeats rows of Table 2 on pages 10 and 11. PMC7217462 has two interval discrepancies on pages 1 and 9 against Table 3 on page 10. Two recalculated p-values in PMC6863527 were unrelated to its correction and earned no credit. Tests/notices.json maps papers to notice IDs.

All three previous eLife misses now prompt a review on the original v2 PDFs. The 11614 total says 24 versus 22 in Table 2. In 67029 the description of mice differs from Figure 4i. In 05462 the abstract says over 30% while the results include 11% for a strain. The latter is a question for an expert, not a reconstruction of the notice’s corrected 10–30% range. Notices are 61021, 110283 and 15743 respectively. The cattle trial PMC7067438 has no missing ethics alert. The six regression assertions passed. The earlier 31 corrected papers as a whole were not rerun.

## Ordinary and Deep checks

The first 30 February papers ran through the ordinary client against existing production AI jobs. No serious item remained after review. Europe PMC records subsequently identified two errata for PMC11067700. Substituting the next paper, PMC11168825, gave a 30-paper comparison set with no linked erratum or retraction in the records checked. Code alone raised one serious item, a real AUC discrepancy in PMC10881781 (0.75 versus 0.77–0.83), hence 0 false serious items in 30 papers. The ordinary live AI run covers 29 of those 30 controls. The replacement and Deep check have not been tested with live AI.

The ordinary run used 741.75 units in 30 papers, mean 24.725 and maximum 39.3935. The shared daily 10,000 units would cover about 404 ordinary checks at that mean if used for nothing else. The per-paper readings are in tests/ordinary-usage.json. The existing production route returned HTTP 400 for the new section job. Zero actual Deep checks completed. Cost, accuracy, 30-paper reading and live hostile-text behaviour remain unmeasured. No additional AI calls were made after the request to conserve credits.

[Cloudflare’s free allowance and model prices](https://developers.cloudflare.com/workers-ai/platform/pricing/) give 5,500 input and 36,400 output units per million tokens for @cf/zai-org/glm-4.7-flash. The client reserves an upper estimate from UTF-8 bytes, template overhead and output limit before requesting work, then uses reported usage. It stops before the next reservation would exceed 250. At 250 each, 40 Deep checks alone would fit. This is arithmetic, not measured capacity. An ordinary check consumes part of that same allowance. No paid plan or new runtime dependency was added.

## Browser and timing

Baseline on Windows and Node 24.19.0 passed 19 unit tests and type checking. Build initially lacked cp and passed with Git utilities on PATH. The original fixed port failed with EACCES. All five original browser tests passed on an alternate port. The build now copies files through Node and preview uses a system-assigned port.

The branch passes 51 unit tests, type checking, build and nine browser tests. Tests cover malformed requests, fabricated citations, hostile text, summaries, figure geometry and a budget-limited long paper. The four Deep browser cases use intercepted replies. One rerun exposed a race between setting up saved preferences and loading the page. Tests now set preferences before app code runs.

The 13-page test uses PMC7308593, throttled four times in headless Chromium with both online switches off. It measures file selection through visible results. Historical 1.7 seconds was on other hardware. On this host the base commit took 5.784, 2.797 and 3.084 seconds. Initial branch runs took 6.648, 4.344 and 3.993 seconds. Removing the preview text layer gave 6.313, 3.862 and 4.160 seconds. Reading one page ahead gave 5.176, 3.560 and 3.052 seconds. Final runs with preferences set before loading took **4.280, 3.243 and 3.499 seconds**. The under-three-second goal was missed. A physical two-core, 4 GB machine and production smoke tests remain unverified.

## Reproduction

Use Node 24 and Python 3 with requests installed. Run from the repository root. Set CORPUS to a directory outside the repository or use the default ../corpus. The replay uses the public PMC open-data store and eLife’s XML repository and PDF CDN. Public files can change or disappear.

    npm ci
    npx playwright install chromium
    npm test
    npm run typecheck
    npm run build
    npm run e2e
    python tests/tools/download.py replay
    python tests/tools/truth.py
    node --import tsx tests/tools/accuracy.ts june 224
    node --import tsx tests/tools/cells.ts june
    node --import tsx tests/tools/audit.ts dev
    node --import tsx tests/tools/audit.ts held
    node --import tsx tests/tools/audit.ts june
    node --import tsx tests/tools/audit.ts known
    node --import tsx tests/tools/audit.ts regression
    python tests/tools/omissions.py
    node --import tsx tests/tools/audit.ts review PMC7437471 PMC7217462
    node --import tsx tests/tools/regression.ts
    node --import tsx tests/tools/mutations.ts
    node --import tsx tests/tools/figures.ts --panels
    node tests/e2e/speed.mjs

Review mode is for public test papers only. The figure tool enables the disabled rule in the test process only. Earlier tools also read CORPUS. To test live jobs without publishing, use a signed-in free Workers account and run npx wrangler dev on port 8787 after the build. In another terminal set LOCAL_AI=1 and run node --import tsx tests/tools/usage.ts deep --clean --review or replace deep with ordinary. These calls use the shared allowance. Stop on any provider error. Review the indicated pages against each public PDF. Do not send private papers to the test harness.

---

# Earlier release record

# How often is Errata right?

Real figures from testing in December 2026, good and bad. The papers are listed in `tests/papers.json`.

## Where the papers came from
- 669 open-access medical papers, as the publishers' own PDFs (PMC, through a public collection on GitHub).
- 1,948 eLife papers. Only the publisher's text files could be reached from the place Errata was built, so these were laid out again as PDFs before being checked. The words, numbers and tables are the publisher's. The page layout is not.
- Official notices: eLife's own correction and retraction notices, and the Retraction Watch database.

## Number checks
- 2,617 papers, about 48,900 calculations, 149 mistakes called "Proven". Each was read by hand against the paper's own words. After the fixes below, all 149 are real mismatches.
- It was not like that at first. Each new batch of papers brought a few false "Proven" results, from things such as one-sided tests, corrected p-values, and counts and percentages in separate rows. Each was fixed and every batch was run again. The last batch of 176 papers not seen before still had 2 or 3 false ones out of 22, since fixed. So a paper laid out in a new way can still catch it out.
- 400 made-up test results in one and two columns: 400 and 398 read, 118 planted mistakes, 115 and 114 caught, no false alarms. Those missed were less than 15% out and on the same side of the cut-off, which is left out on purpose.
- Mistakes planted in real papers: 51 of 54 percentages, 48 of 52 counts, 91 of 105 results outside their interval. Some planted changes do not make a real contradiction.

## Reading (compared with the publishers' own text, 166 papers)
- Numbers in running text: 14,137 of 15,111 (93.6%), and 13,594 of 15,119 (89.9%) in papers kept aside. A number counts only if the words before it match too.
- Numbers in table cells: 8,386 of 11,329 (74.0%) and 10,048 of 12,987 (77.4%). Most misses are cells split over lines or tables not found. They are left unread, and not read wrongly.
- References: 34,398 of 36,234 found (95%).

## Missing information
- Checked late, after a live run told a cattle trial that it had no ethics approval when it did. The same fault turned up reviews and guides taken for trials, and then told that they lacked a sample size.
- After the fix, 652 real papers gave 201 results saying that something is missing: 78 funding, 63 data, 55 conflicts of interest, 5 ethics. A second, separate search of each PDF's raw text for funding, data and conflicts found one that was wrong, a spelling mistake in the paper's own heading, since fixed. The 5 on ethics were checked by eye. No firm wording is used for these. They are always "Likely" and minor.

## Retracted references
- 21 real papers that cite work with an official retraction or warning: all 21 were spotted by the list. 15 of them were run on the live site, and all 15 gave the right result after fixes. The other 6 were not run live, because of their file size.

## Papers with an official correction or retraction (31), on the live site
- 14 papers with no known errors: no false serious problems. One serious problem was raised and it is real (eLife 51593, F(1,120.33) = 5.52 printed as p < 0.001 gives p = .02).
- Of the 31 corrected or retracted papers, Errata raised a serious problem in 1. That problem is real, but it is not the one in the notice.
- So it found none of the mistakes that the notices describe. Most of them could be found only with the authors' data, code or images. At least three could be seen in the paper itself (eLife 11614, a table total; 05462, an abstract that disagrees with the text; 67029, a mismatch between the text and a figure legend), and Errata missed them.
- The marks set for this part (worst known mistake first in most papers, verdict matching the notice in 8 of 10) are therefore not met on this set, and can't be claimed. It never said firmly that a claim "doesn't hold" when it did.

## Not measured
- A side-by-side comparison with an ordinary chatbot.
- Firefox. Chrome and WebKit, the engine in Safari, were tested.

## Speed, accessibility and cost
- With the processor slowed four times: results for a 13-page paper in 1.7 seconds, and a usual 60 frames a second while scrolling. On a real 2-core, 4 GB laptop: first screen in 1.4 seconds, or 4 to 8 when the laptop was busy with other things, choosing a problem in 14 to 77 ms. Real papers mostly took 4 to 12 seconds, and now and then 40 to 114 when the free AI service was slow.
- First load: 48 KB of code and styles.
- No accessibility faults found by axe on the first page, results, settings and error pages, on laptop and phone sizes. Works at 200% zoom and at 320 pixels wide.
- The first 69 live checks used 23 units of the free daily allowance each on average, 45 at most. The allowance is 10,000 a day: about 400 papers, and at least 220.

## Bulk run, January 2027

The number checks ran over 2,000 published papers in one go (`tests/tools/bulk.ts`), with no service involved. They covered 103,624 calculations in 26 minutes. 136 papers were flagged at first. Reading the quoted passages showed repeating misreadings: section numbers compared as results, a standard error or a count taken for the estimate, one-sided tests, effect sizes that aren't partial, and jumbled table cells. `src/checks/doubt.ts` now drops these, which left 90 papers flagged. A separate set of 671 papers gave the same group counts before and after. Only the quoted passages were read, not the full papers, and the smaller findings were not all confirmed, so this is not an accuracy figure.
