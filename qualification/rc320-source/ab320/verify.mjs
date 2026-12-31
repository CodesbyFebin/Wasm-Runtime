import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createPublicKey,verify} from 'node:crypto';
import {check,canon,exact,hash,digest,execute,validate,map,policy} from './operations.mjs';
export const zero='0'.repeat(64);
export function root(heads){
 let layer=heads.map(v=>hash('leaf/'+v));
 while(layer.length>1){const pairs=[];for(let i=0;i<layer.length;i+=2)pairs.push(hash('node/'+layer[i]+'/'+(layer[i+1]??layer[i])));layer=pairs}
 return layer[0]??hash('empty');
}
export function context(entries,release,pin,key,assets={}){
 const heads=entries.map(e=>e.head);
 return {count:entries.length,head:heads.at(-1)??zero,root:root(heads),release,pin,last:entries.findLast(e=>e.body.action.key===key)?.body.output,...assets};
}
export const compactPin='0c99de9b0b23eb0e7c887d18d53a8841f76f88791dd577aabfdf794a70735c55';
export const originalPath=new URL('../master/Agentic-Browser-Ultimate-11.0-MAX-Trust-OS-RC150-Standalone.html',import.meta.url);
export const compactPath=new URL('../rc260/ui/compact-rc260.html',import.meta.url);
const read=f=>readFileSync(new URL(f,import.meta.url));
export const material=Object.fromEntries(['isolation.mjs','assets.mjs','transport.mjs','observe.mjs','blood.mjs','vendor/pin.json','operations.mjs','verify.mjs','kernel.mjs','mcp.mjs','server.mjs','ui/panel.js','ui/index.html','ui/style.css','ui/defensive.js','ui/wasm.js','ui/bus.js','../master/wasm-runtime/dist/runtime.wasm','../rc260/module-map.json'].map(f=>[f,hash(read(f))]));
export const release=digest({material,original:map.originalPin,compact:compactPin,policy});
let assets;
export function inventory(){
 if(assets)return assets;
 const data=readFileSync(originalPath);check(hash(data)===map.originalPin&&hash(readFileSync(compactPath))===compactPin,'UI_PIN');
 const section=name=>{let tag='id="'+name+'">',start=data.indexOf(tag)+tag.length,end=data.indexOf('</script>',start);check(start>tag.length&&end>start,'MISSING_ASSET');return {name,bytes:end-start,sha256:hash(data.subarray(start,end))}};
 assets={guest:section('v86Assets'),model:section('modelAssets')};return assets
}
export const stages=['PROPOSED','REVIEWED','AUTHORIZED','LEASED','EXECUTED','VERIFIED','SEALED'];
const hex=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
export function verifyBundle(b,pin,head,expectedRelease){
 exact(b,'format,publicKey,release,entries,count,root,head');
 check(b.format==='ABP-RC320/1'&&b.release===expectedRelease&&expectedRelease===release,'RELEASE');
 check(hex(head)&&head===b.head&&Array.isArray(b.entries)&&b.entries.length>0&&b.entries.length===b.count,'CHECKPOINT');
 const key=createPublicKey(b.publicKey);
 check(key.asymmetricKeyType==='ed25519'&&key.export({type:'spki',format:'pem'})===b.publicKey&&pin===hash(key.export({type:'spki',format:'der'})),'UNTRUSTED_KEY');
 const ids=new Set(),rows=[],packs=inventory();
 for(const e of b.entries){
  exact(e,'body,signature,head');const {body:d,signature}=e;
  exact(d,'action,actionHash,review,revision,at,stages,output,outputHash');
  const sig=Buffer.from(signature,'base64');check(sig.toString('base64')===signature&&verify(null,Buffer.from(canon(d)),key,sig),'SIGNATURE');
  check(digest({body:d,signature})===e.head,'ENTRY_HASH');
  const a=d.action,r=d.review;
  exact(a,'id,key,op,text,cap,agent,session,base,prior,release,policy,issued,expires');
  exact(r,'reviewer,at,lease,until,decision,actionHash');
  check(hex(a.id)&&hex(a.session)&&hex(r.reviewer)&&r.reviewer!==a.session&&hex(r.lease)&&!ids.has(r.lease)&&!ids.has(a.id)&&r.lease!==a.id,'REPLAY');ids.add(r.lease);ids.add(a.id);
  check(a.release===release&&a.policy===policy&&d.actionHash===digest(a)&&r.actionHash===d.actionHash&&r.decision==='ALLOW'&&canon(stages)===canon(d.stages),'AUTHORIZATION');
  check(a.cap===validate(a.key,a.op,a.text)&&map.agentRosters[a.key.split(':')[0]].includes(a.agent),'SCOPE');
  check([a.issued,a.expires,r.at,r.until,d.at].every(Number.isSafeInteger)&&a.issued>0&&a.expires===a.issued+120000&&a.issued<=r.at&&r.at<=d.at&&r.until===Math.min(a.expires,r.at+15000)&&d.at<r.until,'LEASE');
  const ctx=context(rows,release,pin,a.key,packs);
  check(a.base===ctx.count&&a.prior===ctx.head&&d.revision===ctx.count+1,'CHAIN');
  check(d.outputHash===digest(d.output)&&d.outputHash===digest(execute(a,{...ctx,offline:true,observed:d.output})),'OUTPUT');
  rows.push(e);
 }
 check(rows.at(-1).head===head&&root(rows.map(e=>e.head))===b.root,'MERKLE');
 return {verified:rows.length,head,root:b.root,release,pin,scope:'Local signatures and deterministic operations. Blood captures are verified as signed observations without repeating navigation.'};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const [file,pin,head,ref]=process.argv.slice(2);const b=JSON.parse(readFileSync(file,'utf8'));console.log(JSON.stringify(verifyBundle(b,pin,head,ref)))
}
