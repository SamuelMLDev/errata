# Errata progress
Part A, the interface: finished, waiting for approval. Preview is built with `npm run preview-page` (one page, in preview/).
Hand-written results live only in src/sample/report.ts; the timed play-through only in src/app/Checking.tsx and the claimsReady timer in Results.tsx.

Part B, not started. Needs clear approval first.
1. Number checks with no AI: PDF reading, tables, positions, round 1. Swap SamplePage for real pages; anchors keep the same shape (findings/types.ts).
2. AI rounds. 3. Lookups. 4. Finishing. 5. Testing. 6. Online.
Settled: papers are kept in localStorage for now and move to IndexedDB in stage 1. Print is blocked inside the preview window only.
