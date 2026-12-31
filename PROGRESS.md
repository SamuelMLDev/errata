# Where things stand: version 2.8
Testing is finished on the branch stronger-checks. The figures are at the top of TESTING.md. Waiting only for the owner to say yes to going live.
- Parts A, B, C, E and the false-alarm rules are built. Weak rules are off in src/checks/settings.ts.
- Part D, Deep check, works but was wrong too often, so it is off (DEEP in src/config.ts).
- Each push to a branch now makes a private preview. Its address appears on the pull request. The settings are under "previews" in wrangler.jsonc.
- After going live: check the sample, one real PDF, Settings, reopening a saved paper, and a phone-sized screen.

# Earlier notes

Candidate 2.5. Release on hold. Keep main unchanged. The figures, earlier failures and commands are in TESTING.md. Checkpoints below are historical.

- A. Independent layout and stream readings, conflict veto, single-reading limit and prose comparisons implemented. Complex tables remain unreliable. Missed coverage and all-usable accuracy.
- B. Matching by wording, units, row names and context. All three eLife pages flagged and the cattle regression passed. Incomplete for paraphrases, complex layouts and references. Pointer alerts off.
- C. Possibility, spread, group and diagnostic checks added with applicability guards. Limited real examples. Planted totals are a particular weakness.
- D. Named jobs, evidence review, local persistence, progress, Stop, quota handling and privacy wording added. Browser controls passed using substitutes. Real provider tests outstanding.
- E. Local late chart and letter checks have synthetic tests. Picture similarity off after failed validation.
- Shared evidence checks cover quotes, full-text exclusions, independent readings and review. Service-dependent rules and rare alerts still lack precision evidence. Five rules off.
- Passed 51 units, typecheck, build, nine Chromium cases, six publisher regressions. Slower than the requested three seconds. No new paid service. No live release or production smoke checks.
- Resume with an authorized free Workers AI binding and available allowance. Verify both jobs and the clean set, review each response, keep measuring on fresh publisher files, resolve quality and timing gaps, then revisit the release checklist. After release check sample, real PDF, Deep check, Stop, Settings, reopen and phone width.

# Stronger checks
Branch stronger-checks, base 960d77e. Do not merge until the release checks in TESTING.md pass.
Baseline on Windows with Node 24.19.0: npm ci installed 90 packages, npm test passed 19/19, typecheck passed. Build reached the final cp command, missing from cmd.exe, then passed with Git usr/bin on PATH. Port 4399 gave EACCES even outside sandbox. Installed Chromium and ran the same five browser cases on 32062, all passed.
Next: independent table and prose readings, comparisons, statistical checks, optional Deep check, then local figures. Keep the sample unchanged. Use PMC publisher files and eLife v2 before correction. Wrangler not signed in, no paid services.

Checkpoint 2. Publisher PDF/XML pairs outside git, including the three eLife v2 papers, the cattle paper, 312 earlier PMC, 259 unseen PMC and a separate PLOS notice set. Frozen IDs in tests/benchmark.json. Implemented second reading, comparisons, possibility tests and shared screen. Initial 200-page test flagged page numbers, now excluded. Check false alarms on dev before opening held. Next add Deep check and late figures, measure everything, review flags, update docs.
Checkpoint 3. Section and defence jobs, price guard, Deep check controls and on-device storage added. Dev review found false missing pointers, time periods and medians treated as means. Disabled pointer and restricted the latter two. Live route returned HTTP 400 for section as expected on v1.8. Next implement figures and complete evaluation.

Checkpoint 4. Local image and chart code runs only after first results. 9 browser cases passed with stub replies. Disabled unsupported pointers and image matches and inferred percentages after review. Dev, held and new June data in ../corpus, ordinary live usage 24.725 across 30 February papers. New job rejected on old live deployment. Next run final tests and review release evidence. No main push until tested.

Checkpoint 5. Code run covered 831 unique papers and 53,571 calculations. Reviewed all 23 Proven items. Ran the eLife/cattle tests and the two new PLOS regressions. Confirmed one original control has an erratum, substituted the next unflagged paper in the code-only control analysis. Two trial omission rules also disabled. No further live AI calls to conserve the allowance. See TESTING.md for the release decision.
