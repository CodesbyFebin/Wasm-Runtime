'use strict';
const https=require('node:https'),crypto=require('node:crypto'),G=require('../server/gateway-core.js'),I=require('./profile.js'),T=require('../server/trust.js');
function request(url,method,body,{allow,ca}){
 I.endpoint(url);if(!allow.includes(url))throw Error('ENDPOINT_NOT_AUTHORIZED');
 return new Promise((resolve,reject)=>{let done=false;const timer=setTimeout(()=>{req.destroy(Error('DEADLINE'))},8000);const finish=(e,v)=>{if(done)return;done=true;clearTimeout(timer);e?reject(e):resolve(v)};
 let bytes=body===undefined?null:Buffer.from(JSON.stringify(body));if(bytes&&bytes.length>65536){clearTimeout(timer);return reject(Error('REQUEST_LIMIT'))}
 const req=https.request(url,{method,ca,rejectUnauthorized:true,agent:false,headers:{Accept:'application/json',...(bytes?{'Content-Type':'application/json','Content-Length':bytes.length}:{})}},res=>{let chunks=[],n=0;res.on('data',b=>{n+=b.length;if(n>65536){res.destroy(Error('RESPONSE_LIMIT'));return}chunks.push(b)});res.on('error',e=>finish(e));res.on('end',()=>{try{if(res.statusCode===402)throw Error('PAYMENT_REQUIRED_NO_PAYMENT_AUTHORIZED');if(res.statusCode!==200||!/^application\/(?:json|did\+json)(?:;|$)/i.test(res.headers['content-type']||''))throw Error('HTTP_OR_CONTENT_TYPE_DENIED');finish(null,JSON.parse(Buffer.concat(chunks)))}catch(e){finish(e)}})});
 req.on('error',e=>finish(e));req.end(bytes)
 })
}
async function resolve(policy,pins,options){let docs={};for(let did of [policy.principal,policy.agent,policy.executor]){let url=I.didURL(did),doc=await request(url,'GET',undefined,options);await I.documentKey(doc,did,did+'#key-1',pins[did]);docs[did]=doc}return docs}
async function send({tokens,text,policy,pins,options}){
 G.check(T.dlp(text).length===0,'DLP_DENIED');const docs=await resolve(policy,pins,options);await I.chain(tokens,docs,pins,policy);G.check(await G.bytesDigest(new TextEncoder().encode(text))===policy.inputHash,'INPUT_DRIFT');let id=crypto.randomUUID();
 const requestBody={jsonrpc:'2.0',id,method:'message/send',params:{message:{kind:'message',role:'user',messageId:id,parts:[{kind:'data',data:{profile:'abp.a2a.sha256.1',tokens,text}}]}}};
 let x=await request(policy.endpoint,'POST',requestBody,options);G.check(x.jsonrpc==='2.0'&&x.id===id&&!x.error,'A2A_RESPONSE');let m=x.result;G.check(m?.kind==='message'&&m.role==='agent'&&m.parts?.length===1&&m.parts[0].kind==='data','A2A_RESPONSE');let receipt=m.parts[0].data.receipt;G.check(I.parse(receipt).b.requestId===id,'REQUEST_ID_DRIFT');let bundle={tokens,docs,receipt};return {bundle,proof:await I.verifyBundle(bundle,pins,policy)}
}
module.exports={request,resolve,send};
