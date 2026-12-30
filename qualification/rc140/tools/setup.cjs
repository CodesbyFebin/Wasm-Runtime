'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path'),G=require('../server/gateway-core.js'),R=require('../server/runner.cjs');
(async()=>{let [dir,pubfile,rp]=process.argv.slice(2);let pub=JSON.parse(fs.readFileSync(pubfile,'utf8'));G.check(await G.pin(pub)===rp,'REVIEWER_PIN');fs.mkdirSync(dir,{mode:0o700});
 const save=(n,x)=>fs.writeFileSync(path.join(dir,n),JSON.stringify(x,null,2),{mode:0o600,flag:'wx'});
 let k=await crypto.webcrypto.subtle.generateKey(G.algorithm,true,['sign','verify']),priv=await crypto.webcrypto.subtle.exportKey('jwk',k.privateKey);save('reviewer-public.json',pub);save('executor-private.json',priv);save('config.json',{reviewerPin:rp,nativeSHA256:R.sha(fs.readFileSync(R.binary))});console.log('Executor pin:',await G.pin(G.publicPart(priv)));console.log('Generate and privately retain AB_TOKEN with: openssl rand -hex 32');
})().catch(e=>{console.error(e.message);process.exitCode=1});
