import json, glob, sys, os
sys.path.insert(0, '/content/errata/deep')
import scan
ORDER = {'pooled result': 0, 'p-value': 1, 'odds ratio': 2, 'impossible mean': 3, 'percentage': 4,
         'interval': 5, 'table total': 6, 'groups vs total': 7, 'spread': 8, 'counts vs total': 9}
meta = {}
for l in open('/content/hunt.jsonl'):
    d = json.loads(l); meta[d['pmcid']] = d
rows = []
for p in sorted(glob.glob('/content/hunt/*.xml')):
    pid = os.path.basename(p)[:-4]
    if pid not in meta: continue
    try: r = scan.scan(p)
    except Exception: continue
    for x in r['found']:
        if x['check'] not in ORDER: continue
        gap = 0
        if x['check'] == 'percentage':
            import re
            n = [float(y) for y in re.findall(r'(\d+\.\d+)%', x['say'])]
            gap = abs(n[0] - n[1]) if len(n) > 1 else 0
            if gap < 4: continue
        rows.append((ORDER[x['check']], -gap, pid, meta[pid]['cited'], meta[pid]['title'][:66], x['check'], x['say'][:125]))
rows.sort()
print('RANKED', len(rows))
for r in rows[:30]:
    print(f'{r[2]} c{r[3]:<4} | {r[5]:<16} | {r[6]}')
    print(f'        {r[4]}')
