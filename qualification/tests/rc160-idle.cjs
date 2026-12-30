'use strict';
// Actual browser-level CDP. Worker debugger explicitly detached during natural idle.
const {chromium}=require('playwright'),cp=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),https=require('node:https'),crypto=require('node:crypto'),assert=require('node:assert/strict'),G=require('../extension/gateway-core.js');
const wait=ms=>new Promise(r=>setTimeout(r,ms)),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'abp-rc160-')),profile=path.join(tmp,'profile'),extension=path.join(tmp,'extension'),out=process.argv[2]||'idle-result.json',binary=process.env.AB_IDLE_BROWSER||chromium.executablePath();
const managed=process.env.AB_CHROME_EXTERNAL==='1';const result={status:'BLOCKED',installation:managed?'SIGNED_LOCAL_CRX_EXTERNAL_PREFERENCE':'UNPACKED',scope:'Actual installed extension, authorized loopback HTTPS; browser-level CDP during natural idle, attach only before and after; not universal browser interception',checks:[],browserBinary:path.basename(binary)};
fs.cpSync(path.resolve(__dirname,'../extension'),extension,{recursive:true});
const mf=path.join(extension,'manifest.json'),m=JSON.parse(fs.readFileSync(mf));m.host_permissions=['https://127.0.0.1/*'];fs.writeFileSync(mf,JSON.stringify(m));
const key=path.join(tmp,'key'),cert=path.join(tmp,'cert');cp.execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',key,'-out',cert,'-days','1','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1'],{stdio:'ignore'});
const spki=crypto.createHash('sha256').update(new crypto.X509Certificate(fs.readFileSync(cert)).publicKey.export({type:'spki',format:'der'})).digest('base64');
let child,ws,extensionId,installed=[],server=https.createServer({key:fs.readFileSync(key),cert:fs.readFileSync(cert)},(q,r)=>{r.setHeader('Content-Type','text/html');r.end('<!doctype html><title>RC160 local fixture</title><textarea data-abp-target="note" autocomplete="off">initial</textarea>')});
async function until(fn,ms){let end=Date.now()+ms;while(Date.now()<end){let x=await fn();if(x)return x;await wait(500)}throw Error('OBSERVATION_TIMEOUT')}
function check(v,s){assert.ok(v,s);result.checks.push(s)}
(async()=>{try{
 if(managed){
  if(process.env.GITHUB_ACTIONS!=='true'||process.env.RUNNER_ENVIRONMENT!=='github-hosted'||process.platform!=='linux'||binary!=='/opt/google/chrome/chrome')throw Error('EPHEMERAL_GITHUB_HOSTED_CHROME_ONLY');
  cp.execFileSync(binary,['--no-sandbox','--user-data-dir='+path.join(tmp,'pack-profile'),'--pack-extension='+extension],{stdio:'pipe',timeout:30000});
  const crx=extension+'.crx',pem=extension+'.pem';const publicDer=crypto.createPublicKey(fs.readFileSync(pem)).export({format:'der',type:'spki'});
  extensionId=crypto.createHash('sha256').update(publicDer).digest('hex').slice(0,32).replace(/[0-9a-f]/g,x=>String.fromCharCode(97+parseInt(x,16)));
  const dir='/opt/google/chrome/extensions',dest=path.join(dir,extensionId+'.crx'),pref=path.join(dir,extensionId+'.json');
  if(fs.existsSync(dest)||fs.existsSync(pref))throw Error('EXTERNAL_EXTENSION_PATH_COLLISION');
  const metadata=path.join(tmp,'external.json');fs.writeFileSync(metadata,JSON.stringify({external_crx:dest,external_version:m.version}));
  cp.execFileSync('sudo',['-n','install','-d','-m','0755',dir]);
  cp.execFileSync('sudo',['-n','install','-m','0644',crx,dest]);installed.push(dest);
  cp.execFileSync('sudo',['-n','install','-m','0644',metadata,pref]);installed.push(pref);
  result.crxSHA256=crypto.createHash('sha256').update(fs.readFileSync(crx)).digest('hex');result.extensionId=extensionId;result.chromeBinaryVersion=cp.execFileSync(binary,['--version'],{encoding:'utf8'}).trim();
 }
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='https://127.0.0.1:'+server.address().port;
 child=cp.spawn(binary,[...(managed?[]:['--headless=new']),'--no-sandbox','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,...(managed?[]:['--disable-extensions-except='+extension,'--load-extension='+extension]),'--ignore-certificate-errors-spki-list='+spki,'about:blank'],{stdio:'ignore',env:{...process.env}});
 const dev=path.join(profile,'DevToolsActivePort');let info=await until(()=>fs.existsSync(dev)&&fs.readFileSync(dev,'utf8').trim().split('\n'),20000);
 ws=new WebSocket('ws://127.0.0.1:'+info[0]+info[1]);let seq=0,pending=new Map();
 await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true})});
 ws.addEventListener('message',e=>{let x=JSON.parse(e.data);if(pending.has(x.id)){let {r,j,t}=pending.get(x.id);clearTimeout(t);pending.delete(x.id);x.error?j(Error(x.error.message)):r(x.result)}});
 const send=(method,params={},sessionId)=>new Promise((r,j)=>{let id=++seq,t=setTimeout(()=>{pending.delete(id);j(Error('CDP_TIMEOUT: '+method))},10000);pending.set(id,{r,j,t});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}))});
 const target=async()=> (await send('Target.getTargets')).targetInfos.find(t=>t.type==='service_worker'&&t.url.startsWith('chrome-extension://')&&t.url.endsWith('/service-worker.js')&&(!extensionId||t.url.startsWith('chrome-extension://'+extensionId+'/')));
 const attach=async id=>(await send('Target.attachToTarget',{targetId:id,flatten:true})).sessionId;
 const detach=s=>send('Target.detachFromTarget',{sessionId:s});
 const evaluate=async(s,expression)=>{let x=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},s);if(x.exceptionDetails)throw Error(x.exceptionDetails.exception?.description||x.exceptionDetails.text);return x.result.value};
 const call=async(s,m)=>evaluate(s,'(async()=>{try{return {ok:true,value:await route('+JSON.stringify(m)+')}}catch(e){return {ok:false,error:e.message}}})()');
 const ok=async(s,m)=>{let r=await call(s,m);if(!r.ok)throw Error(r.error);return r.value};
 result.browser=(await send('Browser.getVersion')).product;
 const page=await send('Target.createTarget',{url:url+'/before'});await send('Target.activateTarget',{targetId:page.targetId});let ps=await attach(page.targetId);
 await until(()=>evaluate(ps,'document.querySelector("textarea")?.value==="initial"'),10000);await detach(ps);
 const initial=await until(target,managed?60000:20000);check(initial,'Actual installed worker target observed');
 let ss=await attach(initial.targetId);await until(()=>evaluate(ss,'typeof route === "function"'),10000);const reviewer=await crypto.webcrypto.subtle.generateKey(G.algorithm,true,['sign','verify']),pub=G.publicPart(await crypto.webcrypto.subtle.exportKey('jwk',reviewer.publicKey)),pin=await G.pin(pub);
 await ok(ss,{op:'pin-reviewer',publicKey:pub,pin});let identity=await ok(ss,{op:'status'});check(identity.reviewer===pin,'Reviewer pinned before idle');
 const proposal=await ok(ss,{op:'propose',action:{kind:'dom.setValue',target:'note',value:'approved'}}),body=proposal.body;
 const envelope={body,publicKey:pub,signature:await G.sign(reviewer.privateKey,'ABP_EXTENSION_MANDATE_V1',body)},signed={op:'execute',envelope,receiptHash:await G.digest(envelope)};
 const beforeRecord=(await ok(ss,{op:'audit'})).find(x=>x.nonce===body.nonce);check(beforeRecord?.status==='prepared'&&beforeRecord.bodyHash===await G.digest(body),'Actual pending mandate persisted in extension IndexedDB before idle');await detach(ss);ss=null;
 let missing=0,start=Date.now();await until(async()=>{if(await target()){missing=0;return false}return ++missing>=3},100000);
 result.idleMs=Date.now()-start;check(true,'Natural worker disappearance observed without worker debugger');
 ps=await attach(page.targetId);await send('Page.navigate',{url:url+'/after'},ps);await until(()=>evaluate(ps,'location.pathname==="/after"&&document.querySelector("textarea")?.value==="initial"'),10000);await detach(ps);
 const awakened=await until(target,20000);check(awakened.targetId!==initial.targetId&&awakened.url===initial.url,'Navigation woke new worker target for same extension');
 ss=await attach(awakened.targetId);await until(()=>evaluate(ss,'typeof route === "function"'),10000);const after=await ok(ss,{op:'status'});check(after.executor===identity.executor&&after.reviewer===pin,'Reviewer and executor identity persisted through idle');
 const revoked=await until(async()=>(await ok(ss,{op:'audit'})).find(x=>x.nonce===body.nonce&&x.status==='revoked'),10000);
 check(revoked.bodyHash===beforeRecord.bodyHash&&revoked.revocation?.body?.nonce===body.nonce&&revoked.revocation?.body?.bodyHash===beforeRecord.bodyHash,'Same persisted lease was revoked, not replaced');check(revoked.revocation&&await G.pin(revoked.revocation.publicKey)===identity.executor&&await G.verify(revoked.revocation.publicKey,'ABP_EXTENSION_REVOCATION_V1',revoked.revocation.body,revoked.revocation.signature),'Navigation revoked pending lease with verifiable signature');
 check(!(await call(ss,signed)).ok,'Stale signed mandate refused after wake');check(!(await call(ss,{op:'execute'})).ok,'Missing approval refused after wake');
 ps=await attach(page.targetId);check(await evaluate(ps,'document.querySelector("textarea").value')==='initial','No mutation from denied post-wake requests');await detach(ps);
 const p2=(await ok(ss,{op:'propose',action:{kind:'dom.setValue',target:'note',value:'approved'}})).body,a2={body:p2,publicKey:pub,signature:await G.sign(reviewer.privateKey,'ABP_EXTENSION_MANDATE_V1',p2)};
 const done=await ok(ss,{op:'execute',envelope:a2,receiptHash:await G.digest(a2)});check(done.status==='completed'&&(await G.verifyOutcome(done.outcome,done.authorization,pin,identity.executor)).verified,'Fresh approved post-wake mutation signed and verified');
 ps=await attach(page.targetId);check(await evaluate(ps,'document.querySelector("textarea").value')==='approved','Only fresh signed action mutated fixture');await detach(ps);await detach(ss);result.proof={reviewerPin:pin,executorPin:identity.executor,revocation:revoked.revocation,authorization:done.authorization,outcome:done.outcome};result.status='PASS';
}catch(e){result.reason=String(e.stack||e).slice(0,1000)}finally{ws?.close();if(child){child.kill('SIGTERM');await wait(1500)}server.close();for(const f of installed.reverse()){try{cp.execFileSync('sudo',['-n','rm','--',f])}catch{result.status='BLOCKED';result.cleanup='FAILED'}}fs.rmSync(tmp,{recursive:true,force:true});fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));if(result.status!=='PASS')process.exitCode=2}})();
