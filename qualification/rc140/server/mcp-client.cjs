'use strict';
const cp=require('node:child_process'),path=require('node:path'),readline=require('node:readline');
async function call(text,pin){
 const p=cp.spawn(process.execPath,[path.join(__dirname,'mcp.cjs'),pin],{stdio:['pipe','pipe','ignore'],env:{PATH:'/usr/bin:/usr/sbin',LANG:'C'},cwd:__dirname});
 let rl=readline.createInterface({input:p.stdout}),it=rl[Symbol.asyncIterator](),timer;
 const send=x=>p.stdin.write(JSON.stringify({jsonrpc:'2.0',...x})+'\n');
 const read=async(id)=>{let r=await it.next();if(r.done)throw Error('MCP_CLOSED');let x=JSON.parse(r.value);if(x.id!==id||x.error||!x.result)throw Error('MCP_FAILED');return x.result};
 const work=async()=>{send({id:1,method:'initialize',params:{protocolVersion:'2024-11-05',capabilities:{},clientInfo:{name:'abp-gateway',version:'11.0.90'}}});let init=await read(1);if(init.protocolVersion!=='2024-11-05')throw Error('MCP_VERSION');send({method:'notifications/initialized'});send({id:2,method:'tools/list'});let l=await read(2);if(l.tools.length!==1||l.tools[0].name!=='artifact.sha256')throw Error('TOOL_DRIFT');send({id:3,method:'tools/call',params:{name:'artifact.sha256',arguments:{text}}});let r=await read(3);if(r.content?.length!==1||!/^[a-f0-9]{64}$/.test(r.content[0].text))throw Error('MCP_OUTCOME');return r.content[0].text};
 try{return await Promise.race([work(),new Promise((_,rej)=>timer=setTimeout(()=>rej(Error('MCP_TIMEOUT')),16000))])}finally{clearTimeout(timer);p.stdin.end();p.kill();rl.close()}
}
module.exports={call};
