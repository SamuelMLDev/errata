"""Builds deep.py from the tested notebook, so the questions stay word for word the ones that passed the test."""
import json
c=[''.join(x['source']) for x in json.load(open('/home/claude/kaggle/errata-kaggle-test-2.ipynb'))['cells']]
a,b=c[4],c[5]
schemas=a[a.index('BASE = ('):a.index("log = {'calls'")]
helpers=a[a.index('flat = lambda'):].rstrip().replace('\n','\n    ')
def cut(s,x,y): i=s.index(x); return s[i:s.index(y,i)+len(y)]
page=cut(b,'f"""This is page','Use "" where there is nothing to say."""')
blind=cut(b,"'This page of a paper holds one figure. ","plainly does not fit the others.'")
text=cut(b,"f\"\"\"{'THE START OF THE PAPER",'6 to 30 words each."""')
look=cut(b,'f"""Someone reported this','cannot both be right."""')
src=open('deep.tpl.py').read()
for k,v in dict(SCHEMAS=schemas,HELPERS=helpers,PAGE_ASK=page,BLIND_ASK=blind,TEXT_ASK=text,LOOK_ASK=look).items():
    assert src.count('<<'+k+'>>')==1,k; src=src.replace('<<'+k+'>>',v)
open('deep.py','w').write(src); print(len(src))
