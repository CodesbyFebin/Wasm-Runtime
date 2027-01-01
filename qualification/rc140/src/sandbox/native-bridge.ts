// Agentic Browser — RC130 additive Tier-2 bridge. Linux x86_64, fixed tool only.
// Uses MetaHarness's exact upstream loopback/Unix canary listener implementation.
// No arbitrary command, root mount, shell, network access, or fallback.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants, openSync, closeSync, readFileSync, fstatSync, realpathSync, mkdtempSync, writeFileSync, readlinkSync, lstatSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createConnection } from 'node:net';
import { join, isAbsolute } from 'node:path';
import { startCanary } from './vendor/tier2-os-isolation.ts';

export const CHECK_NAMES = ['passwd-hidden','host-marker-hidden','ipv4-socket-denied','ipv6-socket-denied','unix-socket-denied','host-unix-path-hidden','network-namespace-separated','pid-namespace-separated','nested-userns-denied','root-readonly'] as const;
export type Pins = {tool:string; probe:string; bwrap:string};
export type Receipt = {schema:'abp.tier2.observation.2';status:'PASS_SCOPED'|'EXTERNAL_REQUIRED'|'DENIED';exitCode:0|99;reason:string;checks: {name:string;passed:boolean}[];pins:Partial<Pins>;inputSHA256:string;outputSHA256?:string;policySHA256:string;independentAttestation:false;evidenceSHA256:string};
const sha=(x:string|Buffer)=>createHash('sha256').update(x).digest('hex');
const isPin=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const policy=['--unshare-all','--unshare-user','--unshare-net','--unshare-ipc','--unshare-pid','--unshare-uts','--unshare-cgroup','--disable-userns','--assert-userns-disabled','--cap-drop','ALL','--die-with-parent','--new-session','--clearenv','--proc','/proc','--dev','/dev','--tmpfs','/tmp','--chdir','/tmp'];
// Linux x86_64 seccomp: deny sockets, process creation, namespace/mount manipulation,
// ptrace, cross-process memory, BPF, io_uring and contemporary mount interfaces.
// The fixed native tool independently denies re-exec after its own startup.
function filter():Buffer {
 const i:number[][]=[[0x20,0,0,4],[0x15,1,0,0xc000003e],[0x06,0,0,0x80000000],[0x20,0,0,0],[0x35,0,1,0x40000000],[0x06,0,0,0x80000000]];
 for(const n of [41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,101,155,165,166,272,288,299,307,308,310,311,321,323,425,426,427,428,429,430,431,432,433,435,438,442]) {
  i.push([0x15,0,1,n],[0x06,0,0,0x00050001]);
 }
 // execve (59) is required for bwrap's initial exec. Pinned executable only.
 i.push([0x06,0,0,0x7fff0000]);
 const b=Buffer.alloc(i.length*8);
 i.forEach(([c,jt,jf,k],n)=>{b.writeUInt16LE(c,n*8);b[n*8+2]=jt;b[n*8+3]=jf;b.writeUInt32LE(k>>>0,n*8+4)});
 return b;
}
export const policyHash=sha(JSON.stringify({policy,root:'static-executable-only',filter:sha(filter())}));
function pinned(path:string,expected:string,max=32*1024*1024):Buffer {
 if(!isAbsolute(path)||!isPin(expected))throw Error('ABSOLUTE_PATH_AND_EXTERNAL_PIN_REQUIRED');
 const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const st=fstatSync(fd);if(!st.isFile()||st.size<1||st.size>max||(st.mode&0o6022)!==0)throw Error('UNTRUSTED_FILE_MODE_OR_SIZE');
  const b=readFileSync(fd);if(b.length!==st.size||sha(b)!==expected)throw Error('PIN_MISMATCH');
  return b;
 }finally{closeSync(fd)}
}
type ChildResult={code:number|null;out:string;err:string;failed:boolean};
function execute(bwrap:string,args:string[],seccomp:string,input:string):Promise<ChildResult>{
 return new Promise(resolve=>{
  const fd=openSync(seccomp,'r');let settled=false;let child:ReturnType<typeof spawn>;
  try{child=spawn(bwrap,args,{stdio:['pipe','pipe','pipe',fd],env:{},cwd:'/',shell:false})}catch(e){closeSync(fd);resolve({code:null,out:'',err:String(e),failed:true});return}
  closeSync(fd);
  let out='',err='',failed=false;
  const timer=setTimeout(()=>{failed=true;child.kill('SIGKILL')},5000);
  const finish=(code:number|null)=>{if(settled)return;settled=true;clearTimeout(timer);resolve({code,out,err,failed})};
  child.on('error',e=>{failed=true;err=String(e);finish(null)});
  child.stdout!.on('data',(b:Buffer)=>{if(Buffer.byteLength(out)+b.length>16384){failed=true;child.kill('SIGKILL')}else out+=b.toString('utf8')});
  child.stderr!.on('data',(b:Buffer)=>{if(Buffer.byteLength(err)+b.length>16384){failed=true;child.kill('SIGKILL')}else err+=b.toString('utf8')});
  child.stdin!.on('error',()=>{failed=true;child.kill('SIGKILL')});
  child.on('close',code=>finish(code));child.stdin!.end(input);
 });
}
// Positive control against the actual upstream listeners, then establish a baseline.
function connectControl(target:{host:string;port:number}|{path:string}):Promise<void>{
 return new Promise((resolve,reject)=>{
  const socket=createConnection(target);const timer=setTimeout(()=>{socket.destroy();reject(Error('CANARY_CONTROL_TIMEOUT'))},1500);
  socket.once('error',e=>{clearTimeout(timer);reject(e)});
  socket.once('close',hadError=>{clearTimeout(timer);if(!hadError)resolve()});
  socket.once('connect',()=>socket.end());
 });
}
export async function runTier2(input:unknown,pins:unknown,toolPath:string,probePath:string):Promise<Receipt>{
 const inputSHA256=sha(typeof input==='string'?input:'');
 let checks:Receipt['checks']=[],validated:Partial<Pins>={};
 const finish=(status:Receipt['status'],reason:string,outputSHA256?:string):Receipt=>{
  const body={schema:'abp.tier2.observation.2' as const,status,exitCode:(status==='PASS_SCOPED'?0:99) as 0|99,reason,checks,pins:validated,inputSHA256,...(outputSHA256?{outputSHA256}:{}),policySHA256:policyHash,independentAttestation:false as const};
  return {...body,evidenceSHA256:sha(JSON.stringify(body))};
 };
 if(typeof input!=='string'||Buffer.byteLength(input)>4096||!pins||typeof pins!=='object')return finish('DENIED','INPUT_OR_PIN_DENIED');
 const p=pins as Partial<Pins>;
 if(Object.keys(p).sort().join(',')!=='bwrap,probe,tool'||!isPin(p.tool)||!isPin(p.probe)||!isPin(p.bwrap))return finish('DENIED','EXACT_EXTERNAL_PINS_REQUIRED');
 validated={tool:p.tool,probe:p.probe,bwrap:p.bwrap};
 if(process.platform!=='linux'||process.arch!=='x64')return finish('EXTERNAL_REQUIRED','LINUX_X64_BWRAP_REQUIRED');
 let root:string|undefined;let canary:Awaited<ReturnType<typeof startCanary>>|undefined;
 try{
  // Read and hash bytes before copying into private immutable-to-child staging.
  const hosted=process.env.GITHUB_ACTIONS==='true'&&process.env.ABP_HOSTED_PROBE==='1';
  const bwrap=hosted?'/usr/lib/agentic-ci350/bwrap':realpathSync('/usr/bin/bwrap'), launcher=pinned(bwrap,p.bwrap);
  // The runner profile attaches to this root-owned path. All other callers use private staging.
  if(hosted){
   if(!process.getuid?.()||realpathSync(bwrap)!==bwrap)throw Error('HOSTED_PATH');
   for(const f of ['/usr','/usr/lib','/usr/lib/agentic-ci350',bwrap]){
    const st=lstatSync(f);if(st.uid!==0||(st.mode&0o6022)!==0)throw Error('HOSTED_MODE');
   }
  }
  const tool=pinned(toolPath,p.tool),probe=pinned(probePath,p.probe);
  root=mkdtempSync(join(tmpdir(),'abp-tier2-'));
  const launcherFile=join(root,'bwrap'),toolFile=join(root,'tool'),probeFile=join(root,'probe'),seccomp=join(root,'filter'),marker=join(root,'host-marker');
  for(const [path,bytes] of [[launcherFile,launcher],[toolFile,tool],[probeFile,probe]] as const)writeFileSync(path,bytes,{mode:0o500,flag:'wx'});
  writeFileSync(seccomp,filter(),{mode:0o400,flag:'wx'});writeFileSync(marker,'ABP controlled canary',{mode:0o400,flag:'wx'});
  canary=await startCanary();
  try{if(!lstatSync(canary.socketPath).isSocket())return finish('EXTERNAL_REQUIRED','UNIX_CANARY_UNAVAILABLE')}catch{return finish('EXTERNAL_REQUIRED','UNIX_CANARY_UNAVAILABLE')}
  await connectControl({host:'127.0.0.1',port:canary.port});await connectControl({path:canary.socketPath});
  const baselineHits=canary.hits();if(baselineHits!==2)return finish('EXTERNAL_REQUIRED','CANARY_CONTROL_FAILED');
  const launch=(file:string,args:string[],data='')=>execute(hosted?bwrap:launcherFile,[...policy,'--ro-bind',file,'/tool','--remount-ro','/','--seccomp','3','--','/tool',...args],seccomp,data);
  const probeResult=await launch(probeFile,[readlinkSync('/proc/self/ns/net'),readlinkSync('/proc/self/ns/pid'),marker,canary.socketPath]);
  try{
   const j=JSON.parse(probeResult.out);
   if(Array.isArray(j.checks)&&j.checks.length===10&&j.checks.every((x:unknown)=>x===0||x===1))checks=CHECK_NAMES.map((name,n)=>({name,passed:j.checks[n]===1}));
  }catch{}
  if(probeResult.failed||probeResult.code!==0)return finish(probeResult.code===99?'DENIED':'EXTERNAL_REQUIRED','PROBE_FAILED: '+(probeResult.err||String(probeResult.code)).trim().slice(0,240));
  if(checks.length!==10||checks.some(x=>!x.passed)||canary.hits()!==baselineHits)return finish('DENIED','ISOLATION_CANARY_FAILED');
  const result=await launch(toolFile,['hash'],input);
  if(result.failed||result.code!==0||result.out!==inputSHA256+'\n'||canary.hits()!==baselineHits)return finish('DENIED','FIXED_TOOL_ORACLE_FAILED');
  return finish('PASS_SCOPED','FIXED_SHA256_TOOL_ONLY',inputSHA256);
 }catch(e){const reason=String((e as Error).message).slice(0,240);return finish(reason.includes('PIN_MISMATCH')?'DENIED':'EXTERNAL_REQUIRED',reason)}
 finally{let clean=true;try{await canary?.close()}catch{clean=false}try{if(root)rmSync(root,{recursive:true,force:true})}catch{clean=false}if(!clean)return finish('EXTERNAL_REQUIRED','CLEANUP_FAILED')}
}
// A receipt is a hash-bound observation, not independent host attestation.
export function verifyObservation(value:Receipt):boolean{
 if(!value||typeof value!=='object')return false;
 const {evidenceSHA256,...body}=value;
 return isPin(evidenceSHA256)&&sha(JSON.stringify(body))===evidenceSHA256;
}
