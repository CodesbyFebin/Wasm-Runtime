'use strict';
// Browser-level CDP only; never attach a debugger to a service worker.
const {chromium}=require('playwright'),cp=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const wait=ms=>new Promise(r=>setTimeout(r,ms)),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'abp-idle-')),profile=path.join(tmp,'profile'),extension=path.resolve(__dirname,'../extension');
const result={status:'BLOCKED',scope:'Natural MV3 lifetime in full headless Chromium, browser-level CDP only; no worker debugger attachment or forced termination',checks:[]};
let chrome,ws,server=http.createServer((q,r)=>r.end('<!doctype html><title>Local navigation wake fixture</title>'));
async function until(fn,ms){let end=Date.now()+ms;while(Date.now()<end){let x=await fn();if(x)return x;await wait(1000)}throw Error('TIMEOUT')}
(async()=>{try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 chrome=cp.spawn(chromium.executablePath(),['--headless=new','--no-sandbox','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'--disable-extensions-except='+extension,'--load-extension='+extension,'about:blank'],{stdio:'ignore'});
 const dev=path.join(profile,'DevToolsActivePort');let info=await until(()=>fs.existsSync(dev)&&fs.readFileSync(dev,'utf8').trim().split('\n'),15000);
 ws=new WebSocket('ws://127.0.0.1:'+info[0]+info[1]);let seq=0,pending=new Map();
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})});
 ws.addEventListener('message',e=>{let m=JSON.parse(e.data);if(pending.has(m.id)){let {resolve,reject,t}=pending.get(m.id);clearTimeout(t);pending.delete(m.id);m.error?reject(Error(m.error.message)):resolve(m.result)}});
 const send=(method,params={})=>new Promise((resolve,reject)=>{let id=++seq,t=setTimeout(()=>{pending.delete(id);reject(Error('CDP_TIMEOUT'))},5000);pending.set(id,{resolve,reject,t});ws.send(JSON.stringify({id,method,params}))});
 const target=async()=> (await send('Target.getTargets')).targetInfos.find(t=>t.type==='service_worker'&&t.url.startsWith('chrome-extension://')&&t.url.endsWith('/service-worker.js'));
 const initial=await until(target,20000);result.checks.push('Actual installed worker target observed');result.extensionOrigin=new URL(initial.url).origin;
 let missing=0,start=Date.now();await until(async()=>{if(await target()){missing=0;return false}return ++missing>=3},100000);
 result.idleMs=Date.now()-start;result.checks.push('Natural worker disappearance observed on three successive browser-level queries');
 const page=await send('Target.createTarget',{url:'http://127.0.0.1:'+server.address().port+'/wake'});
 const awakened=await until(target,15000);
 if(awakened.targetId===initial.targetId||awakened.url!==initial.url)throw Error('WORKER_IDENTITY_NOT_NEW');
 result.checks.push('Actual navigation event woke a new worker target for the same extension');result.status='PASS';
 await send('Target.closeTarget',{targetId:page.targetId});
}catch(e){result.reason=String(e).slice(0,1000)}finally{
 ws?.close();if(chrome){chrome.kill('SIGTERM');await wait(1500)}server.close();fs.rmSync(tmp,{recursive:true,force:true});fs.writeFileSync(process.argv[2],JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));if(result.status!=='PASS')process.exitCode=2
}})();
