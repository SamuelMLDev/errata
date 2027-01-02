"""Errata deep scan: every check that can be made from the paper itself, with no AI and no cost.

    python scan.py paper.pdf [more.pdf ...]        one line per thing to look at
    python scan.py --json paper.pdf               machine-readable

Takes a PDF or a PMC XML file. Reads the body, the tables, the abstract and the reference list,
then rebuilds every number it can and reports the ones that do not add up.
Nothing in a paper is ever run or obeyed: it is only ever read as text."""
import sys, re, json, math, os

# ---------- small helpers ----------
def f(s):
    if s is None: return None
    s = str(s).replace(',', '').replace(' ', '').replace('\u2212', '-').replace('\u2013', '-').replace('\u2009', '')
    try: return float(s)
    except ValueError: return None

def squash(s): return re.sub(r'\s+', ' ', s or '').strip()

def tidy(s):
    """Journals differ: Lancet titles use a middle dot for the decimal point, and several
    kinds of dash and space appear where a minus sign or an ordinary space is meant."""
    s = s or ''
    s = re.sub(r'(?<=\d)\s*[\u00b7\u2022\u2219\u00B7]\s*(?=\d)', '.', s)
    s = re.sub(r'[\u2212\u2013\u2012](?=\d)', '-', s)
    s = s.replace('\u2009', ' ').replace('\u00a0', ' ').replace('\ufeff', '')
    return s
def near(t, i, w=110): return squash(t[max(0, i - w): i + w])

def norm_pdf(x): return math.exp(-x * x / 2) / math.sqrt(2 * math.pi)

def p_from(kind, stat, df1, df2=None):
    """p-value from a test statistic, two-sided where that is the convention."""
    try: from scipy import stats
    except Exception: return None
    try:
        if kind == 't': return 2 * stats.t.sf(abs(stat), df1)
        if kind == 'r': return 2 * stats.t.sf(abs(stat) * math.sqrt(df1 / max(1e-9, 1 - stat * stat)), df1)
        if kind == 'f': return stats.f.sf(stat, df1, df2)
        if kind in ('chi2', 'chisq'): return stats.chi2.sf(stat, df1)
        if kind == 'z': return 2 * stats.norm.sf(abs(stat))
    except Exception: return None
    return None

def report(kind, weight, say, where='', quote=''):
    return {'check': kind, 'weight': weight, 'say': say, 'where': where, 'quote': quote[:240]}

# ---------- reading a paper ----------
def read(path):
    """-> text, tables [(label, rows)], abstract, references [(n, surname, year, title)]"""
    if path.endswith('.xml'): return read_xml(path)
    if path.endswith('.pdf'): return read_pdf(path)
    t = tidy(open(path, errors='ignore').read()); return t, [], '', refs_from_text(t)

def read_pdf(path):
    import pymupdf
    doc = pymupdf.open(path)
    text = tidy('\n'.join(p.get_text('text', sort=True) for p in doc))
    tabs = []
    for i, page in enumerate(doc):
        try: found = page.find_tables()
        except Exception: continue
        for k, t in enumerate(found.tables):
            rows = [[tidy((c or '').strip()) for c in r] for r in t.extract()]
            if len(rows) > 2: tabs.append((f'page {i + 1} table {k + 1}', rows))
    m = re.search(r'\bAbstract\b(.{200,4000}?)(\n\s*(Introduction|Background|Keywords|1\s*\|)\b)', text, re.S | re.I)
    abstract = squash(m[1]) if m else squash(text[:2500])
    refs = refs_from_text(text)
    return text, tabs, abstract, refs

def read_xml(path):
    from lxml import etree
    T = etree.parse(path); root = T.getroot()
    text = tidy(' '.join(root.itertext()))
    tabs = []
    for w in root.iter('table-wrap'):
        lab = squash(w.findtext('label') or '') or 'table'
        rows = [[tidy(squash(''.join(td.itertext()))) for td in tr] for tr in w.iter('tr')]
        if len(rows) > 1: tabs.append((lab, rows))
    ab = root.find('.//abstract')
    abstract = tidy(squash(' '.join(ab.itertext()))) if ab is not None else ''
    refs = []
    for i, r in enumerate(root.iter('ref'), 1):
        whole = squash(' '.join(r.itertext()))
        sn = r.find('.//surname')
        year = (r.findtext('.//year') or '')
        ttl = squash(r.findtext('.//article-title') or '')
        if not sn2(sn) and whole:
            m = re.match(r'\s*\d*\s*([A-Z][A-Za-z\u00C0-\u024F\'\u2010-]{2,})', whole)
            surname = m[1] if m else ''
        else: surname = sn2(sn)
        if not year:
            y = re.search(r'\b(19|20)\d{2}\b', whole); year = y[0] if y else ''
        refs.append((i, surname, year, ttl or whole[:120]))
    return text, tabs, abstract, refs

def sn2(e): return squash(e.text) if e is not None and e.text else ''

def refs_from_text(text):
    """Numbered reference list at the end of a PDF."""
    tail = text[int(len(text) * .45):]
    m = re.search(r'\n\s*(References|REFERENCES|Bibliography)\s*\n', tail)
    if not m: return []
    body = tail[m.end():]
    refs = []
    for mm in re.finditer(r'(?m)^[ \t]*(\d{1,3})[.)]?[ \t]{1,8}([A-Za-z][^\n]{12,400})', body):
        n = int(mm[1]); line = squash(mm[2])
        s = re.match(r"((?:van |de |von |del |di )?[A-Z][A-Za-z\u00C0-\u024F'\u2010-]{2,})", line)
        y = re.search(r'\b(19|20)\d{2}\b', line)
        if 1 <= n <= 400: refs.append((n, s[1] if s else '', y[0] if y else '', line[:140]))
    seen, out = set(), []
    for r in refs:
        if r[0] in seen: continue
        seen.add(r[0]); out.append(r)
    return out

# ---------- 1. percentages, fractions and intervals in running text ----------
def check_fractions(text, **_):
    out = []
    for m in re.finditer(r'(?<![\d.,])(\d[\d,]*\d|\d)\s*/\s*(\d[\d,]*\d|\d)\s*[(\[]\s*(?<![\d.])(\d+(?:\.\d+)?)\s*%\s*[)\]]', text):
        a, b, p = f(m[1]), f(m[2]), f(m[3])
        if not b or a is None or a > b or b < 8: continue
        got = 100 * a / b
        slack = 1.0 if '.' not in m[3] else 0.06 + 0.004 * p   # papers that print whole percentages are rounding
        if abs(got - p) > slack:
            out.append(report('percentage', 3, f'{m[1]}/{m[2]} is {got:.1f}%, printed {p:g}%', quote=near(text, m.start())))
    return out

def check_intervals(text, **_):
    out = []
    pat = re.compile(r'(?<![\d.])(-?\d+(?:\.\d+)?)\s*(?:%\s*)?\(\s*((?:95|99|90)\s*%\s*)?((?:CI|confidence interval)\s*)?[:=\s]*'
                     r'(-?\d+(?:\.\d+)?)\s*(?:to|[-\u2013\u2212])\s*(-?\d+(?:\.\d+)?)\s*\)', re.I)
    for m in pat.finditer(text):
        e, lo, hi = f(m[1]), f(m[4]), f(m[5])
        marked = bool(m[2] or m[3])
        if None in (e, lo, hi) or lo > hi: continue
        if not marked and not all('.' in x for x in (m[1], m[4], m[5])): continue
        if not (lo - 1e-9 <= e <= hi + 1e-9):
            if lo - 1e-9 <= -e <= hi + 1e-9:
                out.append(report('sign', 2, f'{e:g} is written without a minus sign but its interval {lo:g} to {hi:g} is negative',
                                  quote=near(text, m.start())))
            else:
                out.append(report('interval', 4, f'{e:g} lies outside its own interval {lo:g} to {hi:g}', quote=near(text, m.start())))
    return out

def check_interval_width(text, **_):
    """A ratio's interval should sit roughly evenly around the estimate on a log scale."""
    out = []
    for m in re.finditer(r'\b(?:OR|HR|RR|odds ratio|hazard ratio|risk ratio)\s*[=:of ]*\s*(\d+\.\d+)\s*'
                         r'[(\[]\s*(?:95|99)?\s*%?\s*(?:CI)?[:=\s]*(\d+\.\d+)\s*(?:to|[-\u2013,])\s*(\d+\.\d+)\s*[)\]]', text, re.I):
        e, lo, hi = f(m[1]), f(m[2]), f(m[3])
        if None in (e, lo, hi) or min(e, lo, hi) <= 0 or lo > hi: continue
        if not (lo <= e <= hi):
            continue  # already caught above
        a, b = math.log(e / lo), math.log(hi / e)
        if max(a, b) > 3.2 * max(1e-6, min(a, b)) and max(a, b) > .35:
            out.append(report('lopsided interval', 2,
                              f'{e:g} ({lo:g} to {hi:g}) is far from even on a log scale, which usually means a mistyped bound',
                              quote=near(text, m.start())))
    return out

# ---------- 2. GRIM: is that mean even possible? ----------
def check_grim(text, **_):
    out = []
    for m in re.finditer(r'(?:mean|average)[^.\n]{0,60}?(?<![\d.])(\d{1,3}\.\d{1,2})(?![\d])[^.\n]{0,120}?\b[nN]\s*=\s*(\d{1,4})\b', text, re.I):
        mean, n = f(m[1]), int(m[2])
        if mean is None or not (2 <= n <= 200): continue
        dec = len(m[1].split('.')[1])
        if dec > 2: continue
        best = min(abs(round(mean * n) / n - mean), abs((round(mean * n) + 1) / n - mean), abs((round(mean * n) - 1) / n - mean))
        if best > .5 * 10 ** -dec + 1e-12:
            out.append(report('impossible mean', 5,
                              f'a mean of {mean:g} cannot come from whole numbers in {n} people (nearest possible differs by {best:.4f})',
                              quote=near(text, m.start(), 150)))
    return out

# ---------- 3. statcheck: does the p-value match its own test statistic? ----------
def check_stats(text, **_):
    out = []
    pat = re.compile(r'\b(t|F|r|z|chi2|\u03c72|X2)\s*\(\s*(\d+(?:\.\d+)?)\s*(?:,\s*(\d+(?:\.\d+)?)\s*)?\)\s*=\s*(-?\d+(?:\.\d+)?)'
                     r'[^.\n]{0,40}?\bp\s*(<|>|=|\u2264|\u2265)\s*(\.\d+|\d?\.?\d+)', re.I)
    for m in pat.finditer(text):
        kind = m[1].lower().replace('\u03c72', 'chi2').replace('x2', 'chi2')
        df1, df2, stat = f(m[2]), f(m[3]), f(m[4])
        rel, claim = m[5], f(m[6])
        if None in (df1, stat, claim) or claim > 1: continue
        if kind == 'f' and df2 is None: continue
        p = p_from(kind, stat, df1, df2)
        if p is None: continue
        ok = (p < claim + 1e-9) if rel in '<\u2264' else (p > claim - 1e-9) if rel in '>\u2265' else abs(p - claim) <= max(.0005, .101 * claim)
        if not ok:
            flip = (p < .05) != (claim < .05 if rel in '=<\u2264' else p < .05)
            out.append(report('p-value', 5 if flip else 3,
                              f'{m[1]}({m[2]}{"," + m[3] if m[3] else ""}) = {stat:g} gives p = {p:.4g}, printed p {rel} {m[6]}'
                              + ('  — and that changes whether it is significant' if flip else ''),
                              quote=near(text, m.start(), 130)))
    return out

# ---------- 4. thresholds written two ways ----------
def check_thresholds(text, **_):
    out, seen = [], {}
    for m in re.finditer(r'([<>]=?|\u2265|\u2264|\u003e|\u003c)\s*(\d{1,4}(?:\.\d+)?)\s*'
                         r'(years?|y\b|kPa|mg|mmol/L|IU/L|U/L|units?/week|days?|weeks?|months?|%)', text):
        sign = {'>=': '\u2265', '<=': '\u2264'}.get(m[1], m[1])
        key = (m[2], m[3].rstrip('s').lower())
        seen.setdefault(key, {}).setdefault(sign, []).append(m.start())
    for (num, unit), signs in seen.items():
        for a, b in (('>', '\u2265'), ('<', '\u2264')):
            if a in signs and b in signs and min(len(signs[a]), len(signs[b])) >= 1 and len(signs[a]) + len(signs[b]) >= 3:
                out.append(report('threshold', 3,
                                  f'the same cut-off is written both "{a}{num} {unit}" and "{b}{num} {unit}" '
                                  f'({len(signs[a])} and {len(signs[b])} times), so someone exactly at {num} falls on different sides',
                                  quote=near(text, signs[b][0])))
    # several cut-offs behaving the same way is a way of labelling bands, not a slip
    if len(out) > 2: return []
    return out

# ---------- 5. the same measure given in two units ----------
UNITS = r'(IU/mL|IU/L|U/L|U/mL|mg/dL|mmol/L|\u00b5mol/L|umol/L|g/L|ng/mL|mg/L|mg/m2|mg/kg|\u00b5g/kg|mcg/kg)'
def check_units(text, **_):
    """The same kind of measurement given in two different units somewhere in the paper."""
    out, where = [], {}
    for m in re.finditer(r'\d[\d.,]*\s*' + UNITS, text):
        where.setdefault(m[1].replace(' ', ''), []).append(m.start())
    fam = {}
    for u, hits in where.items():
        top = re.split(r'/', u)[0].lower().rstrip('s')
        fam.setdefault(top, []).append((u, hits))
    for top, us in fam.items():
        if len(us) < 2: continue
        us.sort(key=lambda x: -len(x[1]))
        main, rest = us[0], us[1:]
        for u, hits in rest:
            if len(main[1]) >= 3 and len(hits) <= 1:
                out.append(report('unit', 4,
                                  f'this paper uses {main[0]} {len(main[1])} times but {u} {len(hits)} time(s) — '
                                  f'check the odd one out', quote=near(text, hits[0], 120)))
    return out

def check_repeated_quantity(text, **_):
    """A named thing given two different amounts in the same unit, for example a regimen's dose."""
    out, by = [], {}
    for m in re.finditer(r'\b([A-Z][A-Za-z0-9\-]{3,18})\b[^.\n]{0,70}?(?<![\d.])(\d{1,4}(?:\.\d)?)\s*'
                         r'(mg/m2|mg/m 2|mg/kg|mg|kPa|mmol/L|IU/L|U/L)', text):
        label = m[1].lower()
        if label in ('table', 'figure', 'the', 'this', 'these', 'patients', 'median', 'mean', 'total', 'grade'): continue
        by.setdefault((label, m[3].replace(' ', '')), {}).setdefault(m[2], []).append(m.start())
    for (label, unit), vals in by.items():
        if len(vals) < 2: continue
        counts = sorted(vals.items(), key=lambda kv: -len(kv[1]))
        if len(counts[0][1]) >= 2 and len(counts[1][1]) == 1 and len(vals) == 2:
            a, b = counts[0][0], counts[1][0]
            if f(a) and f(b) and (abs(f(a) - f(b)) / max(f(a), f(b))) > .08:
                out.append(report('amount', 3,
                                  f'"{label}" is given as {a} {unit} {len(counts[0][1])} times and as {b} {unit} once',
                                  quote=near(text, counts[1][1][0], 120)))
    return out

# ---------- 6. the abstract against the body ----------
def check_abstract(text, abstract=None, **_):
    out = []
    if not abstract or len(abstract) < 120:
        m = re.search(r'\bAbstract\b(.{200,4000}?)(?=\n\s*(Introduction|Background|Keywords|1\s*\|)\b)', text, re.S | re.I)
        abstract = squash(m[1]) if m else squash(text[:2200])
    if not abstract or len(abstract) < 120: return out
    body = text[len(abstract):] if text.startswith(abstract[:60]) else text
    bodynums = set(re.findall(r'(?<![\w.])(\d{1,3}(?:\.\d{1,2})?)(?![\w.])', body))
    for m in re.finditer(r'(?<![\w.])(\d{1,3}\.\d{1,2}|\d{1,3})(?![\w.])\s*(%|months?|mg|points?|kPa)', abstract):
        n = m[1]
        if len(n) < 2: continue
        if n in bodynums: continue
        near_txt = near(abstract, m.start(), 70)
        if re.search(r'\b(19|20)\d{2}\b', near_txt): continue
        out.append(report('abstract', 2, f'{n}{(" " + m[2]) if m[2] else ""} appears in the abstract but nowhere in the rest of the paper', quote=near_txt))
    return out[:6]

# ---------- 7. table arithmetic ----------
def cells(r): return [c if c is not None else '' for c in r]

def check_tables(tabs, **_):
    out = []
    for label, rows in tabs:
        grid = [cells(r) for r in rows if any(cells(r))]
        if len(grid) < 3: continue
        w = max(len(r) for r in grid)
        num = lambda s: f(re.sub(r'[^\d.,\-]', '', s or '')) if re.search(r'\d', s or '') else None
        # a row of totals
        for j in range(w):
            v = [(i, num(g[j])) for i, g in enumerate(grid) if j < len(g)]
            v = [(i, x) for i, x in v if x is not None]
            if len(v) < 4: continue
            for i, g in enumerate(grid):
                if not re.match(r'\s*(total|overall|all)\b', (g[0] or '').lower()): continue
                x = dict(v).get(i)
                if x is None: continue
                s = sum(y for k, y in v if k != i and k > 0)
                if x and abs(s - x) > .5 and abs(s - x) / max(x, 1) < .5:
                    out.append(report('table total', 4, f'{label}, column {j + 1}: the rows add to {s:g} but the total row says {x:g}'))
        # a column of totals
        head = [(grid[0][j] if j < len(grid[0]) else '').lower() for j in range(w)]
        for j in [j for j, h in enumerate(head) if re.search(r'\b(total|all|overall|both)\b', h or '')]:
            ok, bad = 0, []
            for g in grid[1:]:
                if j >= len(g): continue
                x = num(g[j])
                others = [num(re.sub(r'\[[^]]*\]|\([^)]*\)', '', c or '')) for k, c in enumerate(g) if k not in (0, j)]
                others = [y for y in others if y is not None]
                if x is None or len(others) < 2 or any(y != int(y) for y in others + [x]): continue
                s = sum(others)
                if abs(s - x) < .5: ok += 1
                elif abs(s - x) / max(abs(x), 1) < .4: bad.append((g[0] or '', others, s, x))
            if ok >= 3 and len(bad) <= max(1, ok // 4):
                for name, others, s, x in bad:
                    out.append(report('row total', 4, f'{label}, row "{squash(name)[:34]}": {" + ".join("%g" % y for y in others)} = {s:g}, printed {x:g}'))
    return out

def check_group_totals(tabs, **_):
    """Two groups and a combined figure in the same row: each number must add up."""
    out = []
    for label, rows in tabs:
        for g in rows:
            g = cells(g)
            vs = [[f(x) for x in re.findall(r'\d+(?:\.\d+)?', c or '')] for c in g[1:]]
            vs = [v for v in vs if len(v) >= 5]
            if len(vs) != 3 or len({len(v) for v in vs}) != 1: continue
            a, b, t = vs
            if a[1] not in (100, 99.9) or len(a) > 15: continue
            idx = [k for k in range(len(a)) if k % 2 == 0] + ([len(a) - 1] if len(a) % 2 else [])
            ok = [k for k in idx if abs(a[k] + b[k] - t[k]) < .5]
            if len(ok) < .6 * len(idx) or len(ok) == len(idx): continue
            for k in idx:
                if k in ok or a[k] in (100, 99.9) or t[k] in (100, 99.9): continue
                if abs(a[k] + b[k] - t[k]) <= max(3, .05 * max(t[k], 1)):
                    out.append(report('groups vs total', 4,
                                      f'{label}, row "{squash(g[0])[:30]}", number {k + 1}: {a[k]:g} + {b[k]:g} = {a[k] + b[k]:g}, the combined column says {t[k]:g}'))
    return out

def check_counts_and_percents(tabs, **_):
    """Cells like "555 100 51 9 368 68 ..." are N, 100%, then count/percent pairs."""
    out = []
    for label, rows in tabs:
        for g in rows:
            for c in cells(g):
                v = [f(x) for x in re.findall(r'\d+(?:\.\d+)?', c or '')]
                if len(v) < 6 or v[1] not in (99.9, 100): continue
                N = v[0]
                if not (20 <= N <= 100000) or N != int(N): continue
                tail = v[2:]
                miss = tail.pop() if len(tail) % 2 else 0
                pairs = [(tail[i], tail[i + 1]) for i in range(0, len(tail), 2)]
                if any(n != int(n) or n > N for n, _ in pairs): continue
                for den in (N, N - miss):
                    if den <= 0: continue
                    bad = [(n, p) for n, p in pairs if abs(100 * n / den - p) > 1.01]
                    if not bad: break
                if bad and len(bad) <= max(1, len(pairs) // 3):
                    n, p = bad[0]
                    out.append(report('percent in table', 3,
                                      f'{label}, "{squash(g[0])[:30]}": {n:g} of {N:g} is {100 * n / N:.1f}%, printed {p:g}%'))
                s = sum(n for n, _ in pairs) + miss
                if not bad and 0 < abs(s - N) <= max(4, .03 * N):
                    out.append(report('counts vs total', 3, f'{label}, "{squash(g[0])[:30]}": the parts add to {s:g} but the row says {N:g}'))
    return out

def check_odds(tabs, **_):
    """A table with two count pairs and a ratio column: rebuild the ratio."""
    out = []
    for label, rows in tabs:
        for r in rows:
            r = cells(r)
            pairs = [(f(m[1]), f(m[2])) for c in r for m in [re.fullmatch(r'\s*(\d[\d ,]*)\s*/\s*(\d[\d ,]*)\s*', c or '')] if m]
            nums = [f(c) for c in r if c and re.fullmatch(r'\s*\d+\.\d+\s*', c)]
            if len(pairs) != 2 or not nums: continue
            (a, na), (c, nc) = pairs; b, d = na - a, nc - c
            if min(b, d) < 0: continue
            want = ((a + .5) * (d + .5)) / ((b + .5) * (c + .5)) if min(a, b, c, d) == 0 else (a * d) / (b * c)
            if not [x for x in nums if abs(x - want) <= max(.05, .03 * want)]:
                out.append(report('odds ratio', 5,
                                  f'{label}, "{squash(r[0])[:26]}": {a:g}/{na:g} against {c:g}/{nc:g} gives {want:.2f}, '
                                  f'but no number in the row matches (the row has {", ".join("%g" % x for x in nums)})'))
    return out

# ---------- 8. rebuilding a meta-analysis from its own forest plot ----------
def pool(ests):
    """Random-effects (DerSimonian-Laird) on the log scale. ests = [(estimate, low, high)]"""
    y = []
    for e, lo, hi in ests:
        if min(e, lo, hi) <= 0 or lo > hi: return None
        y.append((math.log(e), (math.log(hi) - math.log(lo)) / 3.9199))
    if len(y) < 3: return None
    w = [1 / s ** 2 for _, s in y]
    fe = sum(wi * yi for (yi, _), wi in zip(y, w)) / sum(w)
    Q = sum(wi * (yi - fe) ** 2 for (yi, _), wi in zip(y, w)); k = len(y)
    C = sum(w) - sum(wi ** 2 for wi in w) / sum(w)
    t2 = max(0.0, (Q - (k - 1)) / C) if C else 0.0
    w2 = [1 / (s ** 2 + t2) for _, s in y]
    m = sum(wi * yi for (yi, _), wi in zip(y, w2)) / sum(w2); se = (1 / sum(w2)) ** .5
    I2 = max(0.0, (Q - (k - 1)) / Q) * 100 if Q > 0 else 0.0
    return math.exp(m), math.exp(m - 1.96 * se), math.exp(m + 1.96 * se), Q, I2, k

def check_pooled(text, tabs=(), **_):
    """Rebuild a meta-analysis from its own forest plot. Only for ratios, where pooling on the
    log scale is right; a pooled figure outside the range of its own studies is impossible."""
    out = []
    RATIO = re.compile(r'\b(odds ratio|hazard ratio|risk ratio|rate ratio|\bOR\b|\bHR\b|\bRR\b|\bDOR\b)', re.I)
    for label, rows in tabs:
        head = ' '.join(' '.join(cells(r)) for r in rows[:3])
        if not RATIO.search(head) and not RATIO.search(label): continue
        got = []
        for r in rows:
            joined = ' '.join(cells(r))
            m = re.search(r'(?<![\d.])(\d+\.\d+)\s*[\[(]\s*(\d+\.\d+)\s*[,\u2013-]\s*(\d+\.\d+)\s*[\])]', joined)
            if m and f(m[2]) <= f(m[1]) <= f(m[3]): got.append((squash(cells(r)[0])[:26], f(m[1]), f(m[2]), f(m[3])))
        if len(got) < 5: continue
        tot = [i for i, g in enumerate(got) if re.search(r'pooled|overall|summary|random|fixed|\btotal\b', g[0].lower())]
        if not tot or tot[-1] != len(got) - 1: continue          # the pooled figure must be the last line
        studies = [g for i, g in enumerate(got) if i not in tot]
        if len(studies) < 4: continue
        name, pe, plo, phi = got[tot[-1]]
        lo_s, hi_s = min(g[1] for g in studies), max(g[1] for g in studies)
        if not (lo_s <= pe <= hi_s):
            out.append(report('pooled outside its studies', 5,
                              f'{label}: the pooled figure {pe:g} ({plo:g} to {phi:g}) lies outside the range of the '
                              f'{len(studies)} studies it summarises ({lo_s:g} to {hi_s:g}), which a weighted average cannot do'))
            continue
        r = pool([(e, lo, hi) for _, e, lo, hi in studies])
        if not r: continue
        m2, lo2, hi2, Q, I2, k = r
        off = abs(math.log(m2) - math.log(pe)) / max(1e-9, abs(math.log(pe)) or 1)
        crosses = (lo2 - 1) * (plo - 1) < 0
        if crosses and off > .12:
            out.append(report('pooled result', 4,
                              f'{label}: rebuilding the {k} studies gives {m2:.2f} ({lo2:.2f} to {hi2:.2f}) where the paper '
                              f'prints {pe:.2f} ({plo:.2f} to {phi:.2f}) — the rebuilt interval falls on the other side of 1'))
    return out

# ---------- 9. baseline tables that look too tidy (a Carlisle-style look) ----------
def check_baseline(tabs, **_):
    out = []
    try: from scipy import stats
    except Exception: return out
    for label, rows in tabs:
        flat = ' '.join(' '.join(cells(r)) for r in rows).lower()
        if not re.search(r'baseline|characteristic|demograph', flat): continue
        ps = []
        for r in rows:
            for c in cells(r):
                m = re.fullmatch(r'\s*(?:p\s*[=]\s*)?(0?\.\d{2,3})\s*', c or '')
                if m: ps.append(f(m[1]))
        ps = [p for p in ps if 0 < p < 1]
        if len(ps) < 8: continue
        d, pv = stats.kstest(ps, 'uniform')
        if pv < .02:
            side = 'crowded towards 1' if sum(ps) / len(ps) > .6 else 'crowded towards 0' if sum(ps) / len(ps) < .4 else 'oddly spread'
            out.append(report('baseline spread', 4,
                              f'{label}: the {len(ps)} baseline p-values are {side} (uniformity test p = {pv:.3g}). '
                              f'In a properly randomised trial they should be spread evenly'))
    return out

# ---------- 10. does the citation number point at the paper being named? ----------
def check_citations(text, refs=(), **_):
    out = []
    if len(refs) < 5: return out
    by = {n: (s, y) for n, s, y, _ in refs}
    for m in re.finditer(r"\b([A-Z][A-Za-z\u00C0-\u024F'\u2010-]{2,})\s*(?:et al\.?|and colleagues)?\s*"
                         r"\(?((?:19|20)\d{2})\)?\s*[,;]?\s*\(?\[?\s*(\d{1,3})\s*\]?\)?(?![\d.%])", text):
        name, year, n = m[1], m[2], int(m[3])
        if n not in by: continue
        surname, ryear = by[n]
        if not surname or len(surname) < 3: continue
        if name.lower() == surname.lower(): continue
        if ryear and year and abs(int(ryear) - int(year)) <= 1 and name.lower()[:4] == surname.lower()[:4]: continue
        # only complain when the right reference plainly exists elsewhere in the list
        better = [k for k, (s2, y2) in by.items() if s2 and s2.lower() == name.lower() and (not year or y2 == year)]
        if better and n not in better:
            out.append(report('citation', 4,
                              f'"{name} ({year})" is cited as reference {n}, which is {surname} {ryear}; '
                              f'{name} {year} is reference {better[0]}', quote=near(text, m.start(), 90)))
    seen, keep = set(), []
    for o in out:
        if o['say'] in seen: continue
        seen.add(o['say']); keep.append(o)
    return keep

# ---------- 11. reviews: the same patients counted twice ----------
def check_duplicates(text, tabs=(), **_):
    out = []
    if not re.search(r'meta-?analysis|systematic review|pooled', text[:4000], re.I): return out
    studies = []
    for label, rows in tabs:
        for r in rows:
            c = squash(cells(r)[0] if cells(r) else '')
            m = re.match(r"([A-Z][A-Za-z\u00C0-\u024F'\u2010-]{2,})[^()]{0,24}\((\d{4})\)", c)
            if m: studies.append((m[1], int(m[2]), label))
    names = {}
    for s, y, lab in studies: names.setdefault(s, []).append(y)
    for s, ys in names.items():
        if len(ys) > 1 and max(ys) - min(ys) <= 6:
            out.append(report('same cohort?', 3,
                              f'{s} appears {len(ys)} times ({", ".join(str(y) for y in sorted(ys))}). '
                              f'Check these are different patients and not one cohort reported more than once'))
    return out

# ---------- running them all ----------
CHECKS = [check_repeated_quantity, check_fractions, check_intervals, check_interval_width, check_grim, check_stats, check_thresholds,
          check_units, check_abstract, check_tables, check_group_totals, check_counts_and_percents,
          check_odds, check_pooled, check_baseline, check_citations, check_duplicates]

def scan(path):
    text, tabs, abstract, refs = read(path)
    found = []
    for c in CHECKS:
        try: found += c(text=text, tabs=tabs, abstract=abstract, refs=refs) or []
        except Exception as e: found.append(report('check failed', 0, f'{c.__name__}: {type(e).__name__} {e}'))
    seen, keep = set(), []
    for x in sorted(found, key=lambda x: -x['weight']):
        k = (x['check'], x['say'])
        if k in seen: continue
        seen.add(k); keep.append(x)
    return {'paper': os.path.basename(path), 'pages_of_text': len(text), 'tables': len(tabs),
            'references': len(refs), 'found': keep}

def main(argv):
    asjson = '--json' in argv
    paths = [a for a in argv if not a.startswith('--')]
    allout = []
    for p in paths:
        r = scan(p); allout.append(r)
        if asjson: continue
        print(f"\n=== {r['paper']}: {len(r['found'])} to look at  "
              f"({r['tables']} tables, {r['references']} references read)")
        for x in r['found']:
            print(f"  [{x['check']}] {x['say']}")
            if x['quote']: print(f"        ...{x['quote']}...")
    if asjson: print(json.dumps(allout, ensure_ascii=False, indent=1))

if __name__ == '__main__': main(sys.argv[1:])

# ---------- 12. is that interval really the level it says? ----------
def check_ci_level(text, **_):
    """From a difference and its p-value you can work out the spread, and so which interval it is."""
    out = []
    try: from scipy import stats
    except Exception: return out
    pat = re.compile(r'(-?\d+\.\d+)\s*(?:%|percentage points?)?\s*[(\[]\s*(?:(\d{2})\s*%\s*)?(?:CI)?[:=\s]*'
                     r'(-?\d+\.\d+)\s*(?:to|[\u2013,-])\s*(-?\d+\.\d+)\s*[)\]][^.\n]{0,80}?p\s*[=<]\s*(0?\.\d+)', re.I)
    for m in pat.finditer(text):
        e, said, lo, hi, p = f(m[1]), m[2], f(m[3]), f(m[4]), f(m[5])
        if None in (e, lo, hi, p) or not (0 < p < .5) or lo >= hi or not (lo <= e <= hi): continue
        if abs((hi - e) - (e - lo)) > .12 * (hi - lo): continue   # lopsided: a ratio, so this test does not apply
        z = stats.norm.isf(p / 2)
        if z <= 0: continue
        se = abs(e) / z
        if se <= 0: continue
        half = (hi - lo) / 2
        level = 2 * stats.norm.sf(half / se)          # the tail left outside this interval
        got = round(100 * (1 - level))
        if said and abs(got - int(said)) >= 3:
            out.append(report('interval level', 4,
                              f'{e:g} ({lo:g} to {hi:g}) with p = {p:g} is about a {got}% interval, but it is labelled {said}%',
                              quote=near(text, m.start(), 120)))
    return out

# ---------- 13. the same fraction given two different percentages ----------
def check_repeat_fraction(text, **_):
    out, by = [], {}
    for m in re.finditer(r'(?<![\d.])(\d[\d ,]*)\s*/\s*(\d[\d ,]*)\s*\(?\s*(?<![\d.])(\d+(?:\.\d+)?)\s*%', text):
        by.setdefault((m[1].strip(), m[2].strip()), []).append((m[3], m.start()))
    for (a, b), hits in by.items():
        vals = {h[0] for h in hits}
        if len(vals) > 1:
            out.append(report('same fraction', 3, f'{a}/{b} is given as {" and ".join(sorted(vals))}%  in different places',
                              quote=near(text, hits[0][1])))
    return out

CHECKS += [check_ci_level, check_repeat_fraction]

# ---------- 14. a spread that cannot fit its own range ----------
def check_sd_range(text, **_):
    out = []
    for m in re.finditer(r'(\d+(?:\.\d+)?)\s*(?:\u00b1|\+/-|\+-)\s*(\d+(?:\.\d+)?)[^.\n]{0,60}?'
                         r'\(?\s*range[:,\s]*(\d+(?:\.\d+)?)\s*(?:to|[-\u2013])\s*(\d+(?:\.\d+)?)', text, re.I):
        mean, sd, lo, hi = f(m[1]), f(m[2]), f(m[3]), f(m[4])
        if None in (mean, sd, lo, hi) or hi <= lo or sd <= 0: continue
        if sd > (hi - lo) / 2 + 1e-9:
            out.append(report('spread', 4,
                              f'a standard deviation of {sd:g} cannot come from values between {lo:g} and {hi:g} '
                              f'(the largest possible is {(hi - lo) / 2:g})', quote=near(text, m.start(), 130)))
        if not (lo - 1e-9 <= mean <= hi + 1e-9):
            out.append(report('spread', 4, f'a mean of {mean:g} lies outside its own range of {lo:g} to {hi:g}',
                              quote=near(text, m.start(), 130)))
    return out

# ---------- 15. percentages in a column that should come to 100 ----------
def check_percent_columns(tabs, **_):
    out = []
    for label, rows in tabs:
        grid = [cells(r) for r in rows]
        if len(grid) < 4: continue
        w = max((len(r) for r in grid), default=0)
        for j in range(w):
            vals = []
            for g in grid[1:]:
                if j >= len(g): continue
                m = re.fullmatch(r'\s*(\d{1,3}(?:\.\d)?)\s*%?\s*', g[j] or '')
                if m: vals.append(f(m[1]))
            if len(vals) < 3 or any(v is None or v > 100 for v in vals): continue
            s = sum(vals)
            if 90 < s < 110 and abs(s - 100) > 1.2:
                out.append(report('percentages', 2, f'{label}, column {j + 1}: the percentages come to {s:g}, not 100'))
    return out

CHECKS += [check_sd_range, check_percent_columns]
