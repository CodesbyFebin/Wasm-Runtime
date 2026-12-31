import {readFileSync,writeFileSync} from 'node:fs';
import {createPublicKey} from 'node:crypto';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {hash} from '../operations.mjs';
import {release} from '../verify.mjs';
const engine=process.env.AB_ENGINE,pw=createRequire(import.meta.url)('playwright');
const file=new URL('../../Agentic-Browser-Ultimate-11.0-MAX-RC320-Master.html',import.meta.url);
const r={engine,commit:process.env.GITHUB_SHA,release,sha256:hash(readFileSync(file)),errors:[],unexpectedRequests:[]};
const b=['chrome','msedge'].includes(engine)?await pw.chromium.launch({channel:engine}):await pw[engine].launch();
const p=await b.newPage({viewport:{width:1480,height:920}});
p.on('pageerror',e=>r.errors.push(e.message.slice(0,140)));
await p.route(/^https?:/,route=>{r.unexpectedRequests.push(new URL(route.request().url()).origin);return route.abort()});
p.setDefaultTimeout(22000);
try{
 r.version=b.version();await p.goto(file.href,{waitUntil:'domcontentloaded',timeout:100000});
 await p.waitForFunction(()=>document.querySelector('#bootOverlay')?.hidden||document.querySelector('#bootEnter')?.disabled===false,null,{timeout:90000});
 r.boot=await p.locator('#bootState').textContent();r.summary=await p.locator('#bootSummary').textContent();
 r.stages=await p.locator('#bootStages .boot-row').count();
 if(await p.locator('#bootEnter').isVisible())await p.locator('#bootEnter').click();
 await p.locator('#address').waitFor();await p.locator('#bootOverlay').waitFor({state:'hidden'});
 const bar=p.locator('#fabric320');
 await p.screenshot({path:'rc320-master-'+engine+'-classic.png'});
 await bar.locator('#compact').click();
 const f=p.frameLocator('#frame');
 await f.locator('input.os-address').first().waitFor();
 await f.locator('[role=tab][aria-selected=true]').first().waitFor();
 const addr=f.locator('input.os-address').first();await addr.fill('agentic://browser-agents');await addr.press('Enter');
 await f.locator('[role=tab][aria-selected=true]').filter({hasText:/Browser Agents/i}).first().waitFor();
 r.compact=await f.locator('[role=tab][aria-selected=true]').first().textContent();
 await p.screenshot({path:'rc320-master-'+engine+'-compact.png'});
 await bar.locator('#classic').click();await bar.locator('#frame').waitFor({state:'hidden'});
 await bar.locator('#proof').click();
 const bundle=JSON.parse(readFileSync('rc320-'+engine+'-proof.json'));
 const pin=hash(createPublicKey(bundle.publicKey).export({type:'spki',format:'der'}));
 await bar.locator('#pin').fill(pin);await bar.locator('#head').fill(bundle.head);
 async function submit(){
  await bar.locator('#file').setInputFiles({name:'bundle.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
  await bar.locator('#check').click();
  await bar.locator('#result').filter({hasText:/verified|Rejected/}).waitFor();return bar.locator('#result').textContent()
 }
 r.valid=await submit();assert.match(r.valid,/^64 signatures verified/);
 bundle.entries[0].body.action.text+='changed';
 r.tampered=await submit();assert.match(r.tampered,/^Rejected · Invalid signature/);
 assert.equal(r.stages,11);assert.equal(r.boot,'READY');assert.match(r.summary,/0 failed/);
 assert.deepEqual(r.errors,[]);assert.deepEqual(r.unexpectedRequests,[]);
}catch(e){r.failure=String(e.stack).slice(0,650);process.exitCode=1;await p.screenshot({path:'rc320-master-'+engine+'-failure.png',timeout:6000}).catch(()=>{})}
finally{console.log('AB320_MASTER',JSON.stringify(r));writeFileSync('rc320-master-'+engine+'.json',JSON.stringify(r,null,2));await b.close()}
