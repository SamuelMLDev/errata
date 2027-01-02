"""Deterministic number checks on a paper. No model, no cost.
python numbers.py <file.xml|file.txt> [...]   Prints one line per suspect number."""
import sys, re, io, math

NUM = r'[-+]?\d{1,3}(?:[ ,]\d{3})*(?:\.\d+)?|[-+]?\d*\.\d+|[-+]?\d+'
def f(s):
    s = s.replace(',', '').replace(' ', '').replace('\u2212', '-').replace('\u2013', '-')
    try: return float(s)
    except ValueError: return None

def fractions(t):
    """a/b (p%) must agree."""
    out = []
    for m in re.finditer(r'(?<![\d.])(\d[\d ,]*)\s*/\s*(\d[\d ,]*)\s*\(?\s*(?<![\d.])(\d+(?:\.\d+)?)\s*%', t):
        a, b, p = f(m[1]), f(m[2]), f(m[3])
        if not b or a is None or a > b: continue
        got = 100 * a / b
        if abs(got - p) > max(0.15, 0.011 * p):
            out.append(('percent', f'{m[1]}/{m[2]} is {got:.1f}%, printed {p}%', m.group(0)))
    return out

def intervals(t):
    """An estimate must lie inside its own confidence interval."""
    out = []
    pat = re.compile(r'(?<![\d.])(-?\d+(?:\.\d+)?)\s*(?:%\s*)?\(\s*((?:95|99|90)\s*%\s*)?((?:CI|confidence interval)\s*)?[:=\s]*(-?\d+(?:\.\d+)?)\s*(?:to|[-\u2013\u2212])\s*(-?\d+(?:\.\d+)?)\s*\)', re.I)
    for m in pat.finditer(t):
        e, lo, hi = f(m[1]), f(m[4]), f(m[5])
        marked = bool(m[2] or m[3])
        if None in (e, lo, hi) or lo > hi: continue
        if not marked and not all('.' in x for x in (m[1], m[4], m[5])): continue
        if not (lo - 1e-9 <= e <= hi + 1e-9):
            out.append(('interval', f'{e} is outside its interval {lo} to {hi}', m.group(0)[:90]))
    return out

def tables(rows, label=''):
    """Row and column totals, percentage columns, and odds ratios rebuilt from counts."""
    out = []
    grid = [[c.strip() for c in r] for r in rows if r]
    if len(grid) < 3: return out
    w = max(len(r) for r in grid)
    col = lambda j: [(i, f(re.sub(r'[^\d.,-]', '', g[j]))) for i, g in enumerate(grid) if j < len(g) and re.fullmatch(r'[\d ,.]+', g[j] or 'x')]
    # a column whose last row is a total
    for j in range(w):
        v = [(i, x) for i, x in col(j) if x is not None]
        if len(v) < 4: continue
        head = [g[0].lower() for g in grid]
        tot = [i for i, g in enumerate(grid) if j < len(g) and re.match(r'\s*(total|overall|all)\b', (g[0] or '').lower())]
        for i in tot:
            x = dict(v).get(i)
            if x is None: continue
            s = sum(y for k, y in v if k != i and k > 0)
            if x and abs(s - x) > 0.5 and abs(s - x) / max(x, 1) < .5:
                out.append(('table total', f'{label} column {j}: rows add to {s:g}, the total row says {x:g}', ''))
    # a column of totals: the other numbers in the row must add up to it
    head = [(grid[0][j] if j < len(grid[0]) else '').lower() for j in range(w)]
    tj = [j for j, h in enumerate(head) if re.search(r'\b(total|all|overall|both)\b', h or '')]
    for j in tj:
        ok, bad = 0, []
        for g in grid[1:]:
            if j >= len(g): continue
            x = f(re.sub(r'[^\d.,-]', '', g[j] or ''))
            others = [f(re.sub(r'\[[^]]*\]|\([^)]*\)', '', c or '').strip()) for k, c in enumerate(g) if k not in (0, j)]
            others = [y for y in others if y is not None]
            if x is None or len(others) < 2 or any(y != int(y) for y in others + [x]): continue
            s = sum(others)
            if abs(s - x) < 0.5: ok += 1
            elif abs(s - x) / max(abs(x), 1) < .4:
                bad.append((g[0] or '', others, s, x))
        # only trust the rule when most of the table already obeys it
        if ok >= 3 and len(bad) <= max(1, ok // 4):
            for name, others, s, x in bad:
                out.append(('row total', f'{label} row "{name[:34]}": {" + ".join("%g" % y for y in others)} = {s:g}, printed {x:g}', ''))
    return out

def dor(rows, label=''):
    """For a table with two count pairs and an odds-ratio column, rebuild the ratio."""
    out = []
    for r in rows:
        pairs = [(f(m[1]), f(m[2])) for c in r for m in [re.fullmatch(r'\s*(\d[\d ,]*)\s*/\s*(\d[\d ,]*)\s*', c or '')] if m]
        nums = [f(c) for c in r if c and re.fullmatch(r'\s*\d+\.\d+\s*', c)]
        if len(pairs) == 2 and nums:
            (a, na), (c, nc) = pairs
            b, d = na - a, nc - c
            if min(b, d) < 0: continue
            want = ((a + .5) * (d + .5)) / ((b + .5) * (c + .5)) if min(a, b, c, d) == 0 else (a * d) / (b * c)
            near = [x for x in nums if abs(x - want) <= max(.05, .03 * want)]
            if not near:
                out.append(('odds ratio', f'{label} {r[0][:26]}: {a:g}/{na:g} vs {c:g}/{nc:g} gives {want:.2f}; no number in the row matches (row has {", ".join("%g" % x for x in nums)})', ''))
    return out

def pdf_tables(path, first=0, last=None):
    import pymupdf
    doc = pymupdf.open(path); out = []
    for i, page in enumerate(doc):
        if i < first or (last is not None and i > last): continue
        try: found = page.find_tables()
        except Exception: continue
        for k, t in enumerate(found.tables):
            rows = [[(c or '').strip() for c in r] for r in t.extract()]
            if len(rows) > 2: out.append((f'page {i + 1} table {k + 1}', rows))
    return out

def grade_rows(rows, label=''):
    """Cells like "555 100 51 9 368 66 ..." are N, 100%, then count/percent pairs.
    Every percent must match its count, and the counts must add up to N."""
    out = []
    for g in rows:
        for c in g:
            v = [f(x) for x in re.findall(r'\d+(?:\.\d+)?', c or '')]
            if len(v) < 6 or len(v) % 2 or v[1] not in (99.9, 100, 100.0): continue
            N = v[0]
            if not (20 <= N <= 100000) or N != int(N): continue
            pairs = [(v[i], v[i + 1]) for i in range(2, len(v), 2)]
            if any(n != int(n) or n > N for n, _ in pairs): continue
            bad = [(n, p) for n, p in pairs if abs(100 * n / N - p) > 1.01]
            s = sum(n for n, _ in pairs)
            name = (g[0] or '')[:30]
            if bad and len(bad) <= max(1, len(pairs) // 3):
                out.append(('percent in table', f'{label} "{name}": of {N:g}, {bad[0][0]:g} is {100 * bad[0][0] / N:.1f}%, printed {bad[0][1]:g}%', ''))
            elif not bad and abs(s - N) > 0 and abs(s - N) <= max(4, .03 * N):
                out.append(('counts vs total', f'{label} "{name}": the parts add to {s:g} but the row says {N:g}', ''))
    return out

def arm_totals(rows, label=''):
    """Where a table gives two groups and a combined figure, each number must add up."""
    out = []
    def vecs(cells): return [[f(x) for x in re.findall(r'\d+(?:\.\d+)?', c or '')] for c in cells]
    lines = [((g[0] or '')[:28], [v for v in vecs(g[1:]) if len(v) >= 5]) for g in rows]
    for name, vs in lines:
        if len(vs) != 3 or len({len(v) for v in vs}) != 1: continue
        a, b, t = vs
        if a[1] not in (100, 99.9): continue          # N, 100%, then count/percent pairs
        counts = [k for k in range(len(a)) if k % 2 == 0] + ([len(a) - 1] if len(a) % 2 else [])
        ok = [k for k in counts if abs(a[k] + b[k] - t[k]) < .5]
        if len(ok) < .6 * len(counts) or len(ok) == len(counts): continue
        for k in counts:
            if k in ok or a[k] in (100, 99.9) or t[k] in (100, 99.9): continue
            if abs(a[k] + b[k] - t[k]) <= max(3, .05 * max(t[k], 1)):
                out.append(('groups vs total', f'{label} "{name}" number {k + 1}: {a[k]:g} + {b[k]:g} = {a[k] + b[k]:g}, the combined column says {t[k]:g}', ''))
    return out

def read(path):
    if path.endswith('.pdf'):
        import pymupdf
        doc = pymupdf.open(path)
        return '\n'.join(p.get_text('text', sort=True) for p in doc), pdf_tables(path)
    if path.endswith('.xml'):
        from lxml import etree
        T = etree.parse(path); text = ' '.join(T.getroot().itertext()); tabs = []
        for wrap in T.iter('table-wrap'):
            lab = (wrap.findtext('label') or '').strip()
            tabs.append((lab, [[' '.join(''.join(td.itertext()).split()) for td in tr] for tr in wrap.iter('tr')]))
        return text, tabs
    return open(path, errors='ignore').read(), []

if __name__ == '__main__':
    for path in sys.argv[1:]:
        text, tabs = read(path); hits = []
        hits += fractions(text) + intervals(text)
        for lab, rows in tabs: hits += tables(rows, lab) + dor(rows, lab) + grade_rows(rows, lab) + arm_totals(rows, lab)
        print(f'== {path}: {len(hits)} to look at')
        for kind, say, quote in hits[:40]: print(f'   [{kind}] {say}' + (f'  <<{quote}>>' if quote else ''))
