'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const binary=path.join(__dirname,'../native/tool');
function run(mode,text='',pin){if(process.platform!=='linux'||process.arch!=='x64')throw Error('LINUX_X64_REQUIRED');if(!['canary','hash'].includes(mode))throw Error('TOOL_DENIED');
 const bytes=fs.readFileSync(binary);if(sha(bytes)!==pin)throw Error('NATIVE_BINARY_DRIFT');
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'abp-native-'));try{fs.writeFileSync(path.join(root,'tool'),bytes,{mode:0o500,flag:'wx'});
 const p=cp.spawnSync('/usr/bin/unshare',['-Urnmipf','--kill-child','--propagation','private','/usr/sbin/chroot',root,'/tool',mode],{input:text,encoding:'utf8',timeout:5000,maxBuffer:16384,env:{PATH:'/usr/bin:/usr/sbin',LANG:'C'},cwd:'/',stdio:['pipe','pipe','pipe']});
 if(p.error||p.status!==0)throw Error('ISOLATION_FAILED '+(p.status??'timeout'));return p.stdout.trim();
 }finally{fs.rmSync(root,{recursive:true,force:true})}}
module.exports={run,sha,binary};
