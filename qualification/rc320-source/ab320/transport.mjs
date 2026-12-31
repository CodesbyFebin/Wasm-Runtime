// One isolated MCP transport per task. No shared browser profiles, shell, or control ports.
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
export const digestBinary='54abd7f0cb42145f693a6f00c7dc41aefec8b1a920459214084040d1412be7ef';
const binary=fileURLToPath(new URL('./vendor/blood-browser',import.meta.url));
function openPinned(){
 if(process.platform!=='linux'||process.arch!=='x64'||!(/\bavx2\b/i.test(fs.readFileSync('/proc/cpuinfo','utf8'))))throw Error('BLOOD_LINUX_AVX2_REQUIRED');
 const fd=fs.openSync(binary,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
 try{
  const s=fs.fstatSync(fd);
  if(!s.isFile()||s.size!==28570368||(s.mode&0o022)||!(s.mode&0o100)||createHash('sha256').update(fs.readFileSync(fd)).digest('hex')!==digestBinary)throw Error('BLOOD_INTEGRITY');
  return fd;
 }catch(e){fs.closeSync(fd);throw e}
}
export function inspectBinary(){fs.closeSync(openPinned());return '0.1.14'}
export async function connect(origin,tools=['goto','markdown','tree'],timeoutMs=8500){
 const version='0.1.14';
 if(!/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(origin)||new URL(origin).origin!==origin)throw Error('BLOOD_ORIGIN');
 const home=fs.mkdtempSync(join(tmpdir(),'ab320-task-'));
 let cp,fd;try{fd=openPinned();cp=spawn('/proc/self/fd/3',['mcp','--tools',tools.join(','),'--allow-private-networks','--allow-origin',origin],
 {cwd:home,env:{HOME:home,TMPDIR:home,PATH:'/usr/bin:/bin',LANG:'C.UTF-8',BLOOD_JS_JIT:'0'},detached:true,stdio:['pipe','pipe','ignore',fd]});}catch(e){fs.rmSync(home,{recursive:true,force:true});throw e}finally{if(fd!==undefined)fs.closeSync(fd)}
 const kill=()=>{if(cp.pid&&cp.exitCode===null){try{process.kill(-cp.pid,'SIGKILL')}catch{}}};
 const deadline=setTimeout(kill,timeoutMs);
 const finished=once(cp,'close').catch(()=>[null]);
 let size=0,seq=0,closed=false;
 cp.stdin.on('error',()=>kill());
 cp.stdout.on('data',b=>{if((size+=b.length)>262144)kill()});
 const it=createInterface({input:cp.stdout,crlfDelay:Infinity})[Symbol.asyncIterator]();
 async function close(){
  if(closed)return;closed=true;cp.stdin.end();
  const t=setTimeout(kill,700);const [code]=await finished;
  clearTimeout(t);clearTimeout(deadline);fs.rmSync(home,{recursive:true,force:true});
  if(code!==0)throw Error('BLOOD_EXIT');
 }
 async function send(method,params){
  size=0;const id=++seq,notification=method==='notifications/initialized';
  cp.stdin.write(JSON.stringify({jsonrpc:'2.0',method,params,...(notification?{}:{id})})+'\n');
  if(notification)return;
  const {done,value}=await it.next();
  if(done||Buffer.byteLength(value)>240000)throw Error('BLOOD_STREAM');
  const msg=JSON.parse(value);
  if(msg.jsonrpc!=='2.0'||msg.id!==id||msg.error||!msg.result)throw Error('BLOOD_RPC');
  return msg.result;
 }
 try{
  const init=await send('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'Agentic Browser',version:'11.0.0-rc320'}});
  if(init.protocolVersion!=='2025-11-25'||init.serverInfo?.name!=='blood-browser'||init.serverInfo.version!==version)throw Error('BLOOD_VERSION');
  await send('notifications/initialized',{});
  const list=await send('tools/list',{});
  if(list.nextCursor||list.tools.map(t=>t.name).sort().join(',')!==[...tools].sort().join(','))throw Error('BLOOD_TOOLS');
  return {list,close,send,async call(name,args={}){
   if(!tools.includes(name))throw Error('TOOL_DENIED');
   const r=await send('tools/call',{name,arguments:args});
   if(r.isError!==false||r.content?.length!==1||r.content[0].type!=='text'||typeof r.content[0].text!=='string')throw Error('BLOOD_TOOL_FAILURE');
   return r.content[0].text;
  }};
 }catch(e){await close().catch(()=>{});throw e}
}
