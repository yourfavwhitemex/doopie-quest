import os,json,base64,sys
src,dst=sys.argv[1],sys.argv[2]
for sp in sorted(os.listdir(src)):
  d=os.path.join(src,sp)
  if not os.path.isdir(d): continue
  out={}
  for st in sorted(os.listdir(d)):
    for f in os.listdir(os.path.join(d,st)):
      if f.endswith('.glb'): out[f'assets/doopies/{sp}/{st}/{f}']=base64.b64encode(open(os.path.join(d,st,f),'rb').read()).decode()
  json.dump(out,open(os.path.join(dst,sp+'.json'),'w'))
print('ok')
