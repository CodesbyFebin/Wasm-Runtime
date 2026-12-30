'use strict';
// Live, operator-pinned did:web resolution. Narrow ABP delegation profile, not a general VC or SSO provider.
const G=require('../../server/gateway-core.js'),I=require('../../interop/profile.js'),T=require('../../interop/transport.cjs');
async function verifyLive(bundle,config){
 G.exact(config,'policy,pins,allow,ca');G.check(Array.isArray(config.allow)&&config.allow.length<=16,'ENDPOINT_ALLOWLIST');
 const docs=await T.resolve(config.policy,config.pins,{allow:config.allow,...(config.ca?{ca:config.ca}:{})});
 const evidence=await I.verifyBundle({tokens:bundle.tokens,docs,receipt:bundle.receipt},config.pins,config.policy);
 return {...evidence,resolution:'live HTTPS did:web',documentPins:config.pins,scope:'Pinned DID documents and signed ABP delegation; no institutional identity or IdP attestation'};
}
module.exports={verifyLive};
