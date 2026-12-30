# Makes fonts, wordmark outlines, grain and the hill shapes. Run once; outputs are committed.
import subprocess, json, numpy as np
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from PIL import Image, ImageFilter
N='node_modules/@fontsource-variable/'
U='U+0020-007E,U+00A0,U+00B1,U+00D7,U+00F7,U+2009,U+2013,U+2018-201D,U+2026,U+2212,U+03B7,U+00B2'
f=TTFont(N+'newsreader/files/newsreader-latin-opsz-normal.woff2'); print(f['fvar'].axes and [(a.axisTag,a.minValue,a.maxValue) for a in f['fvar'].axes])
f=instantiateVariableFont(f,{'wght':(400,500)}); f.flavor=None; f.save('/tmp/n.ttf')
f=TTFont(N+'instrument-sans/files/instrument-sans-latin-wght-normal.woff2'); print([(a.axisTag,a.minValue,a.maxValue) for a in f['fvar'].axes])
f=instantiateVariableFont(f,{'wght':(400,600)}); f.flavor=None; f.save('/tmp/i.ttf')
for s,d in(('n','newsreader'),('i','instrument-sans')):
    subprocess.check_call(['pyftsubset',f'/tmp/{s}.ttf','--unicodes='+U,'--flavor=woff2','--layout-features=kern,liga,tnum,lnum,pnum,mark',f'--output-file=public/fonts/{d}.woff2'])
for s in 'ni':
    t=TTFont(f'/tmp/{s}.ttf'); h=t['hhea']; u=t['head'].unitsPerEm; print(s,h.ascent/u,h.descent/u,h.lineGap/u,t['OS/2'].xAvgCharWidth/u)
# wordmark
w=TTFont(N+'newsreader/files/newsreader-latin-opsz-normal.woff2')
w=instantiateVariableFont(w,{'wght':440,'opsz':40}); gs=w.getGlyphSet(); cm=w.getBestCmap(); u=w['head'].unitsPerEm; k=100/u
x=0; out=[]; track=[0,-1.0,-.6,-.2,-.4,0]
for i,c in enumerate('Errata'):
    p=SVGPathPen(gs,lambda v:f'{v:.1f}'.rstrip('0').rstrip('.')); g=gs[cm[ord(c)]]; g.draw(TransformPen(p,(k,0,0,-k,x,74)))
    out.append(dict(c=c,x=round(x,1),w=round(g.width*k,1),d=p.getCommands())); x+=g.width*k+track[i]
json.dump(dict(width=round(x,1),glyphs=out),open('src/design/wordmark.json','w')); print([(o['c'],o['x'],o['w']) for o in out],x)
# grain: 4-bit palette, dark and light specks with alpha
rng=np.random.default_rng(7); n=rng.normal(size=(256,256))
F=np.fft.fft2(n); fx=np.fft.fftfreq(256)[:,None]; fy=np.fft.fftfreq(256)[None]; r=np.hypot(fx,fy)
g=np.fft.ifft2(F*np.exp(-(r/.62)**2)*(1-np.exp(-(r/.06)**2))).real; g/=g.std()
q=np.clip(np.round(g*2.9+7.5),0,15).astype('uint8')
im=Image.fromarray(q,'P'); pal=[];tr=[]
for i in range(16):
    v=(i-7.5)/7.5; pal+= [38,52,30] if v<0 else [255,252,238]; tr.append(int(abs(v)**1.1*(44 if v<0 else 62)))
im.putpalette(pal); im.save('src/design/img/grain.png',transparency=bytes(tr),bits=4,optimize=True)
# hills
def hill(name,seed,base,amp,col,blur,rough,alpha):
    W,H=1000,360; r=np.random.default_rng(seed); X=np.linspace(0,1,W); y=np.zeros(W)
    for o in range(1,6): y+=np.sin(X*np.pi*2*(o*.62+r.random()*.5)+r.random()*7)*amp/(o**rough)
    top=(base+y)*H; Y=np.arange(H)[:,None]
    a=np.clip((Y-top)/ (blur*H),0,1); a=a*a*(3-2*a)
    tone=np.clip((Y-top)/H,0,1)
    a=a*(alpha*(1-.6*tone)); a=np.clip(a+r.uniform(-.006,.006,a.shape)*(a>.01),0,1)
    A=np.dstack([np.full((H,W),c) for c in col]+[a*255]).astype('uint8')
    Image.fromarray(A,'RGBA').filter(ImageFilter.GaussianBlur(2)).save(f'src/design/img/{name}.webp',quality=60,alpha_quality=100,method=6)
hill('hill-far',5,.30,.17,(142,158,106),.20,1.0,.78)
hill('hill-mid',14,.36,.20,(92,122,78),.15,1.0,.86)
hill('hill-near',29,.42,.21,(44,74,46),.12,.95,.95)
