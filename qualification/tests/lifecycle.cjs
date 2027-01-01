'use strict';
// Actual unpacked MV3 integration test. Never substitute a mock extension API.
// Usage: node tests/lifecycle.cjs [chromium|chrome|msedge|/absolute/browser] [result.json]
const {chromium}=require('playwright'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),https=require('node:https'),cp=require('node:child_process'),assert=require('node:assert/strict'),crypto=require('node:crypto'),G=require('../extension/gateway-core.js');
const browser=process.argv[2]||'chromium',out=process.argv[3]||'lifecycle-result.json',tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rc82-lifecycle-')),extension=path.join(tmp,'extension'),profile=path.join(tmp,'profile'),report={browserRequested:browser,status:'BLOCKED',scope:'Actual unpacked extension worker, local HTTPS fixture; not live third-party sites',checks:[]};
fs.cpSync(path.resolve(__dirname,'../extension'),extension,{recursive:true});const mf=path.join(extension,'manifest.json'),m=JSON.parse(fs.readFileSync(mf));m.host_permissions=['https://127.0.0.1/*'];fs.writeFileSync(mf,JSON.stringify(m)); // Test-only narrow fixture permission; shipped manifest unchanged.
const key=path.join(tmp,'key'),cert=path.join(tmp,'cert');cp.execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',key,'-out',cert,'-days','1','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1'],{stdio:'ignore'});
const spki=crypto.createHash('sha256').update(new crypto.X509Certificate(fs.readFileSync(cert)).publicKey.export({type:'spki',format:'der'})).digest('base64'),server=https.createServer({key:fs.readFileSync(key),cert:fs.readFileSync(cert)},(q,r)=>{r.setHeader('content-type','text/html');r.end('<!doctype html><html><body><textarea data-abp-target="note" autocomplete="off">initial</textarea><p>'+q.url+'</p></body></html>')});
const wait=ms=>new Promise(r=>setTimeout(r,ms)),save=()=>fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n'),check=(v,label)=>{assert.ok(v,label);report.checks.push(label);save()};
let ctx,worker;
async function launch(){
 const branded=browser==='chrome';
 const args=branded?['--enable-unsafe-extension-debugging']:['--disable-extensions-except='+extension,'--load-extension='+extension];
 const opts={headless:!branded,args:[...args,'--ignore-certificate-errors-spki-list='+spki],ignoreDefaultArgs:['--disable-extensions']};
 if(path.isAbsolute(browser)){opts.executablePath=browser;opts.env={...process.env,LD_LIBRARY_PATH:process.env.LD_LIBRARY_PATH||'/tmp/runtimeqa'}}else opts.channel=browser;
 ctx=await chromium.launchPersistentContext(profile,opts);
 const active=w=>w.url().endsWith('/service-worker.js')&&w.url().startsWith('chrome-extension://')&&(!report.extId||new URL(w.url()).hostname===report.extId);
 if(branded){
  const pipe=await ctx.browser().newBrowserCDPSession();
  try{
   if(!ctx.serviceWorkers().some(active)){
    const {id}=await pipe.send('Extensions.loadUnpacked',{path:extension});
    assert.match(id,/^[a-p]{32}$/);
    if(report.extId)assert.equal(id,report.extId);
    report.extId=id;
   }
  }finally{await pipe.detach()}
 }
 worker=ctx.serviceWorkers().find(active)||await ctx.waitForEvent('serviceworker',{predicate:active,timeout:20000});
 report.workerURL=worker.url();report.browserVersion=await worker.evaluate(()=>navigator.userAgent)
}
async function call(message){return worker.evaluate(async m=>{try{return {ok:true,value:await route(m)}}catch(e){return {ok:false,error:e.message}}},message)} // Actual worker's route; no popup sender spoofing. Transport guard checked separately below.
async function ok(m){let x=await call(m);if(!x.ok)throw Error(x.error);return x.value}
async function until(fn,timeout=6000){const end=Date.now()+timeout;while(Date.now()<end){let x=await fn();if(x)return x;await wait(100)}throw Error('EVENT_TIMEOUT')}
(async()=>{try{await new Promise(r=>server.listen(0,'127.0.0.1',r));let url='https://127.0.0.1:'+server.address().port;try{await launch()}catch(e){report.reason=String(e.message).slice(0,1000);return}report.status='FAIL';check(true,'Actual MV3 extension worker registered');
const reviewer=await crypto.webcrypto.subtle.generateKey(G.algorithm,true,['sign','verify']),pub=G.publicPart(await crypto.webcrypto.subtle.exportKey('jwk',reviewer.publicKey)),pin=await G.pin(pub);await ok({op:'pin-reviewer',publicKey:pub,pin});const identity=await ok({op:'status'});check(identity.reviewer===pin,'Reviewer pinned in actual extension IndexedDB');
let p=await ctx.newPage();await p.goto(url+'/one');await p.bringToFront();await wait(250);
const propose=async()=>{let x=await ok({op:'propose',action:{kind:'dom.setValue',target:'note',value:'approved'}});return x.body};
const signed=async body=>{let envelope={body,publicKey:pub,signature:await G.sign(reviewer.privateKey,'ABP_EXTENSION_MANDATE_V1',body)};return {op:'execute',envelope,receiptHash:await G.digest(envelope)}};
let a=await propose(),first=await ok(await signed(a));check(first.status==='completed'&&await p.locator('textarea').inputValue()==='approved','Actual worker-mediated DOM mutation with signed approval');check((await G.verifyOutcome(first.outcome,first.authorization,pin,identity.executor)).verified,'Actual worker-signed outcome verified externally');check(!(await call(await signed(a))).ok,'Actual consumed lease replay denied');check(!(await call({op:'execute'})).ok,'Missing receipt denied in actual worker');
let b=await propose(),approved=await signed(b);await p.goto(url+'/two');await until(async()=>(await ok({op:'audit'})).find(x=>x.nonce===b.nonce&&x.status==='revoked'));check(!(await call(approved)).ok&&await p.locator('textarea').inputValue()==='initial','Navigation automatically revoked pending lease and blocked mutation');
let c=await propose();await p.evaluate(()=>history.pushState({},'', '/history'));await until(async()=>(await ok({op:'audit'})).find(x=>x.nonce===c.nonce&&x.status==='revoked'));check(!(await call(await signed(c))).ok,'Same-document history navigation revoked lease');
let d=await propose();await p.close();await until(async()=>(await ok({op:'audit'})).find(x=>x.nonce===d.nonce&&x.status==='revoked'));check(!(await call(await signed(d))).ok,'Tab closure revoked lease');
p=await ctx.newPage();await p.goto(url+'/restart');await p.bringToFront();await wait(250);let e=await propose();await ctx.close();ctx=null;await launch();let id2=await ok({op:'status'});check(id2.executor===identity.executor&&id2.reviewer===pin,'Executor and reviewer pins persisted across real profile restart');let old=await until(async()=>(await ok({op:'audit'})).find(x=>x.nonce===e.nonce&&x.status==='revoked'));check(old.revocation&&!(await call(await signed(e))).ok,'Profile startup revoked pending lease');
let proof=old.revocation;check(await G.verify(proof.publicKey,'ABP_EXTENSION_REVOCATION_V1',proof.body,proof.signature),'Revocation export signature verified');
let id=new URL(worker.url()).hostname,pop=await ctx.newPage();await pop.goto('chrome-extension://'+id+'/popup.html');let reject=await pop.evaluate(()=>chrome.runtime.sendMessage({op:'execute'}));check(reject.ok===false&&reject.error==='UNTRUSTED_SENDER','Untrusted extension tab sender rejected');
await pop.close();let stopped=false;worker.on('close',()=>{stopped=true});await wait(40000);if(stopped){let q=await ctx.newPage();await q.goto('chrome-extension://'+id+'/popup.html');worker=ctx.serviceWorkers().find(w=>w.url().startsWith('chrome-extension://'))||await ctx.waitForEvent('serviceworker',{timeout:12000});check((await ok({op:'status'})).executor===identity.executor,'Natural idle suspension and event wake preserve identity');report.idle='PASS'}else report.idle='UNQUALIFIED: worker did not suspend during observation, automation may hold debugging session';
report.status=report.idle==='PASS'?'PASS':'SCOPED_PASS_IDLE_UNQUALIFIED';
}catch(e){report.error=String(e.stack||e).slice(0,1800)}finally{await ctx?.close().catch(()=>{});server.close();fs.rmSync(tmp,{recursive:true,force:true});save();console.log(JSON.stringify(report,null,2));if(!report.status.startsWith('PASS')&&report.status!=='SCOPED_PASS_IDLE_UNQUALIFIED')process.exitCode=2}})();
