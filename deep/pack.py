"""Packs a folder's text and pictures small enough to print in the notebook. python pack.py <folder> <out.txt> Free."""
import sys, os, io, json, gzip, base64, glob, re, zipfile
import fitz
d, out = sys.argv[1:3]; X = {}
for f in sorted(glob.glob(d + '/*')):
    n = os.path.basename(f); b = open(f, 'rb').read()
    if b[:5] == b'%PDF-':
        D = fitz.open(f); X[n] = [p.get_text('text', sort=True) for p in D]
        for i, p in enumerate(D):
            if re.search(r'(?m)^\s*(Figure|Fig\.?|Box|Table)\s*\d', X[n][i]) and len(D) < 40: X[f'{n}#p{i + 1}.jpg'] = base64.b64encode(p.get_pixmap(dpi=105).tobytes('jpeg', jpg_quality=62)).decode()
    elif n.endswith('.docx'): X[n] = re.sub(r'<[^>]+>', '', re.sub(r'</w:tc>', ' | ', re.sub(r'</w:p>|</w:tr>', '\n', zipfile.ZipFile(f).read('word/document.xml').decode())))
    elif n.endswith(('.xml', '.json')): X[n] = b.decode('utf-8', 'replace')
    elif n.endswith(('.webp', '.jpg')): X[n] = 'b64:' + base64.b64encode(b).decode()
open(out, 'w').write(base64.b64encode(gzip.compress(json.dumps(X, ensure_ascii=False).encode())).decode()); print(len(X), 'items', os.path.getsize(out))
