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
