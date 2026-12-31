"""Compare actual screenshot pixels with a separate CPU rule in the shared 256x128 region."""
import os,json,hashlib,sys
from pathlib import Path
from PIL import Image
engine=sys.argv[1]
assert engine in ('chromium','chrome','msedge','firefox','webkit','blood')
p=Path('rc310-grid-'+engine+'.json')
r=json.loads(p.read_bytes());assert r['engine']==engine
shots=[]
for item,mask in zip(r['pictures'],[31,63],strict=True):
 path=Path('rc310-grid-'+engine+'-'+str(mask)+'.png')
 if item['name']!=path.name or hashlib.sha256(path.read_bytes()).hexdigest()!=item['sha256']:raise ValueError(path)
 image=Image.open(path).convert('RGB')
 if image.width<256 or image.height<128:raise ValueError('short frame')
 crop=image.crop((0,0,256,128));shots.append(crop)
 mismatch=0
 for y in range(128):
  for x in range(256):
   k=(y//16)*16+x//16
   expected=(26,218,179) if 0<k<=mask else (30,28,60)
   if crop.getpixel((x,y))!=expected:mismatch+=1
 if mismatch:raise ValueError((mask,mismatch,crop.getpixel((0,0)),crop.getpixel((32,0))))
diff=sum(shots[0].getpixel((x,y))!=shots[1].getpixel((x,y)) for y in range(128) for x in range(256))
if diff!=8192:raise ValueError(diff)
r.update(pixelsCompared=65536,changedPixels=diff,oracleMismatches=0,regionHashes=[hashlib.sha256(s.tobytes()).hexdigest() for s in shots])
p.write_text(json.dumps(r,indent=2)+'\n');print(r['protocol'],diff,r['regionHashes'])
