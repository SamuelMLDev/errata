"""Makes public/retracted.bin from the Retraction Watch database (public data, published by Crossref).
Usage: python3 -I scripts/retracted.py retraction_watch.csv
Each entry is a 5-byte fingerprint of a title's first words, so a reference can be compared on the visitor's device.
The files in public/retracted/ give the identifier for each fingerprint, so a match can be confirmed against the live record."""
import csv, datetime, json, os, re, sys, unicodedata
csv.field_size_limit(10**8)
rows = list(csv.DictReader(open(sys.argv[1], encoding='utf8', errors='replace')))
back = {r['OriginalPaperDOI'].lower() for r in rows if r['RetractionNature'] == 'Reinstatement'}
def words(s): return re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFD', s.lower()).encode('ascii', 'ignore').decode()).split()
def h(ws):  # the same sums as in src/lookups/list.ts
    a, b = 2166136261, 5381
    for c in ' '.join(ws):
        a = ((a ^ ord(c)) * 16777619) & 0xffffffff; b = (b * 33 + ord(c)) & 0xffffffff
    return a.to_bytes(4, 'big') + bytes([(b ^ (b >> 11)) & 255])
out, ids, last = set(), {}, datetime.date(2000, 1, 1)
for r in rows:
    if r['RetractionNature'] not in ('Retraction', 'Expression of concern') or r['OriginalPaperDOI'].lower() in back: continue
    w = words(re.sub(r'^\W*(retracted|withdrawn)( article)?\W+', '', r['Title'], flags=re.I))
    doi = r['OriginalPaperDOI'].lower().strip()
    if len(w) >= 5 and re.match(r'^10\.\d{4,9}/\S{1,160}$', doi):
        k = h(w[:8]); out.add(k); ids.setdefault(k[-1], {}).setdefault(str(int.from_bytes(k, 'big')), [])
        if doi not in ids[k[-1]][str(int.from_bytes(k, 'big'))]: ids[k[-1]][str(int.from_bytes(k, 'big'))].append(doi)
    try:
        m, d, y = r['RetractionDate'].split(' ')[0].split('/'); last = max(last, datetime.date(int(y), int(m), int(d)))
    except ValueError: pass
open('public/retracted.bin', 'wb').write(b''.join(sorted(out)))
os.makedirs('public/retracted', exist_ok=True)
for k in range(256): json.dump({a: b[:6] for a, b in sorted(ids.get(k, {}).items())}, open(f'public/retracted/{k}.json', 'w'), separators=(',', ':'))
open('src/lookups/list-date.ts', 'w').write(f"/** Written by scripts/retracted.py. */\nexport const LIST_DATE = '{last.day} {last:%B %Y}', LIST_SIZE = {len(out)}\n")
print(len(out), last)
