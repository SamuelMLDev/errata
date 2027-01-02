"""Prints the part of a cited source that bears on a claim. python ask.py <src.json.gz> <queries.json>
queries.json: [[paper, ref_number, "regex", chars], ...]  Free; no model involved."""
import sys, json, gzip, re
R = json.load(gzip.open(sys.argv[1], 'rt')); Q = json.load(open(sys.argv[2]))
by = {(x['p'], x['n']): x for x in R}
for q in Q:
    p, n, pat = q[0], q[1], q[2]; w = q[3] if len(q) > 3 else 300
    x = by.get((p, n))
    if not x: print(f'\n## {p} ref {n}: NOT IN LIST'); continue
    t = re.sub(r'\s+', ' ', (x['body'] or '') + ' \n ' + (x['abstract'] or ''))
    print(f'\n## {p} ref {n} [{x["kind"]}] {(x.get("title") or x["text"])[:95]}')
    if x['kind'] == 'none': continue
    hits = [m for m in re.finditer(pat, t, re.I)][:3]
    if not hits: print('   (no match for', pat, ') len', len(t)); continue
    for m in hits: print('   ...', t[max(0, m.start() - w // 2):m.start() + w].strip(), '...')
