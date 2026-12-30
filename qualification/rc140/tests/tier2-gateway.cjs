'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process'),crypto=require('node:crypto'),assert=require('node:assert/strict'),net=require('node:net');
const G=require('../server/gateway-core.js'),T=require('../server/trust.js'),V=require('../server/tier2-verify.js');
const root=path.resolve(__dirname,'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'abp-tier2-gate-')),state=path.join(tmp,'state'),token=crypto.randomBytes(32).toString('hex'),checks=[];
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const run=(script,args)=>cp.execFileSync(process.execPath,[path.join(root,'tools',script),...args],{encoding:'utf8'}).trim();
let server;
(async()=>{try{
 const port=await new Promise(r=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{let p=s.address().port;s.close(()=>r(p))})}),origin='http://127.0.0.1:'+port,priv=path.join(tmp,'p.json'),pub=path.join(tmp,'pub.json');
 const rp=run('reviewer.cjs',['keygen',priv,pub]);run('setup.cjs',[state,pub,rp]);
 const start=async()=>{server=cp.spawn(process.execPath,[path.join(root,'server/server.cjs')],{env:{...process.env,AB_TOKEN:token,AB_STATE:state,AB_PORT:String(port)},stdio:['ignore','pipe','pipe']});await new Promise((r,j)=>{let t=setTimeout(()=>j(Error('start timeout')),10000);server.stdout.once('data',()=>{clearTimeout(t);r()});server.once('exit',c=>{clearTimeout(t);j(Error('server exit '+c))})})};
 const stop=async()=>{if(server&&server.exitCode===null){server.kill();await new Promise(r=>server.once('exit',r))}server=null};
 const api=async(route,body,auth=token)=>{const res=await fetch(origin+'/api/'+route,{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:res.status,data:await res.json()}};
 await start();assert.equal((await api('tier2/status',{})).data.status,'EXTERNAL_REQUIRED');assert.equal((await api('tier2/prepare',{text:'abc'})).status,400);checks.push('Missing Tier-2 configuration refuses preparation');await stop();
 fs.writeFileSync(path.join(state,'tier2-pins.json'),JSON.stringify({tool:sha(path.join(root,'native/tool')),probe:sha(path.join(root,'native/probe')),bwrap:sha('/usr/bin/bwrap')}),{mode:0o600});
 await start();const status=(await api('tier2/status',{})).data;assert.equal(status.status,'CONFIGURED_NOT_QUALIFIED');assert.equal((await api('tier2/status',{},'invalid')).status,400);checks.push('Authenticated status never claims readiness');
 const text='RC140 governed Tier-2 test';const q=await api('tier2/prepare',{text});assert.equal(q.status,200);assert.equal(q.data.body.artifact,status.artifact);const mf=path.join(tmp,'m.json'),af=path.join(tmp,'a.json');fs.writeFileSync(mf,JSON.stringify(q.data.body));run('reviewer.cjs',['sign',mf,priv,af,q.data.reviewDigest]);const a=JSON.parse(fs.readFileSync(af));
 assert.equal((await api('tier2/execute',{authorization:a,text:'changed'})).status,400);checks.push('Input drift refused');
 assert.equal((await api('execute',{authorization:a,text})).status,400);checks.push('Tier-2 mandate cannot use legacy execution');
 const actual=await api('tier2/execute',{authorization:a,text});assert([200,403].includes(actual.status));const r=actual.data,verify=await V.verify(r,rp,status.executor);assert(verify.verified);
 if(actual.status===403){assert.equal(r.observation.exitCode,99);assert(!r.observation.outputSHA256)}else{assert.equal(r.observation.status,'PASS_SCOPED');assert.equal(r.observation.checks.length,10)}
 checks.push('Actual signed Tier-2 outcome verifies without fallback');assert.equal((await api('tier2/execute',{authorization:a,text})).status,400);checks.push('Consumed lease rejected');
 let tamper=JSON.parse(JSON.stringify(r));tamper.observation.reason='altered';await assert.rejects(()=>V.verify(tamper,rp,status.executor));checks.push('Tampered observation denied');
 await stop();await start();assert.equal((await api('tier2/execute',{authorization:a,text})).status,400);checks.push('Restart rejects old lease');
 const report={status:'PASS_SCOPED',scope:'Actual local HTTP gateway with developer-generated reviewer/executor keys; blocked isolation is not a native success',checks,actualHTTP:actual.status,observation:r.observation,receipt:r,reviewer:rp,executor:status.executor};fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2));console.log(JSON.stringify({checks,observation:r.observation.status,reason:r.observation.reason}));
 await stop();
 }catch(e){console.error(e);process.exitCode=1}finally{if(server)server.kill();fs.rmSync(tmp,{recursive:true,force:true})}})();
