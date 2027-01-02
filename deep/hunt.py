"""Scan a lot of guidelines and meta-analyses for numbers that do not add up.
python hunt.py <how many> <folder> [<out.jsonl>]      Free: Europe PMC only, no AI, no key."""
import sys, os, re, json, time, requests, concurrent.futures as cf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scan

H = {'User-Agent': 'Errata research check'}
REST = 'https://www.ebi.ac.uk/europepmc/webservices/rest'
QUERIES = [
 '(PUB_TYPE:"Practice Guideline" OR PUB_TYPE:"Guideline" OR TITLE:"guideline") AND OPEN_ACCESS:Y AND HAS_FT:Y AND SRC:MED AND (FIRST_PDATE:[2023-01-01 TO 2027-12-31])',
 '(PUB_TYPE:"Meta-Analysis" OR TITLE:"meta-analysis") AND OPEN_ACCESS:Y AND HAS_FT:Y AND SRC:MED AND (FIRST_PDATE:[2023-01-01 TO 2027-12-31])',
 '(TITLE:"systematic review") AND OPEN_ACCESS:Y AND HAS_FT:Y AND SRC:MED AND (FIRST_PDATE:[2024-01-01 TO 2027-12-31])',
 '(PUB_TYPE:"Randomized Controlled Trial") AND OPEN_ACCESS:Y AND HAS_FT:Y AND SRC:MED AND (FIRST_PDATE:[2024-01-01 TO 2027-12-31])',
]

def find(want):
    out, seen = [], set()
    per = max(1, want // len(QUERIES) + 20)
    for q in QUERIES:
        page, got = 1, 0
        while got < per and page <= 12:
            try:
                r = requests.get(f'{REST}/search', params={'query': q, 'format': 'json', 'pageSize': 100,
                                                           'sort': 'CITED desc', 'page': page}, headers=H, timeout=60).json()
            except Exception: break
            res = r.get('resultList', {}).get('result', [])
            if not res: break
            for x in res:
                if x.get('pmcid') and x['pmcid'] not in seen:
                    seen.add(x['pmcid']); out.append(x); got += 1
            page += 1
    return out

def one(x, folder):
    p = os.path.join(folder, f"{x['pmcid']}.xml")
    try:
        if not os.path.exists(p):
            r = requests.get(f"{REST}/{x['pmcid']}/fullTextXML", headers=H, timeout=90)
            if not (r.ok and b'<article' in r.content[:4000]) or len(r.content) < 25000: return None
            open(p, 'wb').write(r.content)
        res = scan.scan(p)
        res['pmcid'] = x['pmcid']; res['title'] = (x.get('title') or '')[:130]
        res['journal'] = (x.get('journalInfo', {}).get('journal', {}) or {}).get('title', '')[:40]
        res['cited'] = x.get('citedByCount', 0)
        return res
    except Exception:
        return None

def go(want, folder, outfile):
    os.makedirs(folder, exist_ok=True)
    cands = find(want)[:want]
    print(f'{len(cands)} papers to read', flush=True)
    done = hot = 0
    with open(outfile, 'a') as fh, cf.ThreadPoolExecutor(10) as ex:
        for res in ex.map(lambda x: one(x, folder), cands):
            done += 1
            if not res: continue
            big = [f for f in res['found'] if f['weight'] >= 3]
            if big:
                hot += 1
                fh.write(json.dumps(res, ensure_ascii=False) + '\n'); fh.flush()
                print(f"\n** {res['pmcid']} cited {res['cited']} | {res['journal']} | {res['title'][:80]}", flush=True)
                for f in big[:4]: print(f"     [{f['check']}] {f['say'][:130]}", flush=True)
            if done % 50 == 0: print(f'  ...{done} read, {hot} with something worth a look', flush=True)
    print(f'\nDONE: {done} papers read, {hot} with something worth a look', flush=True)

if __name__ == '__main__':
    go(int(sys.argv[1]), sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else '/content/hunt.jsonl')
