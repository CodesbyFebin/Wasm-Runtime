'use strict';
const G=require('./gateway-core.js'),T=require('./trust.js'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const H=/^[a-f0-9]{64}$/;
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
// Bind all exact executable and policy digests into the already reviewed mandate artifact.
async function config(state){
 const file=path.join(state,'tier2-pins.json');
 if(!fs.existsSync(file))return null;
 const stat=fs.lstatSync(file);G.check(stat.isFile()&&(stat.mode&0o077)===0&&stat.size<=4096,'TIER2_PIN_FILE');
 const pins=JSON.parse(fs.readFileSync(file,'utf8'));G.exact(pins,'tool,probe,bwrap');
 G.check(Object.values(pins).every(x=>typeof x==='string'&&H.test(x)),'TIER2_PINS');
 const bridge=await import('../src/sandbox/native-bridge.ts');
 const artifact=await G.digest({schema:'abp.tier2.artifact.1',pins,policySHA256:bridge.policyHash});
 return {pins,bridge,artifact,policySHA256:bridge.policyHash};
}
async function run(c,text,authorization,executor,key){
 const observation=await c.bridge.runTier2(text,c.pins,path.resolve(__dirname,'../native/tool'),path.resolve(__dirname,'../native/probe'));
 G.check(c.bridge.verifyObservation(observation)&&observation.inputSHA256===authorization.body.inputHash&&observation.policySHA256===c.policySHA256,'TIER2_OBSERVATION');
 if(observation.status==='PASS_SCOPED')G.check(observation.exitCode===0&&observation.outputSHA256===authorization.body.inputHash&&observation.checks.length===10&&observation.checks.every(x=>x.passed===true),'TIER2_OUTPUT');
 else G.check(observation.exitCode===99&&!observation.outputSHA256,'TIER2_DENY');
 const body={schema:'abp.tier2.outcome.1',authorization:await G.digest(authorization),nonce:authorization.body.nonce,artifact:c.artifact,executor:authorization.body.audience,status:observation.status,observationHash:await G.digest(observation),at:Date.now()};
 return {authorization,observation,outcome:{body,publicKey:executor,signature:await G.sign(key,'ABP_TIER2_OUTCOME_V1',body)}};
}
module.exports={config,run};
