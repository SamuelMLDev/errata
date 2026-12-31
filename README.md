# Errata

Drop in a research paper as a PDF. Errata marks mistakes on the page, shows the working, and says whether the main claims still stand.

https://errata.soledun89.workers.dev

State of the build: PROGRESS.md. How often it is right: TESTING.md.

Retraction data: the Retraction Watch database, published by Crossref.

## Stronger checks

This branch is a release candidate. It adds a second reading of numbers, comparisons across sections and tables, statistical checks and optional Deep check. A separate background pass looks for readable chart geometry and panel letters. Picture similarity is experimental and switched off. The sample uses stored responses.

The PDF, its pages and pictures stay on the device. Checking claims sends selected text to the existing AI route. Pressing Deep check sends the paper’s text in bounded parts. Long papers may be checked in part. Reference and trial checks have their own switch and send identifiers only. Results are saved locally and can be deleted in Settings.

Use Node 24, npm and the locked dependencies. Run npm ci, npm test, npm run typecheck, npm run build and npm run e2e. The last command needs Playwright Chromium. Browser tests intercept requests. Read TESTING.md before using the live allowance.

Rule switches and measurements are in src/checks/settings.ts. Common evidence checks are in src/checks/gate.ts. New wording for AI jobs needs a new PROMPTS value. Change VERSION whenever a check changes. Keep public test papers outside the repository.
