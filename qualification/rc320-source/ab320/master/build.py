"""Reproducible standalone workspace. Both source files are required and pinned."""
from pathlib import Path
import base64,json,subprocess,hashlib,sys
R=Path(__file__).resolve().parents[2]
D=R/'ab320/master'
name='Agentic-Browser-Ultimate-11.0-MAX-RC320-Master.html'
def build():
 raw=next((R/'master').glob('*RC150*html')).read_bytes()
 compact=(R/'rc260/ui/compact-rc260.html').read_bytes()
 sha=lambda b:hashlib.sha256(b).hexdigest()
 cfg=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""import {release,inventory} from './ab320/verify.mjs';import{catalog,map,policy} from './ab320/operations.mjs';inventory(); console.log(JSON.stringify({release,policy,rosters:map.agentRosters,contracts:catalog.map(({key,op,cap})=>[key,op,cap])}))"""],cwd=R))
 cfg.update(original=sha(raw),compact=sha(compact))
 ui=(D/'toolbar.html').read_text().replace('@@CONFIG@@',json.dumps(cfg,separators=(',',':'))).replace('@@COMPACT@@',base64.b64encode(compact).decode())
 title=raw[raw.index(b'<title>'):raw.index(b'</title>')+8]
 if raw.count(b'<body>')!=1:raise ValueError('Body not unique')
 return raw.replace(title,b"""<title>Agentic Browser | Trust OS | RC320 Master</title><meta http-equiv="Content-Security-Policy" content="connect-src blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'">""",1).replace(b'<body>',b'<body>'+ui.encode(),1)
if __name__=='__main__':
 data=build();p=R/name
 if '--check' in sys.argv:
  if p.read_bytes()!=data:raise ValueError('Master differs')
 else:p.write_bytes(data)
 print(hashlib.sha256(data).hexdigest(),name)
