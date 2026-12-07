import json,os,sys,base64
root=sys.argv[1]; dirs=['assets/env','assets/player','assets/food-icons','assets/portraits','assets/sheetrows','assets/npc','assets/vfx','assets/terrain','assets/ui','assets/audio']
types={'.glb':'model/gltf-binary','.gltf':'model/gltf+json','.bin':'application/octet-stream','.png':'image/png','.obj':'text/plain','.mtl':'text/plain','.jpg':'image/jpeg','.webp':'image/webp','.mp3':'audio/mpeg'}
LIMIT=12*1024*1024  # raw bytes per part (~16 MB once base64-encoded)
files=[]
for d in dirs:
  for r,_,fs in os.walk(os.path.join(root,d)):
    for f in sorted(fs):
      if f.endswith(('.md','.txt')): continue
      files.append(os.path.join(r,f))
parts=[[]]; size=0
for p in files:
  n=os.path.getsize(p)
  if size+n>LIMIT and parts[-1]: parts.append([]); size=0
  parts[-1].append(p); size+=n
names=['assets/pack.json']+[f'assets/pack-{i}.json' for i in range(1,len(parts))]
for i,part in enumerate(parts):
  idx={}; buf=bytearray()
  for p in part:
    b=open(p,'rb').read(); idx[os.path.relpath(p,root)]=[len(buf),len(b),types.get(os.path.splitext(p)[1],'application/octet-stream')]; buf+=b
  out={'files':idx,'data':base64.b64encode(bytes(buf)).decode()}
  if i==0: out['more']=names[1:]
  json.dump(out,open(os.path.join(root,names[i]),'w'))
print(len(files),'files in',len(parts),'parts',[os.path.getsize(os.path.join(root,n))//1048576 for n in names],'MB')
