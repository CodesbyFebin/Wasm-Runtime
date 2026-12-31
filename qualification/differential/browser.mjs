import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const engine=process.env.AB_ENGINE;
const root=new URL('../../',import.meta.url);
const wasm=readFileSync(new URL('registry/rc310/runtime.wasm',root));
const sha=x=>createHash('sha256').update(x).digest('hex');
const kernel=sha(wasm);
assert.equal(kernel,'3edea491e46527d134eaa2a814ff342cafe36bb6122099af84f7abf3998c5410');
const html='<!doctype html><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#ffffff}#grid{display:grid;grid-template-columns:repeat(16,16px);width:256px;height:128px}i{width:16px;height:16px}</style><main id="grid"></main><script>'+ `
const runtime=new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array(${JSON.stringify([...wasm])}))).exports;
function run(mask){
 const grid=document.getElementById('grid');grid.textContent='';let count=0;
 for(let i=0;i<128;i++){
  const cell=document.createElement('i'),allowed=runtime.admit_checked(mask,i,1);
  count+=allowed;cell.style.backgroundColor=allowed?'rgb(26,218,179)':'rgb(30,28,60)';grid.appendChild(cell);
 }
 return count;
}
document.title=String(run(31));
`+'</script>';
const srv=createServer((req,res)=>{if(req.url==='/start'){res.writeHead(302,{location:'/grid'});return res.end()}
 if(req.url!=='/grid'){res.writeHead(404);return res.end()}
 res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});res.end(html)});
srv.listen(0,'127.0.0.1');await once(srv,'listening');
const origin='http://127.0.0.1:'+srv.address().port;
const doc={engine,commit:process.env.GITHUB_SHA,kernel,scope:'Local 128-cell capability diagram, authenticated masks 31 and 63',pictures:[]};
const save=(state,bytes)=>{const name='rc310-grid-'+engine+'-'+state+'.png';writeFileSync(name,bytes);doc.pictures.push({name,sha256:sha(bytes)})};
let close;
try{
 if(engine==='blood'){
  const {connect}=await import(new URL('qualification/rc320/ab320/transport.mjs',root));
  const b=await connect(origin,['goto','evaluate','screenshot','wait'],30000);close=()=>b.close();
  doc.protocol='Blood MCP goto, evaluate, screenshot';
  await b.call('goto',{url:origin+'/start'});await b.call('wait',{ms:240});
  const ev=async expression=>Number(JSON.parse((await b.call('evaluate',{expression})).split('instructions): ')[1]));
  async function picture(state){
   const r=await b.send('tools/call',{name:'screenshot',arguments:{}});
   const img=r.content.find(x=>x.type==='image');assert.equal(img.mimeType,'image/png');save(state,Buffer.from(img.data,'base64'))
  }
  assert.equal(await ev('Number(document.title)'),31);await picture(31);assert.equal(await ev('run(63)'),63);
  await b.call('wait',{ms:180});await picture(63)
 }else{
  const pw=createRequire(import.meta.url)('playwright');
  const chromium=['chrome','msedge','chromium'].includes(engine);
  const b=await (chromium?pw.chromium:pw[engine]).launch(['chrome','msedge'].includes(engine)?{channel:engine}:{});
  close=()=>b.close();doc.version=b.version();
  const page=await b.newPage({viewport:{width:512,height:280},deviceScaleFactor:1});
  let evaluate;
  if(chromium){
   const cdp=await page.context().newCDPSession(page);await cdp.send('Page.enable');
   const res=await cdp.send('Page.navigate',{url:origin+'/start'});assert.ok(res.frameId&&!res.errorText);
   doc.protocol='CDP Page.navigate and Runtime.evaluate';doc.product=(await cdp.send('Browser.getVersion')).product;
   evaluate=async expression=>{const r=await cdp.send('Runtime.evaluate',{expression,returnByValue:true});assert.ok(!r.exceptionDetails);return r.result.value};
  }else{
   const res=await page.goto(origin+'/start');assert.equal(res.status(),200);assert.equal(res.request().redirectedFrom().url(),origin+'/start');
   if(engine==='firefox'){
    doc.protocol='Playwright Firefox redirect chain, history and page evaluation';
    await page.evaluate(()=>history.pushState({view:2},'', '#view2'));await page.goBack();assert.equal(page.url(),origin+'/grid');
    await page.goForward();assert.equal(await page.evaluate(()=>history.state.view),2);await page.goBack()
   }else{
    assert.equal(engine,'webkit');doc.protocol='Playwright WebKit isolated handle and page evaluation';
    const h=await page.evaluateHandle(()=>document.querySelector('#grid'));assert.equal(await h.evaluate(node=>node.childElementCount),128);await h.dispose()
   }
   evaluate=expression=>page.evaluate(expression);
  }
  await page.waitForFunction(()=>document.title==='31');
  assert.equal(page.url(),origin+'/grid');assert.equal(await evaluate('Number(document.title)'),31);
  save(31,await page.screenshot());assert.equal(await evaluate('run(63)'),63);save(63,await page.screenshot())
 }
 assert.notEqual(doc.pictures[0].sha256,doc.pictures[1].sha256);
 writeFileSync('rc310-grid-'+engine+'.json',JSON.stringify(doc,null,2));console.log(JSON.stringify(doc))
}finally{await close?.();srv.close();srv.closeAllConnections()}
