"""Expand JATS row and column spans. Keep empty positions in the reference grid."""
import json,os,sys,re,xml.etree.ElementTree as ET
from pathlib import Path
base=Path(os.getenv('CORPUS','../corpus'))
for batch,ids in json.loads(Path('tests/benchmark.json').read_bytes()).items():
    if len(sys.argv)>1 and batch != sys.argv[1]:continue
    for k in ids:
        out=[]
        doc=ET.parse(base/(k+'.xml'))
        for t in doc.findall('.//table-wrap'):
            tag=re.search(r'\b(\d+)\b',''.join(t.findtext('label','')))
            if not tag:continue
            occupied=set()
            for i,r in enumerate(t.findall('.//tr')):
                row=[]; col=0
                for cell in r:
                    if cell.tag not in ('td','th'):continue
                    while (i,col) in occupied:
                        col+=1; row.append('')
                    for sub in cell.findall('.//xref')+cell.findall('.//sup'): sub.text=''
                    row.append(''.join(cell.itertext()).strip())
                    w=1 if col==0 and len(r)>1 else int(cell.get('colspan','1'))
                    for y in range(i+1,i+int(cell.get('rowspan','1'))):
                        for x in range(col,col+w):occupied.add((y,x))
                    col+=w; row.extend(['']*(w-1))
                if any(re.search(r'\d',s) for s in row[1:]):out.append([int(tag[1]),row])
        # Publisher layout spacers are not data columns. Retain all other blanks.
        keep={(n,i) for n,row in out for i,v in enumerate(row) if i==0 or v}
        out=[[n,[v for i,v in enumerate(row) if (n,i) in keep]] for n,row in out]
        (base/(k+'.grid')).write_text(json.dumps(out))
