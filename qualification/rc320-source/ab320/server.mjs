import http from 'node:http';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {timingSafeEqual} from 'node:crypto';
import {open,nonce} from './kernel.mjs';
import {catalog,map,check,hash,exact} from './operations.mjs';
import {compactPath,originalPath,compactPin,release} from './verify.mjs';
import {inspectBinary} from './transport.mjs';
function bloodStatus(){try{return {available:true,version:inspectBinary()}}catch{return {available:false}}}
const ui=n=>readFileSync(new URL('ui/'+n,import.meta.url));
const workerPins={"defensive": "502514cc1c55870bd032ee92f06472b9bc6a63efa37b31df6a7edb6cb838c289", "bus": "ea9655ad4ca95a5a9872cd3dfb211150093e70b63f4f2ae295cd4209f8ca2a84", "wasm": "9a75fbb972204845f2a59a44ab27199dc046faeae7a36c95a0562d8f650d3804"};
const scripts=new Map(Object.entries(workerPins).map(([name,pin])=>{
 const b=ui(name+'.js');check(hash(b)===pin,'WORKER_PIN');return ['/trust/'+name+'.js',b]
}));
import {splitAssets} from './assets.mjs';
function instrument(path,pin,files){
 let data=readFileSync(path);check(hash(data)===pin,'UI_PIN');
 if(path===originalPath){
  const parts=splitAssets(data);data=parts.page;
  for(const [key,b] of parts.files)files.set(key,b)
 }
 const i=data.lastIndexOf('</body>');check(i>0,'BODY');
 let body=data.subarray(0,i);
 if(path===originalPath){
  const stop=i;check(stop>0,'ORIGINAL_LAYOUT');
  let head=data.subarray(0,stop).toString('utf8');
  for(const [before,after] of [
   ['w=new Worker(url);t=setTimeout(()=>finish', "w=new Worker('/trust/defensive.js');t=setTimeout(()=>finish"],
   ['const w=new Worker(blob),c=new MessageChannel()', "const w=new Worker('/trust/bus.js'),c=new MessageChannel()"],
   ['w=new Worker(url);timer=setTimeout(', "w=new Worker('/trust/wasm.js');timer=setTimeout("]
  ]){
   check(head.split(before).length===2,'WORKER_MAPPING');head=head.replace(before,after);
  }
  body=Buffer.concat([Buffer.from(head),data.subarray(stop,i)])
 }
 return Buffer.concat([body,Buffer.from('<script defer src="/trust/panel.js"></script>'),data.subarray(i)])
}
const roles=['operator','compact','original'];
export async function start({ports=[8765,8766,8767],dir=process.env.AB_TRUST_DIR||join(homedir(),'.agentic-browser-rc320')}={}){
 const files=new Map(),pages=[ui('index.html'),instrument(compactPath,compactPin),instrument(originalPath,map.originalPin,files)];
 const js=ui('panel.js'),style=ui('style.css'),kernel=open(dir,process.env.AB_CHECKPOINT===undefined?undefined:JSON.parse(readFileSync(process.env.AB_CHECKPOINT,"utf8"))),servers=[],urls=[],sessions=new Map(),secret=nonce();
 const close=async()=>{await Promise.all(servers.map(s=>new Promise(r=>{s.close(r);s.closeAllConnections()})));kernel.close()};
 const drop=t=>{kernel.revoke(t);sessions.delete(t)};
 function expire(){for(const [t,s] of sessions)if(s.until<=Date.now())drop(t)}
 let hits=0,windowStart=0;
 try{for(let i=0;i<3;i++){
 const server=http.createServer({requestTimeout:12000,headersTimeout:8000},async(req,res)=>{
  const out=(code,data,type='application/json')=>{res.writeHead(code,{'Cache-Control':'no-store','Content-Type':type+'; charset=utf-8','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':i?"frame-ancestors 'none'; form-action 'none'; base-uri 'none'; connect-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'":"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});res.end(type==='application/json'?JSON.stringify(data):data)};
  try{
   const u=new URL(req.url,urls[i]),p=u.pathname;
   check(req.headers.host==='127.0.0.1:'+ports[i]&&u.origin===urls[i],'HOST');
   if(req.method==='GET'){
    if(p==='/')return out(200,pages[i],'text/html');
    if(i===2&&files.has(p))return out(200,files.get(p),'application/octet-stream');
    if(i===2&&scripts.has(p))return out(200,scripts.get(p),'text/javascript');
    if(p==='/trust/panel.js')return out(200,js,'text/javascript');
    if(p==='/trust/style.css')return out(200,style,'text/css');
    if(p==='/healthz')return out(200,{build:'RC320',production:false});
    if(p==='/readyz'){kernel.verified();return out(200,{ready:true,production:false,release})}
    return out(404,{error:'UNKNOWN_PATH'})
   }
   check(req.method==='POST'&&req.headers.origin===urls[i]&&(!req.headers['sec-fetch-site']||req.headers['sec-fetch-site']==='same-origin')&&req.headers['content-type']==='application/json','ORIGIN');
   if(Date.now()-windowStart>=60000){hits=0;windowStart=Date.now()}check(++hits<=1800,'RATE_LIMIT');
   let size=0,parts=[];for await(const b of req){size+=b.length;check(size<=16384,'SIZE');parts.push(b)}
   const x=JSON.parse(Buffer.concat(parts).toString('utf8'));expire();
   if(p==='/trust/session'){
    check(sessions.size<128,'SESSION_LIMIT');exact(x,'code');
    if(!i)check(typeof x.code==='string'&&/^[a-f0-9]{64}$/.test(x.code)&&timingSafeEqual(Buffer.from(secret),Buffer.from(x.code)),'OPERATOR_CODE');
    const token=nonce(),role=roles[i],until=Date.now()+1800000;sessions.set(token,{i,until});kernel.audit('SESSION_'+role,hash(token));
    return out(200,{token,role,until,urls,blood:bloodStatus(),pin:kernel.pin,release,modules:catalog.filter(m=>m.key.startsWith(role+':')),agents:map.agentRosters[role]||[]})
   }
   const token=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||'')?.[1];
   check(sessions.get(token)?.i===i,'SESSION');
   if(p==='/trust/logout'){drop(token);return out(200,{closed:true})}
   if(i&&p==='/trust/propose')return out(200,kernel.propose(roles[i],token,x));
   check(!i,'ROLE');
   if(p==='/trust/queue')return out(200,{queue:kernel.queue(),count:kernel.verified().count,rss:process.memoryUsage().rss});
   if(p==='/trust/decide')return out(200,kernel.decide(token,x));
   if(p==='/trust/export')return out(200,kernel.verified());
   out(404,{error:'UNKNOWN_PATH'})
  }catch(e){const error=/^[A-Z_]{2,40}$/.test(e.message)?e.message:'REQUEST_FAILED';try{kernel.audit('REJECTED',error)}catch{}if(!res.headersSent)out(403,{error})}
 });
 servers.push(server);await new Promise((ok,no)=>server.once('error',no).listen(ports[i],'127.0.0.1',ok));ports[i]=server.address().port;urls.push('http://127.0.0.1:'+ports[i])
 }}catch(e){await close();throw e}
 return {urls,operatorURL:urls[0]+'/#'+secret,close};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const s=await start();console.log('Private review link (keep local)\n'+s.operatorURL);
 for(const sig of ['SIGINT','SIGTERM'])process.once(sig,async()=>{await s.close();process.exit(0)})
}
