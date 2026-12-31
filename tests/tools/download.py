"""Download publisher PDF/XML pairs outside git. Run from repository root with Python and requests."""
import concurrent.futures as cf
import json, os, re, sys, threading
from pathlib import Path
import requests

base = Path(os.getenv('CORPUS', '../corpus'))
base.mkdir(parents=True, exist_ok=True)
local = threading.local()
def get(url, path):
    f = base / path
    if f.exists(): return True
    if not hasattr(local,'session'): local.session = requests.Session()
    for _ in range(2):
        try:
            r = local.session.get(url, timeout=45)
            if r.status_code == 404: return False
            if r.ok and r.content.lstrip().startswith({'.pdf':b'%PDF','.xml':b'<','.json':b'{'}[f.suffix]):
                f.write_bytes(r.content)
                return True
        except requests.RequestException: pass
    return False

def pair(k):
    if k.startswith('PMC'):
        stem = f'https://pmc-oa-opendata.s3.amazonaws.com/{k}.1/{k}.1'
        urls = [stem+'.xml',stem+'.pdf']
    else:
        n = k.split('-')[1]
        urls = [f'https://raw.githubusercontent.com/elifesciences/elife-article-xml/master/articles/{k}.xml',
                f'https://cdn.elifesciences.org/articles/{n}/{k}.pdf']
    if get(urls[0], k+'.xml') and get(urls[1], k+'.pdf'):
        return dict(k=k,p=k+'.pdf',x=k+'.xml')
    return None

def search(q,file):
    url = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search?query='+requests.utils.quote(q)+'&format=json&pageSize=1000'
    if not get(url,file): raise ValueError(file)
    return json.loads((base/file).read_bytes())['resultList']['result']

if __name__ == '__main__':
    old = Path('tests/papers.json').read_text(encoding='utf8')
    with cf.ThreadPoolExecutor(5) as pool:
        if 'notices' in sys.argv:
            ids = [r['doi'].split('.')[-1] for r in search('JOURNAL:elife AND PUB_TYPE:"Published Erratum"','notices.json') if 'doi' in r]
            def notice(n):
                return get(f'https://raw.githubusercontent.com/elifesciences/elife-article-xml/master/articles/elife-{n}-v1.xml',f'notice-{n}.xml')
            print(sum(pool.map(notice,ids)))
            sys.exit()
        if 'replay' in sys.argv:
            plan=json.loads(Path('tests/benchmark.json').read_bytes())
            for n in ('15743','110283','61021'):
                get(f'https://raw.githubusercontent.com/elifesciences/elife-article-xml/master/articles/elife-{n}-v1.xml',f'notice-{n}.xml')
            for k in json.loads(Path('tests/notices.json').read_bytes()).values():
                get(f'https://pmc-oa-opendata.s3.amazonaws.com/{k}.1/{k}.1.xml','cor-'+k+'.xml')
        else:
            plan={'regression':['elife-'+i+'-v2' for i in ['05462','67029','11614']]+['PMC7067438']}
            oldids = list(dict.fromkeys(re.findall(r'PMC\d+',old)))
            plan['dev']=[i for i in oldids if i!='PMC7067438'][:320]
            new = search('OPEN_ACCESS:Y AND HAS_PDF:Y AND FIRST_PDATE:[2024-02-01 TO 2024-02-29] AND LANG:eng AND (TITLE_ABS:randomized OR TITLE_ABS:cohort) NOT PUB_TYPE:"Published Erratum"','new.json')
            fresh = list(dict.fromkeys(r['pmcid'] for r in new if r.get('pmcid') and r['pmcid'] not in old and 'elife' not in r.get('doi','').lower()))
            plan['held']=fresh[:260]
            (base/'plan.json').write_text(json.dumps(plan))
        split={}
        for name,ids in plan.items():
            batch=split[name]=[]
            for i,item in enumerate(pool.map(pair,ids)):
                if item: batch.append(item)
                if i%20==0: print(name,i,len(batch),flush=True)
                (base/'split.json').write_text(json.dumps(split))
            print(name,len(batch),flush=True)
