// Serve one approved byte string. No request can select a file or a remote origin.
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
import {connect} from './transport.mjs';
import {source,confirmObservation,rules,toolPin} from './blood.mjs';
import {hash,digest,validate} from './operations.mjs';
import {readlinkSync,existsSync} from 'node:fs';
if(process.argv.length>2){
 const [net,pid]=process.argv.slice(2);
 if(!net||!pid||readlinkSync('/proc/self/ns/net')===net||readlinkSync('/proc/self/ns/pid')===pid||!process.getuid()||existsSync('/etc/passwd')||existsSync('/app/ab320/kernel.mjs')||!/^CapEff:\s+0+$/m.test(readFileSync('/proc/self/status','utf8')))process.exit(99);
}
const a=JSON.parse(readFileSync(0,'utf8'));
if(a.op!==rules.op||validate(a.key,a.op,a.text)!==a.cap)throw Error('SCOPE');
const {html,stamp}=source(a);
const path='/'+randomBytes(28).toString('hex');
let served=0,origin,mcp;
const srv=createServer({requestTimeout:3000},(req,res)=>{
 if(req.method!=='GET'||req.url!==path||'http://'+req.headers.host!==origin||served!==0){res.writeHead(404);res.end();return}
 served++;
 res.writeHead(200,{'Content-Type':'text/html; charset=UTF-8','Content-Security-Policy':"default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",'Cache-Control':'no-store','Referrer-Policy':'no-referrer','Connection':'close'});res.end(html)
});
try{
 srv.listen(0,'127.0.0.1');await once(srv,'listening');
 origin='http://127.0.0.1:'+srv.address().port;
 mcp=await connect(origin);
 if(digest(mcp.list)!==toolPin)throw Error('TOOL_DRIFT');
 const nav=await mcp.call('goto',{url:origin+path,timeoutMs:4000});
 if(!nav.endsWith(origin+path)||served!==1)throw Error('TARGET_DRIFT');
 const markdown=await mcp.call('markdown',{limit:32000}),tree=await mcp.call('tree',{limit:32000});
 const o={binary:rules.binary,tools:toolPin,version:rules.version,classification:'UNTRUSTED_DATA',document:hash(html),key:a.key,stamp,markdown,tree,markdownHash:hash(markdown),treeHash:hash(tree)};
 process.stdout.write(JSON.stringify(confirmObservation(a,o)));
}finally{srv.close();srv.closeAllConnections();await mcp?.close()}
