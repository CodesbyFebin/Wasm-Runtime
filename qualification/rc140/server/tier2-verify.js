'use strict';
(function(root){
const G=root.ABPGateway,T=root.ABPNative,H=/^[a-f0-9]{64}$/;
const NAMES=['passwd-hidden','host-marker-hidden','ipv4-socket-denied','ipv6-socket-denied','unix-socket-denied','host-unix-path-hidden','network-namespace-separated','pid-namespace-separated','nested-userns-denied','root-readonly'];
async function verify(r,rp,ep){
 G.exact(r,'authorization,observation,outcome');let a=r.authorization,o=r.outcome,v=r.observation,b=T.body(a.body,0,true),x=o.body;
 G.exact(a,'body,publicKey,signature');G.exact(o,'body,publicKey,signature');G.exact(x,'schema,authorization,nonce,artifact,executor,status,observationHash,at');
 G.check(rp!==ep&&b.issuer===rp&&b.audience===ep&&await G.pin(a.publicKey)===rp&&await G.pin(o.publicKey)===ep,'TIER2_PIN');
 G.check(x.schema==='abp.tier2.outcome.1'&&x.authorization===await G.digest(a)&&x.nonce===b.nonce&&x.artifact===b.artifact&&x.executor===ep&&x.status===v.status&&x.observationHash===await G.digest(v)&&Number.isSafeInteger(x.at)&&x.at>=b.issued&&x.at<=b.expires,'TIER2_BINDING');
 G.exact(v,v.status==='PASS_SCOPED'?'schema,status,exitCode,reason,checks,pins,inputSHA256,outputSHA256,policySHA256,independentAttestation,evidenceSHA256':'schema,status,exitCode,reason,checks,pins,inputSHA256,policySHA256,independentAttestation,evidenceSHA256');
 const {evidenceSHA256,...obs}=v;
 // Bridge uses insertion-order JSON for hash; signed canonical observation is separately verified below.
 G.check(evidenceSHA256===await G.bytesDigest(new TextEncoder().encode(JSON.stringify(obs)))&&v.schema==='abp.tier2.observation.2'&&v.independentAttestation===false&&v.inputSHA256===b.inputHash&&H.test(v.policySHA256),'TIER2_OBSERVATION');
 G.exact(v.pins,'tool,probe,bwrap');G.check(Object.values(v.pins).every(t=>typeof t==='string'&&H.test(t))&&b.artifact===await G.digest({schema:'abp.tier2.artifact.1',pins:v.pins,policySHA256:v.policySHA256}),'TIER2_ARTIFACT');
 G.check(Array.isArray(v.checks)&&v.checks.length<=10&&v.checks.every((c,i)=>c.name===NAMES[i]&&typeof c.passed==='boolean'),'TIER2_CHECKS');
 if(v.status==='PASS_SCOPED')G.check(v.exitCode===0&&v.outputSHA256===b.inputHash&&v.checks.length===10&&v.checks.every(c=>c.passed),'TIER2_OUTPUT');
 else G.check(['DENIED','EXTERNAL_REQUIRED'].includes(v.status)&&v.exitCode===99&&!Object.hasOwn(v,'outputSHA256'),'TIER2_DENIAL');
 await G.verify(a.publicKey,'ABP_NATIVE_MANDATE_V1',b,a.signature);await G.verify(o.publicKey,'ABP_TIER2_OUTCOME_V1',x,o.signature);
 return {verified:true,status:v.status,exitCode:v.exitCode,scope:'Signed executor observation; not independent host attestation'};
}
root.ABPTier2=Object.freeze({verify});if(typeof module!=='undefined')module.exports=root.ABPTier2;
})(globalThis);
