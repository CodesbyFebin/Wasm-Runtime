/* This is the only outbound HTTP adapter in the extension. Called after authorization and consume. */
(function(root){
'use strict';
async function getApproved(body,externalSignal){
 const G=root.ABPGateway;G.validateBody(body);G.check(body.action.kind==='network.get','ACTION_DENIED');
 // Same-origin HTTPS GET, no cookies/auth headers, redirects, query, referrer or body.
 let response=await fetch(body.action.url,{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:externalSignal?AbortSignal.any([externalSignal,AbortSignal.timeout(Math.max(1,Math.min(15000,body.expires-Date.now())))]):AbortSignal.timeout(Math.max(1,Math.min(15000,body.expires-Date.now())))});
 G.check(response.url===body.action.url&&!response.redirected,'NETWORK_DRIFT');
 const declared=Number(response.headers.get('content-length')||0);G.check(Number.isFinite(declared)&&declared>=0&&declared<=262144,'RESPONSE_LIMIT');
 let reader=response.body?.getReader(),chunks=[],size=0;
 if(reader)try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;G.check(size<=262144,'RESPONSE_LIMIT');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
 let bytes=new Uint8Array(size),off=0;for(let c of chunks){bytes.set(c,off);off+=c.byteLength}
 return {status:response.status,bytes:size,digest:await G.bytesDigest(bytes)};
}
root.ABPNetwork=Object.freeze({getApproved});
})(globalThis);
