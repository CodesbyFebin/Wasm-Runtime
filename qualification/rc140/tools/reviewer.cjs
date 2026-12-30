'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),G=require('../server/gateway-core.js'),T=require('../server/trust.js');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),save=(p,x)=>fs.writeFileSync(p,JSON.stringify(x,null,2),{flag:'wx',mode:0o600});
(async()=>{let [cmd,...a]=process.argv.slice(2);
 if(cmd==='keygen'){let k=await crypto.webcrypto.subtle.generateKey(G.algorithm,true,['sign','verify']),priv=await crypto.webcrypto.subtle.exportKey('jwk',k.privateKey),pub=G.publicPart(priv);save(a[0],priv);save(a[1],pub);console.log(await G.pin(pub))}
 else if(cmd==='sign'){let b=T.body(read(a[0])),priv=read(a[1]),pub=G.publicPart(priv);G.check(await G.pin(pub)===b.issuer&&await G.digest(b)===a[3],'REVIEW_DIGEST_OR_PIN');let k=await crypto.webcrypto.subtle.importKey('jwk',priv,G.algorithm,false,['sign']);save(a[2],{body:b,publicKey:pub,signature:await G.sign(k,'ABP_NATIVE_MANDATE_V1',b)})}
 else if(cmd==='verify'){console.log(JSON.stringify(await T.verify(read(a[0]),a[1],a[2]),null,2))}
 else throw Error('keygen PRIVATE PUBLIC | sign BODY PRIVATE APPROVAL REVIEW_DIGEST | verify RECEIPT REVIEWER_PIN EXECUTOR_PIN');
})().catch(e=>{console.error(e.message);process.exitCode=1});
