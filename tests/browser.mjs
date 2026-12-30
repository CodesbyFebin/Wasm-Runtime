import fs from 'node:fs';
import http from 'node:http';
import {createRequire} from 'node:module';
const {chromium,firefox,webkit}=createRequire(import.meta.url)('playwright');
import {qualifyRuntime} from './suite.mjs';
const bytes=Array.from(fs.readFileSync(new URL('../dist/runtime.wasm',import.meta.url)));
const results=[];
const workerSource='const qualifyRuntime='+qualifyRuntime.toString()+';onmessage=async({data})=>{try{postMessage(await qualifyRuntime(new Uint8Array(data)))}catch(e){postMessage({status:"FAIL",error:String(e),stack:e.stack})}}';
const server=http.createServer((q,r)=>{if(q.url==='/worker.js'){r.setHeader('Content-Type','text/javascript');r.end(workerSource)}else{r.setHeader('Content-Type','text/html');r.end('<!doctype html><title>Local runtime qualification</title>')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/';
try{
for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
 if(process.env.AB_ENGINES&&!process.env.AB_ENGINES.split(',').includes(name))continue;
 let b;
 try{
   const options={headless:true};
   if(name==='chromium'&&process.env.AB_CHROMIUM)Object.assign(options,{executablePath:process.env.AB_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage'],env:{...process.env,LD_LIBRARY_PATH:'/tmp/runtimeqa'}});
   if(name==='webkit'&&process.env.AB_WEBKIT)Object.assign(options,{executablePath:process.env.AB_WEBKIT,env:{...process.env,WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS:'1'}});
   b=await engine.launch(options);const page=await b.newPage();await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());await page.goto(url);
   const test=await page.evaluate(async bytes=>{
     const worker=new Worker('/worker.js');
     try{return await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Worker timeout')),15000);worker.onmessage=e=>{clearTimeout(t);resolve(e.data)};worker.onerror=e=>{clearTimeout(t);reject(Error(e.message||'Worker load/evaluation error'))};worker.postMessage(bytes)})}finally{worker.terminate()}
   },bytes);
   results.push({name,version:b.version(),...test});
 }catch(e){results.push({name,status:'FAIL',error:String(e).slice(0,1600)})}finally{await b?.close()}
}
}finally{server.close()}
console.log(JSON.stringify(results,null,2));
if(results.length===0||results.some(r=>r.status!=='PASS'||r.policy!==93||r.strict!==288||r.diagnostic!==100||r.negative!==3))process.exitCode=1;
