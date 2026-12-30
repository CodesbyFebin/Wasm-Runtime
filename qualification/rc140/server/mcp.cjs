'use strict';
// Private stdio MCP process, not a public unrestricted tool host.
const readline=require('node:readline'),{run}=require('./runner.cjs'),pin=process.argv[2];
require('./gateway-core.js');const T=require('./trust.js');
let initialized=false,ready=false;
const send=v=>process.stdout.write(JSON.stringify(v)+'\n');
readline.createInterface({input:process.stdin,crlfDelay:Infinity}).on('line',line=>{
 let m;try{if(line.length>13000)throw Error('INPUT_LIMIT');m=JSON.parse(line);if(m.jsonrpc!=='2.0')throw Error('RPC_VERSION');
 let result;
 if(m.method==='initialize'&&!initialized&&m.params?.protocolVersion==='2024-11-05'){initialized=true;result={protocolVersion:'2024-11-05',capabilities:{tools:{}},serverInfo:{name:'agentic-browser-native',version:'11.0.90'}}}
 else if(m.method==='notifications/initialized'&&initialized&&m.id===undefined){ready=true;return}
 else if(m.method==='tools/list'&&ready){result={tools:[{name:'artifact.sha256',description:'Hash bounded non-sensitive text using isolated native SHA-256',inputSchema:{type:'object',properties:{text:{type:'string',maxLength:4096}},required:['text'],additionalProperties:false}}]}}
 else if(m.method==='tools/call'&&ready&&m.params?.name==='artifact.sha256'&&Object.keys(m.params.arguments||{}).join(',')==='text'){
 const text=m.params.arguments.text;if(T.dlp(text).length)throw Error('DLP_DENIED');
 const c=JSON.parse(run('canary','',pin));if(!c.filesystemBlocked||!c.inetSocketBlocked||!c.unixSocketBlocked)throw Error('ISOLATION_CANARY_FAILED');
 const hash=run('hash',text,pin);if(!/^[a-f0-9]{64}$/.test(hash))throw Error('INVALID_RESULT');
 result={content:[{type:'text',text:hash}]};
 }else throw Error('METHOD_DENIED');
 if(m.id!==undefined)send({jsonrpc:'2.0',id:m.id,result});
 }catch(e){if(m?.id!==undefined)send({jsonrpc:'2.0',id:m.id,error:{code:-32000,message:String(e.message).slice(0,150)}})}});
