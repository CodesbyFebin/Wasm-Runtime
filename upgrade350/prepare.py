"""Apply the RC350 source changes to a fresh copy of the verified RC320 execution tree."""
from pathlib import Path
import shutil,json,os
src=Path(__file__).resolve().parent
root=src.parent
os.chdir(root)
out=root/'ab350'
for p in Path('ab320').rglob('*'):
    if not p.is_file():continue
    rel=p.relative_to('ab320')
    if rel.parts[0] in ('checks',) or rel.name in ('package.py','qualify.py') or (rel.parts[0]=='vendor' and rel.name not in ['pin.json','blood-browser','NOTICES.txt']):continue
    dst=out/rel;dst.parent.mkdir(exist_ok=True,parents=True);shutil.copy2(p,dst)
def s(n):return (src/n).read_text()
def replace(n,*pairs):
    p=out/n
    text=p.read_text()
    for old,new in pairs:
        if old not in text:raise ValueError((n,old[:44]))
        text=text.replace(old,new)
    p.write_text(text)
def deploy(n,txt): (out/n).write_text(txt)
for n in ['isolation.mjs','master/build.py','observe.mjs']:
    replace(n,('ab320','ab350'))
replace('master/build.py',('RC320','RC350'),('cfg.update(original=',"cfg.update(modules="+"""json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {catalog} from './ab350/operations.mjs';console.log(JSON.stringify(catalog.map(({key,name,op})=>({key,name,op}))))"],cwd=R)),original="""),
 ("return raw.replace(title,", """raw=raw.replace(b'</head>',('<style>'+(D/'boot.css').read_text()+'</style></head>').encode(),1).replace(b'agentic@kernel: ~/boot',b'agentic@kernel  /  RC350').replace(b'Ultimate 11.0 MAX \\xc2\\xb7 RC120 \\xc2\\xb7 Local-first',b'Ultimate 11.0 MAX / RC350 / Local-first')
 return raw.replace(title,"""))
deploy('master/boot.css',s('ui/boot.css'))
replace('master/toolbar.html',('style="display:block;flex:none;', 'style="display:block;visibility:hidden;flex:none;'),
 ('RC320','RC350'),('ABP-RC350','ABP-RC320'),
 ('<span class="logo"', '<button id="brand" class="logo" aria-label="Dashboard"'),('TRUST OS</span></span>', 'Agentic Browser</span></button>'),
 ('<small>RC350 &nbsp; / &nbsp; Standalone &nbsp; · &nbsp; Local only</small>', '<button class="wide" id="barModules" data-task="library">Modules</button><small><i class="signal"></i> LOCAL &nbsp; / &nbsp; RC350</small>'),
 ('<button id="proof">','<button id="proof" data-icon="seal">'),
 ('</style>',s('ui/home.css')+'</style>'),('</dialog>\x60;', '</dialog>'+s('ui/home.html')+'\x60;'),
 ('function canon(x){',s('strict.js')+'\nfunction canon(x){'),
 ('JSON.parse(await f.text())',"strictJSON(new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()))"),
 ("if(ticket===id)out.textContent=n+' signatures verified · Chain intact';","if(ticket===id){out.textContent=n+' signatures verified · Chain intact';el('proofState').textContent='Last verification · '+n+' signatures · '+el('head').value.trim().slice(0,16)+'…'}"),
 ("ok(btoa(atob(e.signature))","ok(typeof e.signature==='string'&&e.signature.length===88&&btoa(atob(e.signature))"),
 ('})();\n</script>',s('ui/home.js')+'\n})();\n</script>'))
replace('server.mjs',('agentic-browser-rc320','agentic-browser-rc350'),("build:'RC320'","build:'RC350'"),('let hits=0',s('strict.js')+'\n let redeemed=false,hits=0'),
 ("const x=JSON.parse(Buffer.concat(parts).toString('utf8'));expire();","""const x=strictJSON(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts)));expire();
   check(!u.search&&!u.hash&&req.url===p,'REQUEST_PATH');
   if(['queue','export','logout','checkpoint'].includes(p.slice(7)))exact(x,'');"""),
 ("if(!i)check(typeof x.code","if(i)check(x.code==='','WORKSPACE_CODE');if(!i)check(!redeemed&&typeof x.code"),
 ("const token=nonce(),role=", "if(!i)redeemed=true;const token=nonce(),role="),
 ("if(p==='/trust/queue')","""if(p==='/trust/checkpoint'){const b=kernel.verified();check(b.count>0,'EMPTY_LEDGER');return out(200,{release,pin:kernel.pin,head:b.head,count:b.count})}
   if(p==='/trust/queue')"""),
 ("const out=(code,data,type=","const out=(code,data,type="),
 ("'Referrer-Policy':'no-referrer',","'Referrer-Policy':'no-referrer','Cross-Origin-Opener-Policy':'same-origin','Permissions-Policy':'camera=(),microphone=(),geolocation=(),payment=()',"),
 ("'Cache-Control':'no-store'", "'Cache-Control':'no-store'"),
 ("'HOST');", "'HOST');check(req.url===p&&!u.search&&!u.hash,'REQUEST_PATH');"),
 ("const s=await start();console.log('Private review link (keep local)", "const s=await start();console.log('Single-use private review link (restart the server to renew)"))
replace('kernel.mjs',("audit('PROPOSED',a.id);","check([...pending.values()].filter(q=>q.session===a.session).length<12,'SESSION_QUEUE_LIMIT');audit('PROPOSED',a.id);"),
 ("function revoke(session)", """function cancel(session,{id,actionHash}){
  prune();const a=pending.get(id);check(a&&a.session===hash(session)&&digest(a)===actionHash,'CANCEL_BINDING');
  pending.delete(id);audit('WITHDRAWN',id);return {withdrawn:true}
 }
 function revoke(session)"""),('return {propose,revoke,decide','return {propose,revoke,cancel,decide'))
replace('server.mjs',("if(i&&p==='/trust/propose')","if(i&&p==='/trust/cancel'){exact(x,'id,actionHash');return out(200,kernel.cancel(token,x))}\n   if(i&&p==='/trust/propose')"))
replace('operations.mjs',("Object.keys(obj).sort().join(',')===names.split(',').sort().join(',')","canon(Object.keys(obj).sort())===canon(names?names.split(',').sort():[])"))
replace('ui/panel.js',('RC320','RC350'),('Send for review</button>','Send for review</button><button id="withdraw" hidden>Withdraw request</button>'),
 ("get('submit').onclick=async()=>", """let proposal;const withdraw=get('withdraw');
 withdraw.onclick=async()=>{if(!proposal)return;withdraw.disabled=true;try{await post('cancel',proposal);say('Request withdrawn.')}catch(e){say(e.message)}finally{proposal=null;withdraw.hidden=true;withdraw.disabled=false}};
 const bytes=el('small','');payload.after(bytes);
 const count=()=>{bytes.textContent=new TextEncoder().encode(payload.value).length+' UTF-8 bytes'};payload.addEventListener('input',count);get('module').addEventListener('change',count);mode.addEventListener('change',count);count();
 get('submit').onclick=async()=>"""),
 ("say('Pending · '","proposal={id:r.id,actionHash:r.actionHash};withdraw.hidden=false;say('Pending · '"),
 ("const q=get('queue');", """get('sealed').textContent=String(r.count);get('waiting').textContent=String(r.queue.length);get('capacity').textContent=Math.round(r.rss/1048576)+' MiB';
 const q=get('queue');"""),
 ("if(!r.queue.length)q.append(el('p','No pending requests.'));","if(!r.queue.length)q.append(el('p','No pending requests. Submit a module action from either workspace, then refresh.'));"),
 ("if(d==='ALLOW')b.className='primary';","if(d==='ALLOW'){b.className='primary';if(a.base!==r.count){b.disabled=true;b.textContent='Stale · request again'}}"),
 ("get('refresh').onclick=refresh;", """get('checkpoint').onclick=async()=>{try{const c=await post('checkpoint'),a=el('a','');a.download='checkpoint-'+c.count+'.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(c)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);say('Store outside the ledger · '+c.head)}catch(e){say(e.message)}};
 get('lock').onclick=async()=>{try{await post('logout')}finally{session=null;get('queue').replaceChildren();get('result').replaceChildren();get('connected').hidden=true;say('Desk locked. Restart the server to obtain a new single-use link.')}};
 get('refresh').onclick=refresh;"""))
replace('ui/index.html',('RC320','RC350'),('LOCAL OPERATOR &nbsp; / &nbsp; 01','TRUST KERNEL &nbsp; / &nbsp; LOCAL OPERATOR'),('Review desk</h1>', 'Review desk</h1>'),('<p id="engine">','<div class="stats"><div>Pending<b id="waiting">—</b></div><div>Signed actions<b id="sealed">—</b></div><div>Process memory<b id="capacity">—</b></div></div><p id="engine">'),
 ('<button id="export">','<button id="checkpoint">Save checkpoint</button><button id="export">'),
 ('</details></div>', '</details><button id="lock">Lock desk</button></div>'),('RC150 · 31 modules','Original · 31 modules'),('RC260 · 31 modules','Compact · 31 modules'))
deploy('ui/style.css',(out/'ui/style.css').read_text()+s('ui/desk.css'))
for f in ['browser','master','blood-ui','blood-wasm']:
 p=out/'ci'/(f+'.mjs')
 data=p.read_text().replace('rc320-','rc350-').replace('RC320','RC350')
 if f=='master':
    data=data.replace("if(await p.locator('#bootEnter').isVisible())await p.locator('#bootEnter').click();","await p.locator('#bootOverlay').waitFor({state:'hidden'});")
    data=data.replace(" await p.screenshot({path:'rc350-master-'+engine+'-classic.png'});",s('tests/standalone.js')+"\n await p.screenshot({path:'rc350-master-'+engine+'-classic.png'});")
 p.write_text(data)
for path in (src/'tests').glob('*.test.mjs'): shutil.copy2(path,out/'tests'/path.name)

# Reject ambiguous application payloads and imported checkpoints as early as requests.
replace('server.mjs',('JSON.parse(readFileSync(process.env.AB_CHECKPOINT,"utf8"))',"strictJSON(new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(process.env.AB_CHECKPOINT)))"))
replace('operations.mjs',("const json=s=>{const a=JSON.parse(s)",s('strict.js')+"\nconst json=s=>{const a=strictJSON(s)"),("let o=json(s)","let o=json(s)"))
replace('verify.mjs',("const b=JSON.parse(readFileSync(file,'utf8'))",s('strict.js')+"\nconst b=strictJSON(new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(file)))"))
replace('ci/browser.mjs',("const pending=page.waitForResponse","""const proposed=page.waitForResponse(x=>x.url().endsWith('/trust/propose'));
  await panel.locator('#submit').click();assert.ok((await (await proposed).json()).id);
  const withdrawn=page.waitForResponse(x=>x.url().endsWith('/trust/cancel'));
  await panel.locator('#withdraw').click();assert.equal((await (await withdrawn).json()).withdrawn,true);m.withdrawn=true;
  const pending=page.waitForResponse"""),
  ("assert.equal(r.verified,64);","""const checkpoint=desk.waitForEvent('download');await desk.locator('#checkpoint').click();
 const trusted=JSON.parse(readFileSync(await (await checkpoint).path()));
 assert.deepEqual(trusted,{release,pin:pins[1],head:bundle.head,count:64});r.checkpoint=trusted.head;
 const locked=desk.waitForResponse(x=>x.url().endsWith('/trust/logout'));await desk.locator('#lock').click();assert.equal((await (await locked).json()).closed,true);
 await desk.locator('#connected').waitFor({state:'hidden'});r.locked=true;
 assert.equal(r.verified,64);"""))
replace('ci/master.mjs',("r.valid=await submit();","""await bar.locator('#file').setInputFiles({name:'ambiguous.json',mimeType:'application/json',buffer:Buffer.from('{"head":"","head":""}')});
 await bar.locator('#check').click();
 await bar.locator('#result').filter({hasText:'DUPLICATE_FIELD'}).waitFor();r.duplicateRejected=true;
 r.valid=await submit();"""))


# Use a separately retained checkpoint. Never accept a key or head supplied by the bundle itself.
replace('master/toolbar.html',
 ('Enter the two SHA-256 values recorded separately when the bundle was sealed.', 'Choose a checkpoint from a trusted source or enter both saved SHA-256 values.'),
 ('<label for="pin">','<label for="anchor">Separate trusted checkpoint (optional)</label><input id="anchor" type="file" accept=".json"><label for="pin">'),
 ("['pin','head','file']","['pin','head','file','anchor']"),
 ("const n=await verify(", """let pin=el('pin').value.trim(),head=el('head').value.trim(),anchor;
  const af=el('anchor').files[0];
  if(af){
   ok(af.size>0&&af.size<=2048,'Checkpoint size');
   anchor=strictJSON(new TextDecoder('utf-8',{fatal:true}).decode(await af.arrayBuffer()));
   fields(anchor,'release pin head count');
   ok(hex(anchor.pin)&&hex(anchor.head)&&anchor.release===cfg.release&&Number.isSafeInteger(anchor.count)&&anchor.count>0&&anchor.count<=5000,'Wrong checkpoint');
   ok((!pin||pin===anchor.pin)&&(!head||head===anchor.head),'Conflicting trust inputs');
   pin=anchor.pin;head=anchor.head;
  }
  const n=await verify("""),
 (",el('pin').value.trim(),el('head').value.trim());",",pin,head);if(anchor)ok(n===anchor.count,'Checkpoint count mismatch');"))
replace('ci/master.mjs',("bundle.entries[0].body.action.text+='changed';","""const attach=async count=>bar.locator('#anchor').setInputFiles({name:'trusted.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({pin,head:bundle.head,count,release}))});
 await attach(64);await bar.locator('#pin').fill('0'.repeat(64));assert.match(await submit(),/Conflicting trust inputs/);
 await bar.locator('#pin').fill('');await bar.locator('#head').fill('');
 await attach(63);assert.match(await submit(),/Checkpoint count mismatch/);
 await attach(64);assert.match(await submit(),/^64 signatures verified/);r.anchor=true;
 bundle.entries[0].body.action.text+='changed';"""))
