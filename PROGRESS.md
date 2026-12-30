# Errata progress
Live: https://errata.soledun89.workers.dev (a push to `main` puts it online in about a minute).

Finished: Part A (approved), and Part B stages 1 to 6. Results of testing: TESTING.md.
Next: message 3. Run the user's papers through the live site, read them separately, compare, fix, run every test again, report.

- `npm test` unit tests, `npm run e2e` full run-throughs, `npm run build`.
- Every visible word is in `src/copy/`. The site's name and version are in `src/config.ts`. Raise the version whenever a check changes.
- The AI model is named once, in `wrangler.jsonc`. The one in the brief was withdrawn in November 2026.
- `scripts/retracted.py` makes the list of retracted papers from the Retraction Watch database, published by Crossref (https://gitlab.com/crossref/retraction-watch-data).
- Optional: a contact address for Crossref, as the variable CONTACT_EMAIL in Cloudflare. Everything works without it.
