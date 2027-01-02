"""Reads every cited source that is free: full text from PMC, else a free PDF, else the abstract. python getsrc.py <sources.json> <out.json.gz> Free lookups only."""
import sys, json, gzip, re, io, requests, concurrent.futures as cf
import run100 as r, cite
S = json.load(open(sys.argv[1])); H = {'User-Agent': 'Mozilla/5.0 (research check)'}
def pdf(u):
    try:
        x = requests.get(u, headers=H, timeout=40)
        if x.ok and x.content.lstrip()[:5] == b'%PDF-':
            import fitz; return '\f'.join(p.get_text('text', sort=True) for p in fitz.open(stream=x.content))
    except Exception: pass
def one(a):
    p, x = a; out = {'p': p, 'n': x['n'], 'doi': x['doi'], 'text': x['text'], 'title': x.get('title'), 'year': x.get('year'), 'kind': 'none', 'body': '', 'abstract': '', 'retracted': x.get('retracted'), 'notes': x.get('notes'), 'pmcid': x.get('pmcid'), 'pmid': x.get('pmid')}
    q = f'DOI:"{x["doi"]}"' if x['doi'] else None
    if not q and len(x['text']) > 30:
        t = re.sub(r'[^\w\s-]', ' ', x['text']); d = r.search(t[:220] + ' AND SRC:MED', 1).get('resultList', {}).get('result', []); q = f'EXT_ID:{d[0]["pmid"]} AND SRC:MED' if d and d[0].get('pmid') and len(set(cite.squeeze(d[0]['title'].lower()).split()) & set(t.lower().split())) > .7 * len(d[0]['title'].split()) else None
    if q:
        d = r.search(q, 1).get('resultList', {}).get('result', [])
        if d: h = d[0]; out |= {'title': h.get('title') or out['title'], 'abstract': cite.squeeze(re.sub(r'<[^>]+>', ' ', h.get('abstractText') or '')), 'pmcid': h.get('pmcid') or out['pmcid'], 'pmid': h.get('pmid'), 'kinds': (h.get('pubTypeList') or {}).get('pubType'), 'notes': [(c.get('type'), c.get('id')) for c in (h.get('commentCorrectionList') or {}).get('commentCorrection', []) if re.search('rrat|etract|orrect|oncern|pdate', c.get('type', ''))], 'links': [l.get('url') for l in (h.get('fullTextUrlList') or {}).get('fullTextUrl', []) if l.get('availabilityCode') in ('OA', 'F')]}
    if out['pmcid']:
        b = r.xml(out['pmcid'])
        if b:
            try: D = cite.parse(b); t = cite.everything(D)
            except Exception: t = ''
            if len(t) > 5000: return out | {'kind': 'full', 'body': t}
        t = pdf(f'https://europepmc.org/articles/{out["pmcid"]}?pdf=render')
        if t: return out | {'kind': 'full', 'body': t}
    for u in [x.get('url')] + (out.get('links') or []):
        t = pdf(u) if u else None
        if t and len(t) > 5000: return out | {'kind': 'full', 'body': t}
    if out['abstract']: out['kind'] = 'abstract'
    return out
with cf.ThreadPoolExecutor(12) as ex: R = list(ex.map(one, [(p, x) for p in S for x in S[p]]))
import collections
for p in S: print(p, dict(collections.Counter(x['kind'] for x in R if x['p'] == p)), 'notices', [(x['n'], x['notes']) for x in R if x['p'] == p and x.get('notes')], 'retracted', [x['n'] for x in R if x['p'] == p and x.get('retracted')])
json.dump(R, gzip.open(sys.argv[2], 'wt'), ensure_ascii=False)
