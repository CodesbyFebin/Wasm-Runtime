/* ABP DID delegation + A2A receipt profile. Narrow application profile, not general W3C VC compliance. */
(function(root){
'use strict';
const G=root.ABPGateway, C=root.crypto, te=new TextEncoder(), td=new TextDecoder('utf-8',{fatal:true}),H=/^[a-f0-9]{64}$/,N=/^[a-f0-9]{48}$/;
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
function un64(x){G.check(typeof x==='string'&&x.length>0&&x.length<30000&&/^[A-Za-z0-9_-]+$/.test(x),'JWS_ENCODING');let b=Uint8Array.from(atob(x.replace(/-/g,'+').replace(/_/g,'/')),s=>s.charCodeAt(0));G.check(b64(b)===x,'JWS_ENCODING');return b}
function didURL(did){
 G.check(typeof did==='string'&&did.length<300&&/^did:web:[A-Za-z0-9.-]+(?:%3A[0-9]{1,5})?(?::[A-Za-z0-9_-]+)*$/.test(did),'DID_METHOD_UNSUPPORTED');
 let parts=did.slice(8).split(':'),authority=parts.shift().replace('%3A',':'),u=new URL('https://'+authority+(parts.length?'/'+parts.join('/')+'/.well-known-placeholder':'/.well-known/did.json'));
 if(parts.length)u.pathname='/'+parts.join('/')+'/did.json';
 G.check(u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash,'DID_URL');return u.href
}
function endpoint(s){let u=G.site(s);G.check(u.href===s&&!u.search&&!u.hash,'ENDPOINT');return s}
async function documentKey(doc,did,kid,pin){
 G.check(H.test(pin)&&await G.digest(doc)===pin,'DID_DOCUMENT_PIN');G.check(doc.id===did&&kid===did+'#key-1'&&Array.isArray(doc.verificationMethod)&&Array.isArray(doc.assertionMethod)&&doc.assertionMethod.includes(kid),'DID_ASSERTION');
 let matches=doc.verificationMethod.filter(v=>v.id===kid);G.check(matches.length===1&&matches[0].controller===did&&matches[0].type==='JsonWebKey2020','DID_KEY');G.check(!('d' in matches[0].publicKeyJwk),'PRIVATE_KEY_IN_DOCUMENT');return G.publicPart(matches[0].publicKeyJwk)
}
function parse(jwt){G.check(typeof jwt==='string'&&jwt.length<20000,'JWS_SIZE');let p=jwt.split('.');G.check(p.length===3,'JWS_FORMAT');let h=JSON.parse(td.decode(un64(p[0]))),b=JSON.parse(td.decode(un64(p[1]))),s=un64(p[2]);G.check(b64(te.encode(G.canonical(h)))===p[0]&&b64(te.encode(G.canonical(b)))===p[1],'JWS_NONCANONICAL');G.exact(h,'alg,typ,kid');G.check(h.alg==='ES256'&&h.typ==='JWT'&&s.length===64,'JWS_ALGORITHM');return {h,b,s,input:p[0]+'.'+p[1]}}
async function signJWT(key,did,body){let h={alg:'ES256',typ:'JWT',kid:did+'#key-1'},input=b64(te.encode(G.canonical(h)))+'.'+b64(te.encode(G.canonical(body)));return input+'.'+b64(await C.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,te.encode(input)))}
async function verifyJWT(jwt,docs,pins){let p=parse(jwt),did=p.b.iss;didURL(did);G.check(Object.hasOwn(docs,did)&&Object.hasOwn(pins,did),'DID_NOT_TRUSTED');let key=await documentKey(docs[did],did,p.h.kid,pins[did]);let k=await C.subtle.importKey('jwk',key,G.algorithm,false,['verify']);G.check(await C.subtle.verify({name:'ECDSA',hash:'SHA-256'},k,p.s,te.encode(p.input)),'JWS_SIGNATURE');return p.b}
function claims(b){G.exact(b,'iss,sub,aud,iat,nbf,exp,jti,scope,inputHash');didURL(b.iss);didURL(b.sub);endpoint(b.aud);G.check(b.iss!==b.sub&&b.scope==='artifact.sha256'&&H.test(b.inputHash)&&N.test(b.jti)&&[b.iat,b.nbf,b.exp].every(Number.isSafeInteger)&&b.iat<=b.nbf&&b.nbf<b.exp&&b.exp-b.iat<=300,'DELEGATION_SCOPE');return b}
async function chain(tokens,docs,pins,policy,now=Math.floor(Date.now()/1000)){
 G.check(Array.isArray(tokens)&&tokens.length===2&&policy.principal!==policy.agent&&policy.agent!==policy.executor&&policy.principal!==policy.executor,'CHAIN_LENGTH');
 let a=claims(await verifyJWT(tokens[0],docs,pins)),b=claims(await verifyJWT(tokens[1],docs,pins));
 let keyPins=await Promise.all([policy.principal,policy.agent,policy.executor].map(d=>documentKey(docs[d],d,d+'#key-1',pins[d]).then(G.pin)));G.check(new Set(keyPins).size===3,'KEY_ALIAS');
 G.check(a.iss===policy.principal&&a.sub===policy.agent&&b.iss===a.sub&&b.sub===policy.executor&&a.aud===policy.endpoint&&b.aud===a.aud&&a.inputHash===policy.inputHash&&b.inputHash===a.inputHash&&a.jti!==b.jti&&b.iat>=a.iat&&b.nbf>=a.nbf&&b.exp<=a.exp&&a.nbf<=now&&b.nbf<=now&&now<a.exp&&now<b.exp,'CHAIN_BINDING');
 return {root:a,leaf:b,chainHash:await G.digest(tokens)}
}
async function verifyBundle(bundle,pins,policy){
 G.exact(bundle,'tokens,docs,receipt');let p=parse(bundle.receipt),r=p.b;G.exact(r,'iss,aud,chainHash,inputHash,nonce,requestId,result,status,iat');G.check(r.iss===policy.executor&&r.aud===policy.endpoint&&r.inputHash===policy.inputHash&&r.status==='completed'&&r.result===r.inputHash&&N.test(r.nonce)&&typeof r.requestId==='string'&&r.requestId.length===36&&Number.isSafeInteger(r.iat)&&r.iat<=Math.floor(Date.now()/1000)+5,'RECEIPT_BINDING');
 let c=await chain(bundle.tokens,bundle.docs,pins,policy,r.iat);G.check(c.chainHash===r.chainHash&&r.nonce===c.leaf.jti,'RECEIPT_CHAIN');await verifyJWT(bundle.receipt,bundle.docs,pins);return {verified:true,result:r.result,principal:policy.principal,agent:policy.agent,executor:policy.executor,scope:'ABP signed A2A hash observation; external DID ownership and institutional trust require independent pins'}
}
root.ABPInterop=Object.freeze({didURL,endpoint,documentKey,signJWT,verifyJWT,claims,chain,verifyBundle,parse});if(typeof module!=='undefined')module.exports=root.ABPInterop;
})(globalThis);
