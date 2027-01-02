"""Plants mistakes in copies of real papers and marks the checker on them.
python exam.py build <out.json>        # free: fetch papers, plant 20 mistakes, keep 5 clean
python exam.py run <set.json> <old|new> <out.json>   # costs: one text pass per paper
python exam.py score <set.json> <old.json> <new.json>
The checker never sees the answer key."""
import sys, json, re, random, os, time
import run100 as r, cite

PAPERS = """PMC11003693 PMC8769368 PMC8081334 PMC7363104 PMC6837549 PMC6948827 PMC6964902 PMC4393298
PMC6544232 PMC6488053 PMC10881781 PMC11025607 PMC10882916 PMC10859098 PMC11446865 PMC10746968
PMC10519729 PMC12446718 PMC11825595 PMC11020337 PMC10386676 PMC10241472 PMC13488016 PMC11312142
PMC13201090 PMC12014406 PMC13066101 PMC10897398 PMC11002209 PMC10227518""".split()

ASK = """{head}{which}:
{part}

Look for places where the paper contradicts itself about the SAME thing: the same group, the same measure and the same time. For example a number, an interval, a group size, a dose, a unit or a direction (higher or lower) that is given in two ways, or a conclusion that goes against the result it rests on.
Do not report different groups, time points, analyses or models, rounding, unusual wording, or anything that needs outside knowledge.
Copy first_quote and second_quote exactly from the paper, 6 to 30 words each."""

def body(pmcid):
    x = r.xml(pmcid)
    if not x: return None, None
    D = cite.parse(x)
    return cite.everything(D), D.get('abstract', '')

def twice(text):
    """Numbers that appear at least twice, with their places."""
    at = {}
    for m in re.finditer(r'(?<![\w.])(\d{1,4}(?:\.\d{1,2})?)(?![\w.])', text):
        at.setdefault(m[1], []).append(m.span())
    return {k: v for k, v in at.items() if len(v) > 1 and float(k) >= 2 and len(k) >= 2}

KINDS = ['swapped groups', 'moved decimal', 'wrong dose', 'misquoted source', 'summary does not match the results']

def fits(kind, text, span):
    near = text[max(0, span[0] - 160):span[1] + 110]
    if kind == 'wrong dose': return bool(re.search(r'\b\d+\s*(mg|mcg|µg|ug|g|mL|ml|IU)\b|\bdose', near, re.I))
    if kind == 'misquoted source': return bool(re.search(r'et al|\[\d{1,3}\]|\(\d{4}\)|⟦', near))
    if kind == 'summary does not match the results': return span[0] < 2600
    return True

def plant(text, seed, want):
    """Change one of two copies of a number, so the paper disagrees with itself."""
    rnd = random.Random(seed); cand = twice(text)
    if not cand: return None
    for num in rnd.sample(sorted(cand), min(120, len(cand))):
        spans = cand[num]
        places = [sp for sp in spans[1:] if fits(want, text, sp)] or ([spans[0]] if want == 'summary does not match the results' and fits(want, text, spans[0]) else [])
        if not places: continue
        b = rnd.choice(places); v = float(num)
        if want == 'moved decimal': new = f'{v * 10:g}' if '.' in num else f'{v / 10:g}'
        elif want == 'swapped groups':
            other = [k for k in cand if k != num and abs(float(k) - v) < max(3, .5 * v)]
            if not other: continue
            new = rnd.choice(sorted(other))
        else: new = f'{v * 2:g}' if v < 50 else f'{int(v) + int(v) % 7 + 3}'
        if new == num or not new or len(new) > 7: continue
        out = text[:b[0]] + new + text[b[1]:]
        return {'kind': want, 'was': num, 'now': new, 'where': b[0],
                'quote': re.sub(r'\s+', ' ', out[max(0, b[0] - 90):b[0] + 90])}, out
    return None

def chunks(text, mode):
    """old: only the first 72,000 characters. new: the whole paper."""
    top = re.sub(r'[ \t]+', ' ', text[:3500]); size = 24000
    stop = 72000 if mode == 'old' else len(text)
    out = []
    for a0 in range(0, min(len(text), stop), size - 1500):
        part = re.sub(r'[ \t]+', ' ', text[a0:a0 + size])
        if len(part) < 1600 and a0: break
        out.append(ASK.format(head='THE START OF THE PAPER, WITH ITS ABSTRACT:\n' + top + '\n\n' if a0 else '',
                              which='A LATER PART OF THE SAME PAPER' if a0 else 'THE FIRST PART OF A PAPER', part=part))
    return out

def build(out):
    got = []
    for p in PAPERS:
        if len(got) >= 25: break
        t, _ = body(p)
        if not t or len(t) < 30000: print('skip', p, 'short'); continue
        got.append((p, t))
    S = []
    for i, (p, t) in enumerate(got[:25]):
        if i < 5: S.append({'id': p, 'clean': True, 'text': t, 'key': None}); continue
        r2 = None
        for j in range(len(KINDS)):
            r2 = plant(t, i * 7 + j, KINDS[(i + j) % len(KINDS)])
            if r2: break
        if not r2: S.append({'id': p, 'clean': True, 'text': t, 'key': None}); continue
        key, t2 = r2; S.append({'id': p, 'clean': False, 'text': t2, 'key': key})
    json.dump(S, open(out, 'w'))
    print(len(S), 'papers;', sum(not x['clean'] for x in S), 'with a planted mistake')
    for x in S:
        if x['key']: print('  ', x['id'], x['key']['kind'], x['key']['was'], '->', x['key']['now'])

def run(setfile, modes, stem):
    """Both passes in one session, so the machine is started only once."""
    import deep
    S = json.load(open(setfile))
    with deep.app.run():
        reader = deep.Reader()
        for mode in modes.split(','):
            jobs = [(x['id'], chunks(x['text'], mode)) for x in S]
            calls = sum(len(j[1]) for j in jobs)
            print(mode, ':', len(jobs), 'papers,', calls, 'model calls. About $%.2f used so far.' % deep.spent(), flush=True)
            stop = time.time() + 1200
            R = [x for x in reader.read_text.map(jobs, kwargs={'stop_at': stop}, order_outputs=False, return_exceptions=True) if isinstance(x, dict)]
            json.dump(R, open(f'{stem}_{mode}.json', 'w'))
            print(mode, 'done:', len(R), 'read, about $%.2f used in all' % deep.spent(), flush=True)

def score(setfile, *files):
    S = {x['id']: x for x in json.load(open(setfile))}
    flat = lambda s: re.sub(r'[^a-z0-9]', '', (s or '').lower())
    for fn in files:
        R = json.load(open(fn)); caught = []; alarms = []; seen = set()
        for rr in R:
            x = S.get(rr['id'])
            if not x: continue
            seen.add(rr['id']); paper = flat(x['text']); hit = False
            for pr in rr.get('problems', []):
                q1, q2 = flat(pr.get('first_quote')), flat(pr.get('second_quote'))
                if min(len(q1), len(q2)) < 15 or q1 == q2: continue
                if not (q1 in paper and q2 in paper): continue
                if x['clean']: alarms.append((x['id'], pr.get('what', '')[:70])); continue
                k = x['key']; near = flat(k['quote'])[20:70]
                if (near and (near in q1 or near in q2)) or (flat(k['now']) in q1 + q2 and flat(k['was']) in q1 + q2): hit = True
            if hit: caught.append(x['id'])
        n = sum(1 for i in seen if not S[i]['clean'])
        print(f'{fn}: caught {len(caught)} of {n} planted; {len(alarms)} false alarms on the clean papers')
        for a in alarms[:6]: print('    false alarm:', a[0], a[1])

if __name__ == '__main__':
    c = sys.argv[1]
    if c == 'build': build(sys.argv[2])
    elif c == 'run': run(sys.argv[2], sys.argv[3], sys.argv[4])
    else: score(sys.argv[2], *sys.argv[3:])
