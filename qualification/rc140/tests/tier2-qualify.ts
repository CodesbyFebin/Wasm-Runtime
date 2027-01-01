import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync,writeFileSync,mkdtempSync,symlinkSync,rmSync,realpathSync } from 'node:fs';
import { resolve,join } from 'node:path';
import { tmpdir } from 'node:os';
import { runTier2,verifyObservation } from '../src/sandbox/native-bridge.ts';
const hash=(p:string)=>createHash('sha256').update(readFileSync(p)).digest('hex');
const tool=resolve('native/tool'),probe=resolve('native/probe'),bwrap=realpathSync(process.env.GITHUB_ACTIONS==='true'&&process.env.ABP_HOSTED_PROBE==='1'?'/usr/lib/agentic-ci350/bwrap':'/usr/bin/bwrap');
assert.notEqual(process.getuid?.(),0);
const pins={tool:hash(tool),probe:hash(probe),bwrap:hash(bwrap)};
const checks:string[]=[];
const reject=async(name:string,input:unknown,p:unknown,t=tool)=>{
 const r=await runTier2(input,p,t,probe);
 assert.equal(r.exitCode,99);assert.notEqual(r.status,'PASS_SCOPED');
 assert(verifyObservation(r));checks.push(name);
};
await reject('Malformed pins refused','test',{});
await reject('Extra pin field refused','test',{...pins,extra:'x'});
await reject('Invalid input type refused',123,pins);
await reject('Oversize input refused','x'.repeat(4097),pins);
await reject('Incorrect tool digest refused','test',{...pins,tool:'0'.repeat(64)});
await reject('Incorrect launcher digest refused','test',{...pins,bwrap:'0'.repeat(64)});
const dir=mkdtempSync(join(tmpdir(),'abp-pin-test-'));
try{const link=join(dir,'symlink');symlinkSync(tool,link);await reject('Executable symlink refused','test',pins,link)}finally{rmSync(dir,{recursive:true,force:true})}
const real=await runTier2('Tier-2 actual fixture',pins,tool,probe);
assert(verifyObservation(real));assert(!verifyObservation({...real,reason:'altered'}));checks.push('Receipt mutation rejected');
if(real.status==='PASS_SCOPED'){assert.equal(real.checks.length,10);assert(real.checks.every(c=>c.passed));assert.equal(real.outputSHA256,real.inputSHA256);assert.equal(real.exitCode,0)}else{assert.equal(real.exitCode,99);assert.equal(real.outputSHA256,undefined);checks.push('Unavailable OS isolation fails closed; no tool output')}
const report={scope:'Actual bridge readiness attempt and separate host probes; developer-generated fixture pins, not independent deployment trust',checks,real,host:{platform:process.platform,arch:process.arch,node:process.version,uid:process.getuid?.(),bwrap}};
writeFileSync('evidence/local-qualification.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
process.exitCode=real.status==='PASS_SCOPED'?0:99;
