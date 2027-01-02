"""A blind exam for the free checks. Plants mistakes in copies of real papers and marks the result.
python tryout.py <paper> [<paper> ...]    Nothing is sent anywhere and nothing is paid for."""
import sys, re, os, random, shutil, tempfile, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scan

def variants(raw, seed):
    """Break a relation the paper actually states, so the copy really does contradict itself.
    Each entry is (what was done, the changed paper, a string the report should mention)."""
    rnd = random.Random(seed); out = []

    def add(kind, pat, make, flags=0):
        hits = list(re.finditer(pat, raw, flags)); rnd.shuffle(hits)
        for m in hits[:40]:
            got = make(m)
            if not got: continue
            new, marker = got
            if new == m.group(0) or not marker: continue
            out.append((kind, raw[:m.start()] + new + raw[m.end():], str(marker))); return True
        return False

    # a percentage that no longer matches its own fraction
    add('moved decimal in a percentage',
        r'(\d{1,5})\s*/\s*(\d{1,6})\s*\(\s*(\d{1,2}(?:\.\d)?)\s*%\s*\)',
        lambda m: (f'{m[1]}/{m[2]} ({float(m[3]) * 10:g}%)', f'{float(m[3]) * 10:g}') if float(m[3]) < 10 else None)

    # an estimate pushed outside its own confidence interval
    add('estimate outside its interval',
        r'(\d+\.\d+)\s*[(\[]\s*95\s*%?\s*CI[:=,\s]*(\d+\.\d+)\s*(?:to|[\u2013-])\s*(\d+\.\d+)\s*[)\]]',
        lambda m: (f'{float(m[3]) + 2:g} (95% CI {m[2]}-{m[3]})', f'{float(m[3]) + 2:g}'))

    # a cited study pointed at the wrong reference number
    add('misquoted source (citation number changed)',
        r'([A-Z][a-z]{3,14})\s*(?:et al\.?)?\s*\(\s*(\d{4})\s*\)\s*(\d{1,3})\b',
        lambda m: (f'{m[1]} et al. ({m[2]}) {int(m[3]) + 3}', str(int(m[3]) + 3)) if int(m[3]) > 4 else None)

    # one occurrence of a unit swapped for a wrong one
    def unit_swap(m):
        u = m[2]
        if len(re.findall(re.escape(u), raw)) < 4: return None
        bad = {'U/L': 'U/mL', 'IU/L': 'IU/mL', 'mmol/L': 'mmol/mL', 'mg/dL': 'mg/mL'}.get(u)
        return (f'{m[1]} {bad}', bad) if bad else None
    add('wrong unit', r'\b(\d{1,4})\s*(IU/L|U/L|mmol/L|mg/dL)\b', unit_swap)

    # a dose stated twice, changed in one place only
    def dose_swap(m):
        whole = m.group(0)
        if len(re.findall(re.escape(whole), raw)) < 2: return None
        return (whole.replace(m[2], str(int(m[2]) * 10), 1), str(int(m[2]) * 10))
    add('dose moved by a decimal place', r'\b([A-Z][A-Za-z]{3,14})[^.\n]{0,40}?(\d{2,3})\s*(?:mg/m2|mg/m 2|mg)\b', dose_swap)

    # a number in the summary that no longer matches the body
    am = re.search(r'<abstract\b.*?</abstract>', raw, re.S) or re.search(r'(?is)\bAbstract\b.{200,3500}', raw)
    lo, hi = (am.start(), am.end()) if am else (0, 2200)
    def abstract_swap(m):
        if not (lo <= m.start() < hi): return None
        n = m[1]
        return (f'{float(n) + 11:g}%', f'{float(n) + 11:g}')
    add('summary does not match the results', r'(?<![\d.])(\d{1,2}\.\d)\s*%', abstract_swap)

    # a group count changed so the groups no longer add to the total
    def in_counted_row(m):
        row = raw[max(0, m.start() - 700):m.start() + 700]
        if row.count('<td') < 4: return None
        return (m.group(0).replace(m[1], str(int(m[1]) + 11)), str(int(m[1]) + 11))
    add('swapped groups (a total that no longer adds up)', r'>\s*(\d{2,4})\s*/\s*(\d{2,5})\s*<', 
        lambda m: (f'>{int(m[1]) + 11}/{m[2]}<', str(int(m[1]) + 11)))

    # a mean that whole numbers cannot produce
    add('impossible mean', r'(?i)\b(mean|average)\b([^.\n]{0,40}?)(\d{1,2}\.\d)\b([^.\n]{0,80}?n\s*=\s*(\d{1,3}))',
        lambda m: (f'{m[1]}{m[2]}{m[3]}7{m[4]}', f'{m[3]}7'))

    # a p-value that no longer matches its own test statistic
    add('p-value does not match its statistic',
        r'\b([tF])\s*\(\s*(\d{1,4})\s*\)\s*=\s*(\d+\.\d+)[^.\n]{0,30}?p\s*[=<]\s*(\.\d+|0\.\d+)',
        lambda m: (f'{m[1]}({m[2]}) = {m[3]}, p = .{"0" * 3}1', '0001'))

    # an odds ratio that no longer follows from its own counts
    add('odds ratio changed', r'>\s*(\d+\.\d{1,2})\s*</td>',
        lambda m: (m.group(0).replace(m[1], f'{float(m[1]) * 2:g}'), f'{float(m[1]) * 2:g}'))
    return out

def caught(found, marker):
    return any(marker in (x['say'] + ' ' + x['quote']) for x in found)

def run(paths, per=4):
    tmp = tempfile.mkdtemp(); planted = clean_runs = hits = alarms = 0; log = []
    base = {}
    for p in paths:
        r = scan.scan(p); base[p] = len(r['found'])
        clean_runs += 1
        log.append(('clean', os.path.basename(p), r['found']))
    for i, p in enumerate(paths):
        raw = open(p, encoding='utf-8', errors='ignore').read()
        for kind, text, marker in variants(raw, i)[:per]:
            q = os.path.join(tmp, f'v{planted}_' + os.path.basename(p))
            open(q, 'w', encoding='utf-8').write(text)
            found = scan.scan(q)['found']
            new = [x for x in found if not any(x['say'] == y['say'] for y in log[i][2])]
            got = caught(new, marker)
            planted += 1; hits += got
            log.append(('planted', kind, got, marker, os.path.basename(p)))
    for what in log:
        if what[0] == 'clean': alarms += len(what[2])
    print(f'\nPLANTED MISTAKES: caught {hits} of {planted}')
    for w in log:
        if w[0] == 'planted': print(f"   {'CAUGHT ' if w[2] else 'missed '} {w[1][:46]:48} ({w[4]})")
    print(f'\nCLEAN PAPERS: {clean_runs} papers, {alarms} flags raised in total')
    for w in log:
        if w[0] == 'clean':
            for x in w[2]: print(f'   {w[1]}: [{x["check"]}] {x["say"][:96]}')
    shutil.rmtree(tmp, ignore_errors=True)

if __name__ == '__main__': run(sys.argv[1:])
