import json, numpy as np, glob
from PIL import Image
from scipy import ndimage as nd
m=json.load(open('/tmp/sheetmap.json')); bysp={v:'/home/claude/raw/dex/Doopie dex /'+k for k,v in m.items()}
man=json.load(open('/home/claude/raw/Doopie_Dex_All_128_Stages_3D/Doopie_Game_Models/manifest.json'))
nst={}
for x in man['models']: sid=x['directory'].split('/')[1]; nst[sid]=max(nst.get(sid,0),x['stage'])
OUT='assets/sheetrows/'; fails=[]
for sid,n in nst.items():
  im=Image.open(bysp.get(sid,'assets/sheets/'+sid+'.webp')).convert('RGB'); a=np.asarray(im).astype(int); H,Wd,_=a.shape
  x0=int(Wd*0.15); x1=Wd-int(Wd*0.01); reg=a[:,x0:x1]
  sat=(reg.max(2)-reg.min(2))>45; dark=reg.min(2)<120
  r,g,b=reg[...,0],reg[...,1],reg[...,2]
  purple=((b-g)>40)&((r-g)>15)&(reg.min(2)>60)
  fg=(sat|dark)
  fg[:int(H*0.08)]=False
  fg=nd.binary_closing(fg,np.ones((9,9)))
  lab,k=nd.label(fg); objs=nd.find_objects(lab)
  boxes=[]
  for i,s in enumerate(objs):
    h=s[0].stop-s[0].start; w=s[1].stop-s[1].start; area=(lab[s]==i+1).sum()
    # skip label pills: wide, short, mostly purple
    pm=purple[s][lab[s]==i+1].mean()
    if h<H*0.04 or area<300: continue
    if pm>0.5 and h<H*0.06: continue
    if w>reg.shape[1]*0.6: continue  # separator/frames
    boxes.append((s[0].start,s[0].stop,area))
  # cluster boxes into rows by vertical center overlap
  boxes.sort(key=lambda t:(t[0]+t[1])/2)
  rows=[]
  for b0,b1,ar in boxes:
    c=(b0+b1)/2
    for rr in rows:
      if rr[0]-5<=c<=rr[1]+5: rr[0]=min(rr[0],b0); rr[1]=max(rr[1],b1); rr[2]+=ar; break
    else: rows.append([b0,b1,ar])
  rows=sorted(sorted(rows,key=lambda r:-r[2])[:n])
  if len(rows)!=n: fails.append(sid); continue
  for i,(t,bt,_) in enumerate(rows):
    top=max(0,t-10); bot=min(H,bt+10)
    if i>0: top=max(top,(rows[i-1][1]+t)//2)
    if i<n-1: bot=min(bot,(bt+rows[i+1][0])//2)
    row=im.crop((x0,top,x1,bot)); row.thumbnail((900,300)); row.save(f'{OUT}{sid}_stage_{i+1:02d}.webp','WEBP',quality=84)
print('fails',fails)
fs=sorted(glob.glob(OUT+'*.webp')); ims=[Image.open(f).convert('RGB') for f in fs]
cs=Image.new('RGB',(4*460,((len(ims)+3)//4)*80),'white')
for i,t in enumerate(ims):
  t=t.copy(); t.thumbnail((450,75)); cs.paste(t,((i%4)*460,(i//4)*80))
w,h=cs.size; cs.crop((0,0,w,h//2)).save('/tmp/rc1.png'); cs.crop((0,h//2,w,h)).save('/tmp/rc2.png')
