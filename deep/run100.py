"""Runs every check on recent, prominent medical papers from one university. python run100.py"""
import json, re, time, os, sys, threading, collections, subprocess, requests, concurrent.futures as cf
import cite, deep
WANT = int(os.getenv('WANT', '100')); SINCE, UNTIL = os.getenv('SINCE', '2026-01-02'), os.getenv('UNTIL', '2027-01-02'); OUT = os.getenv('CITE_OUT', '/content/cite'); SKIP = set(json.load(open(os.environ['SKIP']))) if os.getenv('SKIP') else set(); os.makedirs(OUT, exist_ok=True)
T0 = time.time(); say = lambda *a: print(f'[{(time.time() - T0) / 60:4.1f}]', *a, flush=True); loc = threading.local()
def web(url, **kw):
    if not hasattr(loc, 's'): loc.s = requests.Session()
    for go in range(4):
        try:
            r = loc.s.get(url, timeout=(10, 60), **kw)
            if r.status_code in (403, 404): return None
            if r.ok: return r
        except requests.RequestException: pass
        time.sleep(1.5 * (go + 1))
def search(q, n=1000, cursor='*'):
    r = web('https://www.ebi.ac.uk/europepmc/webservices/rest/search', params=dict(query=q, format='json', resultType='core', pageSize=n, cursorMark=cursor)); return r.json() if r else {}
def rows(q, most=5000):
    out, c = [], '*'
    while len(out) < most:
        d = search(q, 1000, c); got = d.get('resultList', {}).get('result', []); out += got; nx = d.get('nextCursorMark')
        if not got or not nx or nx == c: break
        c = nx
    return out
def xml(k):
    for v in (1, 2, 3):
        r = web(f'https://pmc-oa-opendata.s3.amazonaws.com/{k}.{v}/{k}.{v}.xml')
        if r and b'<body' in r.content: return r.content
def has_pdf(k):
    for v in (1, 2, 3):
        for go in range(3):
            try:
                r = requests.head(f'https://pmc-oa-opendata.s3.amazonaws.com/{k}.{v}/{k}.{v}.pdf', timeout=20)
                if r.ok: return True
                break
            except requests.RequestException: time.sleep(1)
    return False
def dump(n, x): json.dump(x, open(f'{OUT}/{n}.json', 'w'), ensure_ascii=False)

# ---- 1. the papers ----
TOP = re.compile(r'^(the )?(lancet\b.*|new england journal of medicine|n engl j med|jama\b.*|bmj|bmj \(clinical.*|nature|nature medicine|nature genetics|nature communications|nature immunology|nature neuroscience|nature mental health|nature aging|nature reviews.*|science|science translational medicine|cell|cell reports medicine|annals of internal medicine|plos medicine|european heart journal|circulation|journal of the american college of cardiology|blood|journal of clinical oncology.*|annals of oncology.*|gut|brain.*|world psychiatry.*|american journal of psychiatry|american journal of respiratory and critical care medicine|immunity|cancer cell|cancer discovery)$', re.I)
GOOD = re.compile(r'^(the )?(thorax|neurology|annals of neurology|european respiratory journal|diabetologia|diabetes care|diabetes, obesity.*|clinical infectious diseases|bmc medicine|eclinicalmedicine|ebiomedicine|health technology assessment.*|annals of the rheumatic diseases|rheumatology.*|arthritis.*|molecular psychiatry|biological psychiatry|british journal of (cancer|psychiatry|surgery|dermatology|haematology|general practice|anaesthesia|ophthalmology|clinical pharmacology)|journal of (infection|hepatology|the european academy.*|neurology.*|thrombosis.*|medical genetics|crohn.*|allergy and clinical.*|internal medicine|cystic fibrosis|heart and lung.*)|american journal of (human genetics|hematology|kidney.*|transplantation|epidemiology)|leukemia|haematologica.*|blood (advances|cancer journal)|hepatology|kidney international.*|nephrology.*|alzheimer.*|acta neuropathologica.*|movement disorders.*|epilepsia.*|stroke|heart.*|europace.*|european (journal of (heart failure|preventive.*|cancer|neurology|human genetics)|urology.*)|clinical cancer research|international journal of (epidemiology|cancer|stroke)|critical care.*|intensive care medicine|emerging infectious diseases|eurosurveillance|clinical microbiology and infection|genetics in medicine|genome medicine|psychological medicine|schizophrenia bulletin|sleep|pain|anaesthesia|allergy|bjog.*|human reproduction.*|ultrasound in obstetrics.*|pediatrics|archives of disease.*|bmj .*|age and ageing|osteoporosis.*|cochrane.*|npj .*|scientific reports|trials|plos one|multiple sclerosis.*|cancer.*|frontiers in (immunology|oncology|neurology|medicine).*|vaccine.*|diabetic medicine|palliative medicine)$', re.I)
SICK = re.compile(r'patient|clinical|trial|disease|cancer|tumou?r|mortality|hospital|surg|therap|treatment|diagnos|infection|vaccin|syndrome|disorder|dementia|diabet|cardi|stroke|surviv|symptom|medic|cohort', re.I); PEOPLE = re.compile(r'patients|participants|randomi[sz]ed|trial|cohort|people with|women|men\b|children|adults|individuals|registry|health records', re.I)
NOT = re.compile(r'\breview\b|meta-analy|protocol|case (report|series)|^(retract|withdrawn|correction|erratum|editorial|comment|response to|reply|letter|in reply)|guideline|consensus|commentary|viewpoint|perspective|statistical analysis plan|position (paper|statement)|recommendations', re.I)
KIND = re.compile(r'review|editorial|letter|comment|erratum|correction|retract|protocol|case report|preprint|news|biograph|guideline|consensus|congress|interview|abstract', re.I); FREE = {'ccby', 'cc0', 'ccbysa', 'ccbynd'}
def choose():
    keep = []
    for r in rows(f'AFF:"Cardiff University" AND FIRST_PDATE:[{SINCE} TO {UNTIL}] AND OPEN_ACCESS:Y AND SRC:MED'):
        t = re.sub(r'<[^>]+>', '', r.get('title') or ''); ab = re.sub(r'<[^>]+>', ' ', r.get('abstractText') or ''); j = re.sub(r'\s*[(:].*', '', (r.get('journalInfo') or {}).get('journal', {}).get('title') or ''); full = (r.get('journalInfo') or {}).get('journal', {}).get('title') or ''
        if not re.fullmatch(r'PMC\d+', r.get('pmcid') or '') or re.sub(r'[^a-z0-9]', '', (r.get('license') or '').lower()) not in FREE or (r.get('language') or 'eng') != 'eng': continue
        if NOT.search(t) or any(KIND.search(x) for x in (r.get('pubTypeList') or {}).get('pubType', [])) or not (SINCE <= (r.get('firstPublicationDate') or '') <= UNTIL): continue
        aff = json.dumps(r.get('authorList') or {}).lower() + (r.get('affiliation') or '').lower()
        if 'cardiff university' not in aff or len(SICK.findall(t + ' ' + ab)) < 3 or not PEOPLE.search(ab): continue
        big = 12 if TOP.match(j) or TOP.match(full) else 6 if GOOD.match(j) or GOOD.match(full) else 0
        if re.fullmatch(r'(?i)scientific reports|plos one|trials|frontiers.*|npj .*|bmj open.*|vaccines|cancers', j): big = 2
        score = big + min(int(r.get('citedByCount') or 0), 30) / 4 + 3 * bool(re.search(r'randomi[sz]ed|\btrial\b', t + ab[:600], re.I)) + 2 * bool(re.search(r'\bn\s?=\s?\d{3,}|\d{1,3},\d{3}', ab)) + len(numbers(ab)) / 15
        keep.append((score, r['pmcid'], {'id': r['pmcid'], 'pmid': r.get('pmid'), 'doi': r.get('doi'), 'title': t.strip(), 'journal': full, 'date': r['firstPublicationDate'], 'cited': r.get('citedByCount'), 'big': big, 'authors': (r.get('authorString') or '')[:200]}))
    keep.sort(key=lambda x: (-x[0], x[1])); return [x[2] for x in keep]
numbers = cite.numbers

def batches(x, n): return [x[i:i + n] for i in range(0, len(x), n)]
def ask(eng, jobs, size=8):
    """Every question to the AI, in order. Stops asking at the cap."""
    if not jobs: return []
    if cite.spent() > cite.CAP: say('the cap was reached'); return [None] * len(jobs)
    out = []
    for r in eng.ask.map(batches(jobs, size), return_exceptions=True): out += r if isinstance(r, list) else [None] * size
    return (out + [None] * len(jobs))[:len(jobs)]
def quoted(q, d): f = cite.flat(q); return len(f) > 14 and (f in d['_flat'] or any(len(x) > 24 and x in d['_flat'] for x in map(cite.flat, re.split(r'\.{3}|…|\[|\]', q))))

def main():
    P = [p for p in choose() if p['id'] not in SKIP]; say(len(P), 'medical papers qualify'); eng = cite.Engine(); picks, docs = [], {}
    with cf.ThreadPoolExecutor(16) as ex:
        for p, x in zip(P[:int(WANT * 1.5) + 10], ex.map(lambda p: xml(p['id']) if has_pdf(p['id']) else None, P[:int(WANT * 1.5) + 10])):
            if x and len(picks) < WANT:
                d = cite.parse(x)
                if len(d['paras']) > 8 and len(d['refs']) > 8: picks.append(p); docs[p['id']] = d
    ids = [p['id'] for p in picks]; dump('papers', picks); say(len(ids), 'chosen;', sum(p['big'] >= 12 for p in picks), 'in top journals; from', min(p['date'] for p in picks), 'to', max(p['date'] for p in picks))
    lib = [k for k in json.load(open('/content/ids.json')) if k not in set(ids)]; bg = cf.ThreadPoolExecutor(6)
    scans = bg.submit(lambda: [r if isinstance(r, dict) else {'error': str(r)[:200], 'found': []} for r in eng.scan.map(ids, return_exceptions=True)])
    pics = bg.submit(lambda: [y for x in cite.pictures.map(batches(ids, 5) + batches(lib, 20), return_exceptions=True) if isinstance(x, list) for y in x])
    def numbers_check():
        sub = OUT + '-pdf'; os.makedirs(sub, exist_ok=True)
        def pdf(k):
            for v in (1, 2, 3):
                r = web(f'https://pmc-oa-opendata.s3.amazonaws.com/{k}.{v}/{k}.{v}.pdf')
                if r and r.content.lstrip()[:5] == b'%PDF-': open(f'{sub}/{k}.pdf', 'wb').write(r.content); return 1
            return 0
        with cf.ThreadPoolExecutor(12) as ex: n = sum(ex.map(pdf, ids))
        sh = lambda c: subprocess.run(c, shell=True, capture_output=True, text=True)
        if not os.path.exists('/content/node'): sh('mkdir -p /content/node && curl -fsSL https://nodejs.org/dist/v22.24.0/node-v22.24.0-linux-x64.tar.xz | tar -xJ -C /content/node --strip-components=1')
        r = sh('export PATH=/content/node/bin:$PATH; cd /content/errata && (test -d node_modules || (npm ci --no-audit --no-fund --ignore-scripts && npm rebuild esbuild)) && npx tsx tests/tools/bulk.ts ' + sub + ' ' + OUT + '-num'); say('number check:', n, 'files;', r.stdout.strip().split('\n')[-1] or r.stderr[-300:])
        return [json.loads(l) for l in open(OUT + '-num/results.jsonl')]
    nums = bg.submit(numbers_check)

    # ---- 2. what each cited paper is ----
    C = [dict(c, paper=k) for k in ids for c in cite.claims(docs[k])]; need = {(c['paper'], c['ref']) for c in C}; info = {k + '|' + r: docs[k]['refs'][r] for k, r in need}; say(len(C), 'claims rest on one cited paper;', len(need), 'references')
    pm, doi = sorted({i['pmid'] for i in info.values() if (i.get('pmid') or '').isdigit()}), sorted({i['doi'].lower() for i in info.values() if not (i.get('pmid') or '').isdigit() and i.get('doi')}); by = {}
    qs = ['(' + ' OR '.join(f'EXT_ID:{x}' for x in b) + ') AND SRC:MED' for b in batches(pm, 40)] + ['(' + ' OR '.join(f'DOI:"{x}"' for x in b if '"' not in x) + ')' for b in batches(doi, 20)]
    with cf.ThreadPoolExecutor(8) as ex:
        for d in ex.map(lambda q: search(q, 100), qs):
            for r in d.get('resultList', {}).get('result', []):
                for key in (r.get('pmid'), (r.get('doi') or '').lower()):
                    if key: by[key] = r
    src_of = {k: by.get(i.get('pmid')) or by.get((i.get('doi') or '').lower()) for k, i in info.items()}; hits = {r['id']: r for r in src_of.values() if r}; say(len(hits), 'cited papers found,', sum(bool(r.get('pmcid')) for r in hits.values()), 'in the free library')
    S = {}
    def load(r):
        x = xml(r['pmcid']) if r.get('pmcid') else None; d = None
        if x:
            try: d = cite.parse(x)
            except Exception: d = None
        full = bool(d and sum(len(p) for _, p in d['paras']) > 4000); ab = re.sub(r'<[^>]+>', ' ', r.get('abstractText') or '')
        if not full: d = {'paras': [], 'extra': [], 'refs': {}}
        d |= {'title': re.sub(r'<[^>]+>', '', r.get('title') or ''), 'abstract': cite.squeeze(ab) or d.get('abstract', ''), 'full': full, 'pmid': r.get('pmid'), 'pmcid': r.get('pmcid'), 'doi': r.get('doi'), 'year': r.get('pubYear'), 'by': (r.get('authorString') or '').split(',')[0], 'kinds': (r.get('pubTypeList') or {}).get('pubType', [])}; d['_flat'] = cite.flat(cite.everything(d)) if full or d['abstract'] else ''
        return r['id'], d
    with cf.ThreadPoolExecutor(20) as ex: S = dict(ex.map(load, hits.values()))
    say(sum(d['full'] for d in S.values()), 'cited papers can be read in full,', sum(bool(d['abstract']) and not d['full'] for d in S.values()), 'by abstract only')
    more = sorted({d['pmcid'] for d in S.values() if d['full']} - set(ids) - set(lib)); pics2 = bg.submit(lambda: [y for x in cite.pictures.map(batches(more, 20), return_exceptions=True) if isinstance(x, list) for y in x])

    # ---- 3. does the cited paper say it? ----
    for c in C: r = src_of.get(c['paper'] + '|' + c['ref']); c['src'] = r['id'] if r and (S[r['id']]['abstract'] or S[r['id']]['full']) else None
    Q = sorted([c for c in C if c['src']], key=lambda c: c['src']); A = ask(eng, [(cite.check_ask(c, S[c['src']], S[c['src']]['full']), cite.CHECK, None, 700) for c in Q])
    for c, a in zip(Q, A):
        c['a'] = a; c['missing'] = [n for n in c['nums'] if n.rstrip('0').rstrip('.') not in re.sub(r'(?<=\d)[, ](?=\d{3})', '', cite.everything(S[c['src']]))] if S[c['src']]['full'] else []
    sus = [c for c in Q if c['a'] and (c['a']['verdict'] == 'the source says something different' or c['a']['verdict'] == 'not in the text shown' and S[c['src']]['full'] and len(c['nums']) and len(c['missing']) == len(c['nums']))]
    say('first look:', dict(collections.Counter((c['a'] or {}).get('verdict', 'no answer') for c in Q)), '|', len(sus), 'looked at again; about $%.2f' % cite.spent())
    B = ask(eng, [(cite.sure_ask(c, S[c['src']], c['a'], S[c['src']]['full']), cite.SURE, None, 700) for c in sus], 4)
    for c, b in zip(sus, B):
        c['b'] = b; d = S[c['src']]; c['full'] = d['full']; c['source'] = {k: d[k] for k in ('title', 'pmid', 'pmcid', 'doi', 'year', 'by', 'kinds')}
        c['quote_ok'] = bool(b) and quoted(b['exact_quote_from_the_source'], d); c['kept'] = bool(b and b['still_wrong'] == 'yes' and b['how_serious'] != 'not a mistake' and (c['quote_ok'] or c['a']['verdict'] == 'not in the text shown'))
    say(sum(c['kept'] for c in sus), 'citations still look wrong after the second look; about $%.2f' % cite.spent()); dump('citations', {'claims': len(C), 'checked': len(Q), 'full': sum(S[c['src']]['full'] for c in Q), 'verdicts': collections.Counter((c['a'] or {}).get('verdict', 'none') for c in Q), 'sus': sus})
    SC = scans.result(); dump('scans', SC); say('deep scan:', len(SC), 'read,', sum(any(f.get('kept') for f in r['found']) for r in SC), 'with something kept,', sum(bool(r.get('error')) for r in SC), 'errors')

    # ---- 4. who repeats it? ----
    M = [{'key': c['source']['pmid'], 'doi': c['source']['doi'], 'wrong': c['claim'], 'right': c['b']['one_plain_sentence'] + ' Exact words: ' + c['b']['exact_quote_from_the_source'], 'from': c['paper'], 'type': 'citation', 'serious': c['b']['how_serious']} for c in sus if c['kept'] and c['source']['pmid']]
    pid = {p['id']: p for p in picks}
    M += [{'key': pid[r['id']]['pmid'], 'doi': pid[r['id']]['doi'], 'wrong': f['say'], 'right': 'The paper itself gives two versions of this.', 'from': r['id'], 'type': 'own mistake', 'serious': (f.get('weigh') or {}).get('effect_on_main_claim')} for r in SC for f in r['found'] if f.get('kept') and f['kind'] == 'contradiction' and pid.get(r['id'], {}).get('pmid')]
    for k, wrong, right in json.load(open('/content/known.json')) if os.path.exists('/content/known.json') else []:      # mistakes already confirmed by hand
        r = next(iter(search(f'PMCID:{k}', 5).get('resultList', {}).get('result', [])), None)
        if r and r.get('pmid'): M.append({'key': r['pmid'], 'doi': r.get('doi'), 'wrong': wrong, 'right': right, 'from': k, 'type': 'earlier list', 'serious': ''})
    def citing(m):
        res = [r for r in rows(f'CITES:{m["key"]}_MED AND OPEN_ACCESS:Y', 300)[:300] if r.get('pmcid') and r['pmcid'] != m['from']]; m['citing_free'] = len(res); return m, res[:160]
    with cf.ThreadPoolExecutor(8) as ex: pairs = list(ex.map(citing, M))
    todo = {r['pmcid']: r for _, rs in pairs for r in rs}; X = {}
    def lo(k):
        x = xml(k)
        try: return k, cite.parse(x) if x else None
        except Exception: return k, None
    with cf.ThreadPoolExecutor(20) as ex: X = dict(ex.map(lo, todo))
    J = []
    for m, rs in pairs:
        for r in rs:
            d = X.get(r['pmcid']); rid = [i for i, x in (d or {'refs': {}})['refs'].items() if x.get('pmid') == m['key'] or m['doi'] and (x.get('doi') or '').lower() == m['doi'].lower()]
            if not rid: continue
            for _, p in d['paras']:
                for s in cite.sentences(p):
                    if any(f'⟦{i}⟧' in s for i in rid): J.append((m, r, cite.bare(s)))
    say(len(M), 'mistakes followed into', len(todo), 'later papers;', len(J), 'sentences cite the same originals'); R = ask(eng, [(cite.same_ask(m, s, r.get('title') or ''), cite.SAME, None, 250) for m, r, s in J], 16)
    for (m, r, s), a in zip(J, R):
        m.setdefault('read', set()).add(r['pmcid'])
        if a and a['repeats_the_mistake'] == 'yes': m.setdefault('repeat', []).append({'id': r['pmcid'], 'title': r.get('title'), 'year': r.get('pubYear'), 'journal': (r.get('journalInfo') or {}).get('journal', {}).get('title'), 'sentence': s[:700], 'says': a['what_this_sentence_says'][:300]})
    for m in M: m['read'] = len(m.get('read', ()))
    dump('ripple', M); say(sum(len(m.get('repeat', [])) for m in M), 'sentences repeat one of them; about $%.2f' % cite.spent())

    # ---- 5. the same picture in two papers ----
    got = pics.result() + pics2.result(); title = {p['id']: p['title'] for p in picks} | {d['pmcid']: d['title'] for d in S.values() if d['pmcid']}; say(len(got), 'papers opened for pictures,', sum(len(m) for _, m, _ in got), 'photos and scans'); found, panel = cite.same_pictures(got, set(ids)); caps = {k: c for k, _, c in got}; jobs, meta = [], []
    for (a, b), best, n in found[:400]:
        for c, i, j, turn in best[:2]:
            x, y = panel[i], panel[j]; z = {'a': x[0], 'b': y[0], 'a_page': x[1], 'b_page': y[1], 'a_title': title.get(x[0], ''), 'b_title': title.get(y[0], ''), 'a_caps': caps.get(x[0], {}).get(x[1], ''), 'b_caps': caps.get(y[0], {}).get(y[1], ''), 'match': round(c, 3), 'turned': turn, 'pairs': n, 'img': cite.side(x[4], y[4])}; meta.append(z); jobs.append((cite.pair_ask(z), cite.PAIR, z['img'], 400))
    for z, a in zip(meta, ask(eng, jobs)): z['a'] = a
    dump('pictures', {'papers': len(got), 'photos': sum(len(m) for _, m, _ in got), 'pairs': meta}); say(len(found), 'pairs of papers share a picture by measurement,', sum(bool(z['a'] and z['a']['same_photo'] == 'yes' and z['a']['ordinary_reason'] == 'none') for z in meta), 'with no ordinary reason given')
    dump('numbers', nums.result()); say('DONE. About $%.2f used.' % cite.spent())
if __name__ == '__main__':
    with cite.app.run(): main()
