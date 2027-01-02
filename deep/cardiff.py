"""Fetch recent Cardiff University papers and run the free deep scan over them.
python cardiff.py <how many> <folder>       Free: Europe PMC only, no AI, no key."""
import sys, os, re, json, time, requests
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scan

H = {'User-Agent': 'Errata research check'}
REST = 'https://www.ebi.ac.uk/europepmc/webservices/rest'

def find(want=15, years='2024-01-01 TO 2027-12-31'):
    q = (f'(AFF:"Cardiff University" OR AFF:"Cardiff and Vale" OR AFF:"Velindre") '
         f'AND (FIRST_PDATE:[{years}]) AND OPEN_ACCESS:Y AND SRC:MED AND HAS_FT:Y')
    got, page = [], 1
    while len(got) < want * 4 and page <= 5:
        r = requests.get(f'{REST}/search', params={'query': q, 'format': 'json', 'pageSize': 100,
                                                   'sort': 'CITED desc', 'page': page}, headers=H, timeout=60)
        res = r.json().get('resultList', {}).get('result', [])
        if not res: break
        got += [x for x in res if x.get('pmcid')]
        page += 1
    seen, out = set(), []
    for x in got:
        key = x.get('pmcid')
        if key in seen: continue
        seen.add(key); out.append(x)
    return out

def body(pmcid):
    try:
        r = requests.get(f'{REST}/{pmcid}/fullTextXML', headers=H, timeout=90)
        if r.ok and b'<article' in r.content[:4000]: return r.content
    except Exception: pass
    return None

def grab(want, folder):
    os.makedirs(folder, exist_ok=True)
    cands = find(want); kept = []
    print(f'{len(cands)} Cardiff papers with free full text; taking the {want} biggest.', flush=True)
    for x in cands:
        if len(kept) >= want: break
        xml = body(x['pmcid'])
        if not xml or len(xml) < 60000: continue            # "big": a substantial full text
        p = os.path.join(folder, f"{x['pmcid']}.xml")
        open(p, 'wb').write(xml)
        kept.append((p, x))
        print(f"  {x['pmcid']}  cited {x.get('citedByCount', 0):>4}  {x.get('journalInfo', {}).get('journal', {}).get('title', '')[:34]:34} "
              f"{(x.get('title') or '')[:70]}", flush=True)
    return kept

def go(want, folder):
    kept = grab(want, folder)
    print(f'\n{"=" * 78}\nSCAN OF {len(kept)} PAPERS\n{"=" * 78}', flush=True)
    total = 0
    for p, meta in kept:
        r = scan.scan(p)
        total += len(r['found'])
        head = f"{meta['pmcid']} | {(meta.get('title') or '')[:72]}"
        print(f'\n--- {head}\n    {r["tables"]} tables, {r["references"]} references, {len(r["found"])} to look at', flush=True)
        for x in r['found'][:8]:
            print(f'      [{x["check"]}] {x["say"][:150]}')
            if x['quote']: print(f'           ...{x["quote"][:150]}...')
    print(f'\nTOTAL: {total} things to look at across {len(kept)} papers', flush=True)

if __name__ == '__main__':
    go(int(sys.argv[1]) if len(sys.argv) > 1 else 15, sys.argv[2] if len(sys.argv) > 2 else '/content/cardiff')
