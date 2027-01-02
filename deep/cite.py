"""Checks papers against other papers. 1: does the cited paper really say that? 2: who repeats the same mistake? 3: is a picture used in two papers?
   Reading is done on Modal, and stops by itself at the cap. Text from papers is only ever data."""
import modal, time, json, re, os, math, collections
import deep
GPU, CPUS, MEM = 'H100', 8, 32768; CARDS = int(os.getenv('CITE_CARDS', '5')); RATE = 0.001192 + CPUS * 0.00002 + MEM / 1024 * 0.000004; CAP = float(os.getenv('CITE_CAP', '15'))
app = modal.App('errata-cite'); book = modal.Dict.from_name('errata-cite', create_if_missing=True)
image = deep.image.add_local_python_source('deep', 'cite')
cpu_image = modal.Image.debian_slim(python_version='3.12').uv_pip_install('pymupdf', 'numpy', 'opencv-python-headless', 'requests').add_local_python_source('deep', 'cite')
T = {'type': 'string'}; obj, arr = deep.obj, deep.arr
def pick(*a): return {'type': 'string', 'enum': list(a)}

# ---------- reading a paper's XML ----------
def squeeze(s): return re.sub(r'\s+', ' ', s).strip()
def flat(s): return re.sub(r'[^a-z0-9]+', '', s.lower().replace('ﬁ', 'fi').replace('ﬂ', 'fl'))
def parse(xml):
    """Title, abstract, paragraphs (with a mark where each reference is cited), and the reference list."""
    from lxml import etree
    root = etree.fromstring(xml, etree.XMLParser(recover=True, resolve_entities=False, no_network=True, huge_tree=True)); tag = lambda e: etree.QName(e).localname if isinstance(e.tag, str) else ''
    def text(e, marks=True):
        if not isinstance(e.tag, str): return ''
        if marks and tag(e) == 'xref' and e.get('ref-type') == 'bibr': return ''.join(f'⟦{r}⟧' for r in (e.get('rid') or '').split())
        out = e.text or ''
        for c in e: out += (text(c, marks) if tag(c) not in ('tex-math', 'inline-formula', 'disp-formula') else ' ') + (c.tail or '')
        return out
    first = lambda path: next(iter(root.xpath(path)), None)
    t, ab = first('//*[local-name()="article-title"]'), root.xpath('//*[local-name()="front"]//*[local-name()="abstract"][not(@abstract-type)]') or root.xpath('//*[local-name()="abstract"]')
    paras = []
    for p in root.xpath('//*[local-name()="body"]//*[local-name()="p"][not(ancestor::*[local-name()="table-wrap" or local-name()="fig" or local-name()="p"])]'):
        sec = ' / '.join(squeeze(text(s, False))[:60] for s in p.xpath('ancestor::*[local-name()="sec"]/*[local-name()="title"]')); paras.append((sec, squeeze(text(p))))
    extra = [squeeze(' '.join(x.itertext()))[:3500] for x in root.xpath('//*[local-name()="table-wrap" or local-name()="fig"]')]; refs = {}
    for r in root.xpath('//*[local-name()="ref"]'):
        ids = {}
        for i in r.xpath('.//*[local-name()="pub-id"]'): ids.setdefault(i.get('pub-id-type'), squeeze(''.join(i.itertext())))
        if 'doi' not in ids:
            m = re.search(r'10\.\d{4,9}/[^\s"<>]+', ' '.join(r.itertext())); ids |= {'doi': m[0].rstrip('.,;')} if m else {}
        if r.get('id'): refs[r.get('id')] = ids | {'text': squeeze(' '.join(r.itertext()))[:300]}
    return {'title': squeeze(text(t, False)) if t is not None else '', 'abstract': squeeze(' '.join(text(a, False) for a in ab[:1])), 'paras': paras, 'extra': extra, 'refs': refs}
ABBR = re.compile(r'(?:\b(?:et al|vs|e\.g|i\.e|cf|ca|approx|Fig|Figs|Tab|No|Dr|St|resp|al|eg|ie|p|n)\.)$', re.I)
def sentences(p):
    p = re.sub(r'([.,;:])\s*((?:⟦[^⟧]+⟧[\s,–—-]*)+)(?=\s*[A-Z(]|\s*$)', r' \2\1 ', p); out, a = [], 0
    for m in re.finditer(r'[.!?]["”’)]?\s+(?=[A-Z“(])', p):
        if ABBR.search(p[a:m.start() + 1]) or re.search(r'\b[A-Z]\.$', p[a:m.start() + 1]): continue
        out.append(squeeze(p[a:m.end()])); a = m.end()
    return [s for s in out + [squeeze(p[a:])] if s]
MARK = re.compile(r'⟦([^⟧]+)⟧'); bare = lambda s: squeeze(re.sub(r'\s+([.,;:)])', r'\1', re.sub(r'[\[(]\s*[,;–—\-\s]*[\])]', '', MARK.sub('', s))))
FOUND = re.compile(r'\b(found|show(?:s|ed|n)|report(?:s|ed)|demonstrat|observ|associat|increas|decreas|reduc|improv|higher|lower|greater|fewer|risk|prevalen|inciden|mortality|surviv|effective|superior|inferior|no (?:difference|effect|evidence|benefit)|compared|predict|accounts? for|affects?|majority|half|third|quarter|most common)', re.I)
def numbers(s): return [n for n in re.findall(r'(?<![\w.])\d+(?:[.,·]\d+)*', re.sub(r'95\s?%\s?(?:CI|confidence|credible)|\bCOVID-19\b|\b(?:19|20)\d\d\b', ' ', s)) if n not in ('1', '2', '95')]
def claims(d, most=40):
    """Sentences that state something and rest on exactly one cited paper."""
    out = []
    for sec, p in d['paras']:
        if re.search(r'method|material|statistic|analys[ei]s plan|procedure|funding|acknowledg', sec, re.I): continue
        ss = sentences(p)
        for i, s in enumerate(ss):
            groups = [(m.start(), m.end(), MARK.findall(m[0])) for m in re.finditer(r'(?:⟦[^⟧]+⟧[\s,;–—\-\])(\[]*)+', s)]; last = 0
            for a, b, ids in groups:
                part = s[last:a]; raw = s[a:b]; last = b
                if len(set(ids)) != 1 or ids[0] not in d['refs']: continue
                c = bare(part).strip(' ,;.[(–-'); whole = bare(s)
                if len(c) < 45 or not FOUND.search(c) and not numbers(c): continue
                if re.search(r'^(?:as|see|according to|using|based on)\b.{0,40}$|\b(previously described|described (?:elsewhere|previously)|reviewed in|protocol|guideline recommend|software|questionnaire was)\b', c, re.I): continue
                out.append({'ref': ids[0], 'claim': c[-600:], 'sentence': whole[:900], 'before': bare(ss[i - 1])[-350:] if i else '', 'section': sec[:80], 'nums': numbers(c)})
    seen, keep = set(), []
    for c in sorted(out, key=lambda c: -(2 * bool(c['nums']) + bool(re.search(r'%|fold|ratio|\bn\s?=', c['claim'])))):
        k = (c['ref'], c['claim'][:80])
        if k not in seen: seen.add(k); keep.append(c)
    return keep[:most]

# ---------- what the cited paper says ----------
def passages(d): 
    out = []
    for sec, p in d['paras']:
        p = bare(p)
        for i in range(0, len(p), 900): out.append((sec.split(' / ')[0][:40], p[max(0, i - 100):i + 900]))
    return out + [('Table or figure', x[i:i + 1400]) for x in d['extra'] for i in range(0, min(len(x), 4200), 1400)]
STOP = set('the of and in to a with for was were is are that this by on as from at an be or than which had have has not it its their these who been between patients study'.split())
def relevant(d, claim, size=17000):
    ps = passages(d); words = lambda s: [w for w in re.findall(r'[a-z]{3,}|\d+(?:\.\d+)?', s.lower()) if w not in STOP]; bags = [collections.Counter(words(t)) for _, t in ps]; df = collections.Counter(w for b in bags for w in b); q = set(words(claim)); nums = set(numbers(claim))
    score = [sum(math.log(1 + len(ps) / (1 + df[w])) * min(b[w], 3) ** .5 for w in q if w in b) + 4 * sum(n in t for n in nums) for (_, t), b in zip(ps, bags)]; got, n = [], 0
    for i in sorted(range(len(ps)), key=lambda i: -score[i]):
        if n > size: break
        got.append(i); n += len(ps[i][1])
    return '\n\n'.join(f'[{ps[i][0]}] {ps[i][1]}' for i in sorted(got))
def everything(d): return 'ABSTRACT: ' + d['abstract'] + '\n\n' + '\n\n'.join(f'[{s.split(" / ")[0][:40]}] {bare(p)}' for s, p in d['paras']) + '\n\nTABLES AND FIGURES:\n' + '\n'.join(d['extra'])

CHECK = obj(what_the_claim_says_the_source_found=T, what_the_source_really_says=T, exact_quote_from_the_source=T, verdict=pick('the source supports it', 'the source says something different', 'not in the text shown', 'can not tell'), difference=pick('none', 'number', 'direction', 'who was studied', 'certainty', 'other'), explain=T)
def check_ask(c, src, full): return f"""A paper cites another paper for a claim. Check whether the cited paper (the SOURCE) really says it.

THE SENTENCE BEFORE: {c['before']}
THE SENTENCE: {c['sentence']}
THE CLAIM THAT RESTS ON THE SOURCE: {c['claim']}

THE SOURCE: {src['title']}
ABSTRACT: {src['abstract'][:3500]}
{('PARTS OF THE SOURCE THAT MATCH BEST:' + chr(10) + relevant(src, c['claim'])) if full else '(Only the abstract can be read.)'}

- "the source supports it": the source says this or something that fairly means this, also after rounding, or in other words, or as background it reports from others.
- "the source says something different": the source covers this same point and gives a clearly different number, direction, group of people or strength of finding. Copy the exact words that show it.
- "not in the text shown": the point does not appear in what you can see. This is common and is not a mistake.
Do not use outside knowledge. Simplifying is fine. Most citations are right."""
SURE = obj(best_innocent_explanation=T, does_the_source_contain_the_claim_anywhere=pick('yes', 'no'), exact_quote_from_the_source=T, still_wrong=pick('yes', 'no', 'unsure'), how_serious=pick('changes the meaning', 'small slip', 'not a mistake'), one_plain_sentence=T)
def sure_ask(c, src, a, full): return f"""Someone says this citation is wrong. Be fair to the authors and check again from the start.

THE SENTENCE BEFORE: {c['before']}
THE SENTENCE: {c['sentence']}
THE CLAIM THAT RESTS ON THE SOURCE: {c['claim']}
THE COMPLAINT: {a['explain'][:700]} The source really says: {a['what_the_source_really_says'][:500]}

THE SOURCE: {src['title']}
{everything(src)[:78000] if full else 'ABSTRACT (only this can be read): ' + src['abstract'][:4000]}

Read all of the source. Look for the claim's numbers and wording anywhere, including tables, other subgroups, other time points, the introduction, and the other way to express a number (for example 1 in 5 for 20%, or survival for mortality).
- Innocent: rounding, another subgroup or time point that matches, a fair summary, the claim being the citing authors' own point, the sentence resting on other papers too, or the source only being cited for part of the sentence.
- still_wrong is "yes" only if the source clearly says something else about the same point and no innocent explanation fits. {'' if full else 'With only an abstract, say "unsure" unless the abstract itself plainly conflicts with the claim.'}
- "changes the meaning": a reader would come away believing something the source did not find. "small slip": a minor number or wording difference.
- one_plain_sentence: say in plain words what the paper says and what the source says."""
SAME = obj(repeats_the_mistake=pick('yes', 'no', 'unsure'), what_this_sentence_says=T)
def same_ask(m, sentence, title): return f"""A mistake has been found in how a paper is reported.
WHAT IS WRONGLY SAID: {m['wrong'][:500]}
WHAT THE ORIGINAL REALLY SAYS: {m['right'][:600]}

Another paper, "{title[:200]}", cites the same original in this sentence:
{sentence[:900]}

Does this sentence repeat the same wrong statement? "yes" only if it gives the same wrong number, direction or group. "no" if it is right, or about something else."""
PAIR = obj(what_picture_one_shows=T, what_picture_two_shows=T, same_photo=pick('yes', 'no', 'unsure'), ordinary_reason=pick('logo, icon, map or template', 'drawing or diagram used again', 'says it is reused from the earlier paper', 'none'), why=T)
def pair_ask(x): return f"""Two pictures from two different papers are shown side by side, one on the left and two on the right. One may be flipped or turned.
LEFT, from "{x['a_title'][:160]}". Captions on that page: {x['a_caps'][:900]}
RIGHT, from "{x['b_title'][:160]}". Captions on that page: {x['b_caps'][:900]}

same_photo is "yes" only if they are the very same photograph, scan or blot, judged by small details, and not just the same kind of picture. Say if there is an ordinary reason: a logo, icon, map or standard template, a drawing used again, or a caption that says it is reused or adapted."""

# ---------- the AI machines ----------
@app.cls(image=image, gpu=GPU, cpu=CPUS, memory=MEM, volumes={'/model': deep.vol}, max_containers=CARDS, scaledown_window=90, timeout=1500, startup_timeout=900, retries=0)
@modal.concurrent(max_inputs=12)
class Engine:
    @modal.enter()
    def start(self):
        import subprocess, urllib.request, uuid, concurrent.futures as cf, multiprocessing as mp
        self.id = uuid.uuid4().hex[:8]; self.t0 = time.time(); book['on:' + self.id] = (self.t0, None)
        self.server = subprocess.Popen(['vllm', 'serve', deep.MODEL, '--port', '8000', '--max-model-len', '36864', '--max-num-seqs', '64', '--gpu-memory-utilization', '0.92', '--limit-mm-per-prompt', '{"image": 1}', '--enable-prefix-caching'], env=dict(os.environ, HF_HUB_OFFLINE='1'), stdout=open('/tmp/v.log', 'w'), stderr=subprocess.STDOUT)
        while True:
            try: urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=2); break
            except Exception:
                if self.server.poll() is not None or time.time() - self.t0 > 840: raise RuntimeError('The AI did not start: ' + open('/tmp/v.log').read()[-3000:])
                time.sleep(2)
        self.pool = cf.ProcessPoolExecutor(CPUS, mp_context=mp.get_context('spawn')); self.web = None
    async def one(self, prompt, schema, img, most):
        import aiohttp
        if not self.web: self.web = aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=600), connector=aiohttp.TCPConnector(limit=300))
        content = ([{'type': 'image_url', 'image_url': {'url': 'data:image/jpeg;base64,' + img}}] if img else []) + [{'type': 'text', 'text': prompt}]
        for go in range(3):
            try:
                async with self.web.post('http://127.0.0.1:8000/v1/chat/completions', json={'model': deep.MODEL, 'temperature': 0, 'max_tokens': int(most * (1 + .6 * go)), 'chat_template_kwargs': {'enable_thinking': False},
                        'response_format': {'type': 'json_schema', 'json_schema': {'name': 'a', 'schema': schema}}, 'messages': [{'role': 'system', 'content': deep.BASE}, {'role': 'user', 'content': content}]}) as r:
                    d = await r.json(); s = d['choices'][0]['message']['content']; return json.loads(s[s.index('{'):s.rindex('}') + 1])
            except Exception as e: self.why = f'{type(e).__name__} {e}'[:200]
        return None
    @modal.method()
    async def ask(self, jobs):
        import asyncio
        return await asyncio.gather(*[self.one(*j) for j in jobs])
    @modal.method()
    async def scan(self, k):
        import asyncio
        try:
            p = await asyncio.wait_for(asyncio.get_running_loop().run_in_executor(self.pool, deep.prepare, k), 240)
            return {'id': k, 'error': p['error'], 'found': []} if 'error' in p else await asyncio.wait_for(deep.read(k, p, self.one), 900)
        except Exception as e: return {'id': k, 'error': f'{type(e).__name__}: {e}'[:300], 'found': []}
    @modal.exit()
    def end(self): book['on:' + self.id] = (self.t0, time.time()); self.server.terminate()
def spent():
    now = time.time(); s = float(book.get('extra', 0))
    for k, v in list(book.items()):
        if k.startswith('on:'): a, b = v; s += ((b or min(now, a + 2400)) - a + 25) * RATE
    return s

# ---------- pictures ----------
def panels(g):
    """Cuts a figure into its panels along white gaps."""
    import numpy as np
    out = []
    def cut(x0, y0, x1, y1, d):
        w = g[y0:y1, x0:x1] > 244
        if d < 7:
            for ax in (0, 1):
                line = w.mean(axis=1 - ax) > .995; n = len(line); i, runs = 0, []
                while i < n:
                    if line[i]:
                        j = i
                        while j < n and line[j]: j += 1
                        runs.append((i, j)); i = j
                    else: i += 1
                runs = [r for r in runs if r[1] - r[0] >= 4]
                if runs:
                    edge = [0] + [p for r in runs for p in r] + [n]; seg = [(edge[i], edge[i + 1]) for i in range(0, len(edge), 2) if edge[i + 1] - edge[i] > 4]
                    if len(seg) > 1 or seg and (seg[0][1] - seg[0][0]) < n:
                        for a, b in seg: cut(*((x0, y0 + a, x1, y0 + b) if ax == 0 else (x0 + a, y0, x0 + b, y1)), d + 1)
                        return
        if x1 - x0 >= 110 and y1 - y0 >= 90 and max(x1 - x0, y1 - y0) < 6 * min(x1 - x0, y1 - y0): out.append((x0, y0, x1, y1))
    cut(0, 0, g.shape[1], g.shape[0], 0); return out[:80]
def phash(g):
    import cv2, numpy as np
    d = cv2.dct(np.float32(cv2.resize(g, (32, 32), interpolation=cv2.INTER_AREA)))[:9, :9].flatten()[1:65]; return int(''.join('1' if x else '0' for x in d > np.median(d)), 2)
@app.function(image=cpu_image, cpu=1, memory=2048, max_containers=90, timeout=400)
def pictures(ks):
    import fitz, requests, base64, cv2, numpy as np; out = []
    for k in ks:
        try:
            b = None
            for v in (1, 2, 3):
                r = requests.get(f'https://pmc-oa-opendata.s3.amazonaws.com/{k}.{v}/{k}.{v}.pdf', timeout=60)
                if r.ok and r.content.lstrip()[:5] == b'%PDF-': b = r.content; break
            if not b or len(b) > 60e6: continue
            doc = fitz.open(stream=b, filetype='pdf'); seen = set(); mine = []
            for i, p in enumerate(doc):
                for im in p.get_images(full=True):
                    if im[0] in seen or im[2] < 200 or im[3] < 160 or len(mine) > 150: continue
                    seen.add(im[0]); px = fitz.Pixmap(doc, im[0])
                    if px.colorspace is None or px.width * px.height > 9e7: continue
                    if px.n - px.alpha != 1 or px.alpha: px = fitz.Pixmap(fitz.csGRAY, fitz.Pixmap(px, 0) if px.alpha else px)
                    g = np.frombuffer(px.samples, np.uint8).reshape(px.height, px.stride)[:, :px.width]; f = 1800 / max(g.shape)
                    if f < 1: g = cv2.resize(g, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
                    for x0, y0, x1, y1 in panels(g):
                        q = g[y0:y1, x0:x1]; h = np.bincount(q.ravel(), minlength=256) / q.size; ent = -sum(x * math.log2(x) for x in h if x > 0)
                        if h[245:].sum() > .45 or h[:6].sum() > .8 or ent < 5.3 or q.std() < 14: continue      # charts, text and flat areas
                        s = cv2.resize(q, (150, 150), interpolation=cv2.INTER_AREA); mine.append((i + 1, [x0, y0, x1, y1], str(phash(q)), base64.b64encode(cv2.imencode('.jpg', s, [1, 82])[1]).decode(), round((x1 - x0) / (y1 - y0), 2)))
            caps = {}
            for pg in {m[0] for m in mine}: t = doc[pg - 1].get_text(); caps[pg] = ' | '.join(squeeze(t[m.start():m.start() + 450]) for m in re.finditer(r'(?m)^\s*Fig(?:ure|\.)?\s*\d+', t))[:1000]
            out.append((k, mine, caps))
        except Exception as e: out.append((k, [], {'error': str(e)[:100]}))
    return out
def turns(s):
    import numpy as np
    for f in (s, np.fliplr(s)):
        for r in range(4): yield np.rot90(f, r)
def same_pictures(got, mine):
    """Pairs of panels from two different papers that are the same picture. `mine`: pairs must include one of these papers, or be among `mine` and the library."""
    import numpy as np, cv2, base64
    P = [(k, p, box, int(h), t, asp) for k, ms, _ in got for p, box, h, t, asp in ms]; img = lambda t: cv2.imdecode(np.frombuffer(base64.b64decode(t), np.uint8), 0)
    if not P: return [], 0
    bits = lambda x: np.array([x >> i & 1 for i in range(64)], np.uint8); B = np.stack([bits(x[3]) for x in P]).astype(np.int16) * 2 - 1; own = np.array([x[0] for x in P]); pairs = {}
    for i, x in enumerate(P):
        s = img(x[4])
        for j, v in enumerate(turns(s)):
            if x[0] not in mine and j: break      # turned or flipped copies are looked for only from the chosen papers
            d = (64 - B @ (bits(phash(np.ascontiguousarray(v))).astype(np.int16) * 2 - 1)) // 2
            for n in np.nonzero((d <= 8) & (own != x[0]))[0]:
                key = tuple(sorted((i, int(n))))
                if key in pairs: continue
                a, b = np.float32(cv2.GaussianBlur(np.ascontiguousarray(v), (3, 3), 0)), np.float32(cv2.GaussianBlur(img(P[n][4]), (3, 3), 0)); c = float(((a - a.mean()) * (b - b.mean())).mean() / (a.std() * b.std() + 1e-6))
                if c > .93: pairs[key] = (c, j)
    often = collections.Counter(i for k in pairs for i in k); best = {}
    for (i, n), (c, j) in pairs.items():
        if often[i] > 3 or often[n] > 3: continue      # a picture in many papers is a badge or a logo
        k = tuple(sorted((P[i][0], P[n][0]))); best.setdefault(k, []).append((c, i, n, j))
    return [(k, sorted(v, reverse=True)[:3], len(v)) for k, v in best.items()], P
def side(a, b):
    import numpy as np, cv2, base64
    g = [cv2.resize(cv2.imdecode(np.frombuffer(base64.b64decode(t), np.uint8), 0), (480, 480), interpolation=cv2.INTER_CUBIC) for t in (a, b)]
    return base64.b64encode(cv2.imencode('.jpg', np.hstack([g[0], np.full((480, 30), 255, np.uint8), g[1]]), [1, 88])[1]).decode()
