'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const G=require('./gateway-core.js'),T=require('./trust.js'),R=require('./runner.cjs'),M=require('./mcp-client.cjs'),B=require('./tier2.cjs'),V=require('./tier2-verify.js');
const state=path.resolve(process.env.AB_STATE||'private-state'),html=path.resolve(process.env.AB_HTML||path.join(__dirname,'../Agentic-Browser-Ultimate-11.0-MAX-Trust-OS-RC140-Standalone.html')),port=Number(process.env.AB_PORT||8787),token=process.env.AB_TOKEN;
const host='127.0.0.1:'+port,origin='http://'+host;
function jsonFile(n){return JSON.parse(fs.readFileSync(path.join(state,n),'utf8'))}
function writeNew(n,v){let fd=fs.openSync(path.join(state,n),'wx',0o600);try{fs.writeFileSync(fd,JSON.stringify(v));fs.fsyncSync(fd)}finally{fs.closeSync(fd)}let d=fs.openSync(state,'r');try{fs.fsyncSync(d)}finally{fs.closeSync(d)}}
function check(x,m){if(!x)throw Error(m)}
async function main(){
 check(/^[a-f0-9]{64}$/.test(token||''),'AB_TOKEN must be 32 random bytes in hex');check(Number.isInteger(port)&&port>=1024&&port<=65535,'PORT');
 check((fs.statSync(state).mode&0o077)===0,'Private state permissions required');
 const reviewer=jsonFile('reviewer-public.json'),keyFile=jsonFile('executor-private.json'),config=jsonFile('config.json');
 const executor=G.publicPart(keyFile),rp=await G.pin(reviewer),ep=await G.pin(executor),pin=config.nativeSHA256;
 check(rp!==ep&&config.reviewerPin===rp&&/^[a-f0-9]{64}$/.test(pin)&&R.sha(fs.readFileSync(R.binary))===pin,'CONFIG_PIN');
 const key=await crypto.webcrypto.subtle.importKey('jwk',keyFile,G.algorithm,false,['sign']);
 let running=0;const proposals=new Map(),tier2Proposals=new Map();const tier2=await B.config(state);
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cross-Origin-Opener-Policy','same-origin');res.setHeader('Cross-Origin-Embedder-Policy','require-corp');res.setHeader('Referrer-Policy','no-referrer');
  const respond=(status,obj)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(obj))};
  try{
   check(req.headers.host===host,'HOST_DENIED');
   if(req.method==='GET'&&(req.url==='/'||req.url==='/master.html')){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':fs.statSync(html).size});fs.createReadStream(html).pipe(res);return}
   check(req.method==='POST'&&req.headers.origin===origin&&req.headers['content-type']==='application/json','ORIGIN_OR_METHOD_DENIED');
   const provided=Buffer.from(String(req.headers.authorization||''));const expected=Buffer.from('Bearer '+token);check(provided.length===expected.length&&crypto.timingSafeEqual(provided,expected),'AUTH_DENIED');
   let chunks=[],n=0;for await(const c of req){n+=c.length;check(n<=32768,'REQUEST_SIZE');chunks.push(c)}const data=JSON.parse(Buffer.concat(chunks));check(data&&Object.getPrototypeOf(data)===Object.prototype,'INVALID_BODY');
   if(req.url==='/api/tier2/status'){G.exact(data,'');return respond(200,{status:tier2?'CONFIGURED_NOT_QUALIFIED':'EXTERNAL_REQUIRED',artifact:tier2?.artifact||null,reviewer:rp,executor:ep,scope:'Fixed SHA-256 tool; no fallback; fresh probe required'})}
   if(req.url==='/api/tier2/prepare'){G.exact(data,'text');check(tier2,'TIER2_EXTERNAL_REQUIRED');check(T.dlp(data.text).length===0,'DLP_DENIED');for(const [k,v] of tier2Proposals)if(v.expires<=Date.now())tier2Proposals.delete(k);check(tier2Proposals.size<100,'PROPOSAL_LIMIT');let now=Date.now(),b={schema:'abp.native.mandate.1',issuer:rp,audience:ep,nonce:G.random(),issued:now,expires:now+120000,tool:'artifact.sha256',artifact:tier2.artifact,inputHash:await G.bytesDigest(new TextEncoder().encode(data.text))};tier2Proposals.set(b.nonce,b);return respond(200,{body:b,reviewDigest:await G.digest(b)})}
   if(req.url==='/api/tier2/execute'){G.exact(data,'authorization,text');check(tier2,'TIER2_EXTERNAL_REQUIRED');let a=data.authorization,b=a?.body;check(b&&/^[a-f0-9]{48}$/.test(b.nonce),'MANDATE_REQUIRED');let exp=tier2Proposals.get(b.nonce);check(exp,'TIER2_PROPOSAL_MISSING_OR_CONSUMED');await T.authorize(a,exp,rp,ep,data.text);let authorizationHash=await G.digest(a);check(tier2Proposals.get(b.nonce)===exp&&Date.now()<b.expires&&b.artifact===tier2.artifact,'TIER2_RACE');check(running<2,'BUSY');writeNew('lease-'+b.nonce+'.json',{authorization:authorizationHash,at:Date.now(),status:'consumed-before-dispatch',tier:'tier2'});tier2Proposals.delete(b.nonce);running++;
   try{const record=await B.run(tier2,data.text,a,executor,key);await V.verify(record,rp,ep);writeNew('tier2-receipt-'+b.nonce+'.json',record);return respond(record.observation.status==='PASS_SCOPED'?200:403,record)}finally{running--}}
   if(req.url==='/api/status'){G.exact(data,'');return respond(200,{reviewer:rp,executor:ep,nativeSHA256:pin,transport:'private MCP stdio',scope:'local loopback; no external providers',sandbox:'canary checked per call',externalRequired:['full extension lifecycle','Firefox/WebKit','live site authorization','DID/VC federation','OIDC IdP','external MCP/A2A','commerce','SIEM ingestion','institutional custody']})}
   if(req.url==='/api/prepare'){G.exact(data,'text');check(T.dlp(data.text).length===0,'DLP_DENIED');for(const [k,v] of proposals)if(v.expires<=Date.now())proposals.delete(k);check(proposals.size<100,'PROPOSAL_LIMIT');let now=Date.now(),b={schema:'abp.native.mandate.1',issuer:rp,audience:ep,nonce:G.random(),issued:now,expires:now+120000,tool:'artifact.sha256',artifact:pin,inputHash:await G.bytesDigest(new TextEncoder().encode(data.text))};proposals.set(b.nonce,b);return respond(200,{body:b,reviewDigest:await G.digest(b)})}
   if(req.url==='/api/execute'){G.exact(data,'authorization,text');let a=data.authorization,b=a?.body;check(b&&/^[a-f0-9]{48}$/.test(b.nonce),'MANDATE_REQUIRED');let exp=proposals.get(b.nonce);check(exp,'PROPOSAL_MISSING_OR_CONSUMED');await T.authorize(a,exp,rp,ep,data.text);let authorizationHash=await G.digest(a);check(proposals.get(b.nonce)===exp&&Date.now()<b.expires,'PROPOSAL_RACE');check(running<2,'BUSY');writeNew('lease-'+b.nonce+'.json',{authorization:authorizationHash,at:Date.now(),status:'consumed-before-dispatch'});proposals.delete(b.nonce);running++;
   try{let hash=await M.call(data.text,pin);check(hash===b.inputHash&&Date.now()<=b.expires,'OUTCOME_OR_EXPIRY');let result={sha256:hash,transport:'mcp-stdio',sandbox:'linux-unshare-chroot-seccomp'};let body={schema:'abp.native.outcome.1',authorization:await G.digest(a),nonce:b.nonce,executor:ep,artifact:pin,status:'completed',resultHash:await G.digest(result),at:Date.now()};let record={authorization:a,outcome:{body,publicKey:executor,signature:await G.sign(key,'ABP_NATIVE_OUTCOME_V1',body)},result};await T.verify(record,rp,ep);writeNew('receipt-'+b.nonce+'.json',record);return respond(200,record)}finally{running--}}
   throw Error('ROUTE_DENIED');
  }catch(e){respond(400,{error:String(e.message).replace(/[^A-Z0-9_ ]/g,'').slice(0,120)||'DENIED'})}
 });
 server.requestTimeout=20000;server.headersTimeout=10000;server.listen(port,'127.0.0.1',()=>console.log('Agentic Browser local workspace '+origin));
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
