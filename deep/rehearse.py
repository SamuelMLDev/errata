import sys,types,asyncio,json,glob,os,base64,time
import deep, requests, pymupdf
sys.modules.setdefault('fitz',pymupdf)
pdfs=sorted(glob.glob('/home/claude/live/PMC*.pdf'))[:3]+sorted(glob.glob('/tmp/in2/*.pdf'))[:3]
class R: 
    def __init__(s,f): s.ok=True; s.content=open(f,'rb').read()
requests.get=lambda u,timeout=0: R(pdfs[int(u.split('/')[-1].split('.')[0][3:])])
n={'c':0,'img':0,'long':0}
async def ask(q,schema,img,most):
    n['c']+=1; n['img']+=bool(img); n['long']=max(n['long'],len(q)); ks=list(schema['properties'])
    if img: assert base64.b64decode(img)[:2]==b'\xff\xd8'
    if 'items' in ks: nm=q.split('It holds ')[1].split(',')[0].split('.\n')[0]; return {'items':[dict(name=nm,what_the_picture_shows='bars '*10,what_the_caption_says='x',picture_matches_caption='no',mismatch='The axes are for another measure.',same_picture_twice='no',which_panels='',repeated_rows_or_wrong_total='no',table_problem='')]}
    if 'best_caption' in ks: return dict(what_the_picture_shows='bars',best_caption='B',sure='yes')
    if 'problems' in ks:
        w=q.split('PAPER:\n')[-1].split(); return {'problems':[dict(what='N differs.',first_quote=' '.join(w[60:72]),second_quote=' '.join(w[90:102]),why_they_cannot_both_be_right='Same group.')]}
    if 'effect_on_main_claim' in ks: return dict(main_claim='x',effect_on_main_claim='weakens it',why='y')
    return dict(best_innocent_explanation='x',is_it_likely='yes',still_a_real_mistake='yes',reason='r')
for i in range(len(pdfs)):
    t=time.time(); p=deep.prepare(f'PMC{i}'); d=time.time()-t; r=asyncio.run(deep.read(f'PMC{i}',p,ask)); print(pdfs[i].split('/')[-1],round(d,1),'s prep',r['pages'],r['figures_and_tables'],len(r['found']),'found',sum(bool(f.get('kept')) for f in r['found']),'kept',r['blind'],[f['kind'] for f in r['found']]); json.dumps(r)
print(n)
# the questions match the tested ones
nb=''.join(''.join(c['source']) for c in json.load(open('/home/claude/kaggle/errata-kaggle-test-2.ipynb'))['cells'])
s=open('deep.py').read()
for q in ('A missing detail is not a mismatch.','Ignore the other words on the page','Do not report different groups','it is a real mistake.'): assert q in nb and q in s,q
