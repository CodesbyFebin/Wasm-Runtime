// This profile can only execute the bundled, read-only capture adapter.
import {existsSync,readlinkSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
export function invocation(mode=process.env.AB_ISOLATION??'local',guest=false){
 const node=process.execPath;
 if(mode==='local'&&!guest)return [node,join(root,'ab320/observe.mjs')];
 if(mode!=='required'||process.platform!=='linux'||!process.getuid()||!existsSync('/usr/bin/bwrap'))throw Error('NATIVE_ISOLATION_REQUIRED');
 const cmd=['/usr/bin/bwrap','--unshare-all','--die-with-parent','--new-session','--clearenv','--cap-drop','ALL'];
 if(guest)cmd.push('--uid','65534','--gid','65534');
 for(const p of ['/usr','/lib','/lib64'])if(existsSync(p))cmd.push('--ro-bind',p,p);
 cmd.push('--proc','/proc','--dev','/dev','--tmpfs','/tmp','--chdir','/tmp','--ro-bind',node,'/runtime/node');
 for(const f of ['ab320/observe.mjs','ab320/operations.mjs','ab320/blood.mjs','ab320/transport.mjs','ab320/isolation.mjs','ab320/vendor/blood-browser','rc260/module-map.json','master/wasm-runtime/dist/runtime.wasm'])
   cmd.push('--ro-bind',join(root,f),'/app/'+f);
 cmd.push('/usr/bin/prlimit','--nofile=256:256','--cpu=8:8','--core=0:0','/runtime/node','/app/ab320/observe.mjs',readlinkSync('/proc/self/ns/net'),readlinkSync('/proc/self/ns/pid'));
 return cmd;
}
