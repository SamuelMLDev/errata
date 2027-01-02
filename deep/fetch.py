"""Gets papers and their supplements from free, legal places. python fetch.py <folder> name=PMC123 name=https://... Nothing here costs money."""
import sys, re, os, requests, json
out = sys.argv[1]; os.makedirs(out, exist_ok=True); H = {'User-Agent': 'Mozilla/5.0 (compatible; research check)'}; S3 = 'https://pmc-oa-opendata.s3.amazonaws.com/'
def save(name, url):
    try: r = requests.get(url, headers=H, timeout=60)
    except requests.RequestException as e: return print('FAIL', name, type(e).__name__)
    kind = 'pdf' if r.content[:5] == b'%PDF-' else r.headers.get('content-type', '')[:30]; note = ''
    if r.ok:
        open(f'{out}/{name}', 'wb').write(r.content)
        if kind == 'pdf':
            import fitz; d = fitz.open(f'{out}/{name}'); note = f"{len(d)} pages, {sum(len(p.get_text()) for p in d)} letters: {re.sub(chr(10), ' ', d[0].get_text())[:110]!r}"
    print('ok  ' if r.ok else 'FAIL', r.status_code, name, kind, len(r.content), note)
for a in sys.argv[2:]:
    name, where = a.split('=', 1)
    if re.fullmatch(r'PMC\d+', where):
        got = []
        for v in (3, 2, 1):
            x = requests.get(S3, params={'list-type': 2, 'prefix': f'{where}.{v}/'}, timeout=60).text; got = re.findall(r'<Key>([^<]+)</Key>', x)
            if got: break
        print(name, where, len(got), 'files')
        for k in got: save(f"{name}_{k.split('/')[-1]}", S3 + k)
    else: save(name, where)
