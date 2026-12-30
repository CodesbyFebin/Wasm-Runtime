/* ABP extension-action profile v1. Classic JS shared by service worker + Node CLI. */
(function(root){
'use strict';
const C=root.crypto,te=new TextEncoder(), HEX=/^[0-9a-f]{64}$/,NONCE=/^[0-9a-f]{48}$/,SIGN=/^[0-9a-f]{128}$/;
const deny=(code)=>{throw Error(code)};
function check(v,code){if(!v)deny(code)}
function exact(v,names){check(v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).sort().join(',')===names.split(',').sort().join(','),'INVALID_SCHEMA')}
function canonical(v){if(v===null||typeof v==='boolean'||typeof v==='string')return JSON.stringify(v);if(Number.isSafeInteger(v))return String(v);if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';check(v&&Object.getPrototypeOf(v)===Object.prototype,'INVALID_CANONICAL_VALUE');return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}'}
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join(''),unhex=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
const digest=async v=>hex(await C.subtle.digest('SHA-256',te.encode(canonical(v))));
const bytesDigest=async v=>hex(await C.subtle.digest('SHA-256',v));
const random=()=>hex(C.getRandomValues(new Uint8Array(24)));
function publicPart(j){let p={kty:j.kty,crv:j.crv,x:j.x,y:j.y};validateKey(p);return p}
function validateKey(p){exact(p,'kty,crv,x,y');check(p.kty==='EC'&&p.crv==='P-256'&&/^[\w-]{43}$/.test(p.x)&&/^[\w-]{43}$/.test(p.y),'INVALID_KEY');return p}
async function pin(p){validateKey(p);return digest(p)}
const algorithm={name:'ECDSA',namedCurve:'P-256'},sigAlg={name:'ECDSA',hash:'SHA-256'};
async function sign(key,domain,body){return hex(await C.subtle.sign(sigAlg,key,te.encode(domain+'\n'+canonical(body))))}
async function verify(key,domain,body,sig){validateKey(key);check(typeof sig==='string'&&SIGN.test(sig),'INVALID_SIGNATURE');let k=await C.subtle.importKey('jwk',key,algorithm,false,['verify']);check(await C.subtle.verify(sigAlg,k,unhex(sig),te.encode(domain+'\n'+canonical(body))),'INVALID_SIGNATURE');return true}
function site(url){check(typeof url==='string'&&url.length<=2048,'URL_INVALID');let u;try{u=new URL(url)}catch{deny('URL_INVALID')}check(u.protocol==='https:'&&!u.username&&!u.password,'HTTPS_REQUIRED');return u}
function action(a,origin){check(a&&typeof a==='object','INVALID_ACTION');
 if(a.kind==='dom.setValue'){exact(a,'kind,target,value');check(typeof a.target==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(a.target)&&typeof a.value==='string'&&te.encode(a.value).length<=1024,'INVALID_DOM_ACTION')}
 else if(a.kind==='network.get'){exact(a,'kind,url');let u=site(a.url);check(u.origin===origin&&u.href===a.url&&!u.search&&!u.hash,'NETWORK_SCOPE_DENIED')}
 else deny('ACTION_DENIED');return a}
function validateBody(b,now=Date.now(),historical=false){
 exact(b,'schema,issuer,audience,nonce,issued,expires,tabId,documentId,pageUrl,stateHash,action');check(b.schema==='abp.extension.mandate.1'&&HEX.test(b.issuer)&&HEX.test(b.audience)&&b.issuer!==b.audience&&NONCE.test(b.nonce),'INVALID_MANDATE');
 check(Number.isSafeInteger(b.issued)&&Number.isSafeInteger(b.expires)&&b.issued>=0&&b.expires>b.issued&&b.expires-b.issued<=120000,'INVALID_LEASE');
 if(!historical)check(b.issued<=now&&now<b.expires,'APPROVAL_EXPIRED');
 check(Number.isSafeInteger(b.tabId)&&b.tabId>=0&&typeof b.documentId==='string'&&/^[a-zA-Z0-9-]{8,128}$/.test(b.documentId)&&HEX.test(b.stateHash),'INVALID_DOCUMENT');
 const u=site(b.pageUrl);check(u.href===b.pageUrl&&!u.search&&!u.hash,'URL_INVALID');action(b.action,u.origin);return b;
}
async function authorize({envelope,receiptHash,expected,reviewer,audience,now=Date.now()}){
 check(typeof receiptHash==='string'&&HEX.test(receiptHash),'RECEIPT_REQUIRED');
 check(envelope&&typeof envelope==='object','RECEIPT_REQUIRED');exact(envelope,'body,publicKey,signature');validateBody(envelope.body,now);
 check(expected&&reviewer&&await pin(reviewer.publicKey)===reviewer.pin,'REVIEWER_NOT_CONFIGURED');
 check(receiptHash===await digest(envelope),'RECEIPT_HASH_MISMATCH');
 check(envelope.body.issuer===reviewer.pin&&await pin(envelope.publicKey)===reviewer.pin&&envelope.body.audience===audience,'IDENTITY_MISMATCH');
 check(await digest(envelope.body)===await digest(expected),'PROPOSAL_MISMATCH');
 await verify(envelope.publicKey,'ABP_EXTENSION_MANDATE_V1',envelope.body,envelope.signature);
 return envelope.body;
}
async function makeOutcome({body,authHash,status,observed,executor,key,at=Date.now()}){
 check(['completed','failed','ambiguous'].includes(status)&&HEX.test(authHash)&&HEX.test(observed),'INVALID_OUTCOME');
 let report={schema:'abp.extension.outcome.1',authorization:authHash,nonce:body.nonce,executor:await pin(executor),stateHash:body.stateHash,actionHash:await digest(body.action),status,observed,at};
 return {body:report,publicKey:executor,signature:await sign(key,'ABP_EXTENSION_OUTCOME_V1',report)};
}
async function verifyOutcome(out,auth,reviewerPin,executorPin){
 exact(out,'body,publicKey,signature');exact(auth,'body,publicKey,signature');const b=validateBody(auth.body,0,true),r=out.body;
 exact(r,'schema,authorization,nonce,executor,stateHash,actionHash,status,observed,at');
 check(r.schema==='abp.extension.outcome.1'&&r.nonce===b.nonce&&r.authorization===await digest(auth)&&r.executor===executorPin&&await pin(out.publicKey)===executorPin&&b.audience===executorPin&&b.issuer===reviewerPin&&await pin(auth.publicKey)===reviewerPin,'OUTCOME_PIN_MISMATCH');
 check(r.stateHash===b.stateHash&&r.actionHash===await digest(b.action)&&HEX.test(r.observed)&&['completed','failed','ambiguous'].includes(r.status)&&Number.isSafeInteger(r.at)&&r.at>=b.issued,'OUTCOME_BINDING');
 await verify(auth.publicKey,'ABP_EXTENSION_MANDATE_V1',b,auth.signature);await verify(out.publicKey,'ABP_EXTENSION_OUTCOME_V1',r,out.signature);return {verified:true,status:r.status,scope:'signed extension observation, not independent site attestation'};
}
root.ABPGateway=Object.freeze({canonical,digest,bytesDigest,random,publicPart,pin,validateBody,action,site,sign,verify,authorize,makeOutcome,verifyOutcome,algorithm,check,exact,deny});
if(typeof module!=='undefined')module.exports=root.ABPGateway;
})(globalThis);
