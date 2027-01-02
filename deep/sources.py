"""Lists what papers cite and which of it is free to read. python sources.py <out.json> name=doi ... Free lookups only."""
import sys, json, re, requests, concurrent.futures as cf
H = {'User-Agent': 'Mozilla/5.0 (research check)'}
def get(u, **p):
    for go in range(3):
        try:
            r = requests.get(u, params=p, headers=H, timeout=60)
            if r.ok: return r.json()
            if r.status_code == 404: return {}
        except (requests.RequestException, ValueError): pass
    return {}
out = {}
for a in sys.argv[2:]:
    name, doi = a.split('=', 1); refs = (get('https://api.crossref.org/works/' + doi).get('message') or {}); note = refs.get('update-to') or refs.get('updated-by'); refs = refs.get('reference') or []
    R = [{'n': i + 1, 'doi': (r.get('DOI') or '').lower(), 'text': (r.get('unstructured') or ' '.join(str(r.get(k, '')) for k in ('author', 'article-title', 'volume-title', 'journal-title', 'year')))[:300]} for i, r in enumerate(refs)]
    def one(r):
        if not r['doi']: return r
        w = get('https://api.openalex.org/works/doi:' + r['doi'], select='title,publication_year,is_retracted,open_access,ids,best_oa_location'); o = w.get('open_access') or {}; e = get('https://www.ebi.ac.uk/europepmc/webservices/rest/search', query=f'DOI:"{r["doi"]}"', format='json', resultType='core', pageSize=1).get('resultList', {}).get('result', [{}]); e = e[0] if e else {}
        return r | {'title': w.get('title') or e.get('title'), 'year': w.get('publication_year'), 'retracted': w.get('is_retracted'), 'free': bool(o.get('is_oa') or e.get('pmcid')), 'url': o.get('oa_url'), 'pmcid': e.get('pmcid'), 'pmid': e.get('pmid'), 'abstract': bool(e.get('abstractText')), 'notes': [x.get('type') for x in (e.get('commentCorrectionList') or {}).get('commentCorrection', []) if re.search('rrat|etract|orrect|oncern|pdate', x.get('type', ''))]}
    with cf.ThreadPoolExecutor(8) as ex: R = list(ex.map(one, R))
    out[name] = R; print(name, 'refs', len(R), '| free in PMC', sum(bool(r.get('pmcid')) for r in R), '| free elsewhere', sum(bool(r.get('free') and not r.get('pmcid')) for r in R), '| abstract only', sum(bool(r.get('abstract') and not r.get('free')) for r in R), '| no DOI', sum(not r['doi'] for r in R), '| retracted', [r['n'] for r in R if r.get('retracted')], '| corrected', sum(bool(r.get('notes')) for r in R), '| notices on the paper', note)
json.dump(out, open(sys.argv[1], 'w'), ensure_ascii=False)
