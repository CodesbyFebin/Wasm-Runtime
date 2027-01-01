import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {start} from '../server.mjs';
import {open} from '../kernel.mjs';
import {catalog,exact,execute} from '../operations.mjs';
function temp(t){const d=mkdtempSync(join(tmpdir(),'ab350-'));t.after(()=>rmSync(d,{recursive:true,force:true}));return d}
const {key,op,example:text}=catalog[0],input={key,op,text,agent:'Orion'};
test('single-use operator link, duplicate keys, session role and strict request shape',async t=>{
 const s=await start({ports:[0,0,0],dir:temp(t)});
 async function post(i,path,p,token,code=200){
  const res=await fetch(s.urls[i]+'/trust/'+path,{method:'POST',headers:{Origin:s.urls[i],'Content-Type':'application/json',Authorization:'Bearer '+token},body:typeof p==='string'||p instanceof Buffer?p:JSON.stringify(p)});
  const data=await res.json();assert.equal(res.status,code,JSON.stringify(data).slice(0,100));return data
 }
 try{
 const login={code:s.operatorURL.split('#')[1]};
 const {token}=await post(0,'session',login);await post(0,'session',login,null,403);
 await post(0,'checkpoint',{},token,403);
 await post(0,'queue',{'':true},token,403);await post(0,'queue?module=web',{},token,403);
 await post(1,'session',{code:'invalid'},null,403);
 for(const body of ['{"code":"","co\\u0064e":""}','{"x":{"n":1,"n":1}}','{"constructor":"x"}','{"__proto__":1}','['.repeat(51)+'0'+']'.repeat(51)]){
   const r=await post(2,'session',body,null,403);assert.match(r.error,/DUPLICATE_FIELD|RESERVED_FIELD|JSON_LIMIT/)
 }
 const worker=(await post(2,'session',{code:''})).token;
 await post(2,'checkpoint',{},worker,403);
 const p=await post(2,'propose',input,worker);
 const decision={id:p.id,actionHash:p.actionHash,decision:'ALLOW'};
 const receipt=await post(0,'decide',decision,token);
 const c=await post(0,'checkpoint',{},token);
 assert.equal(c.head,receipt.head);assert.equal(c.count,1);
 await post(0,'logout',{},token);await post(0,'checkpoint',{},token,403);
 await post(0,'session',login,null,403)
 }finally{await s.close()}
});
test('withdrawal binds to exact session and action and immediately invalidates approvals',t=>{
 const k=open(temp(t));try{
 const p=k.propose('original','one',input);
 assert.throws(()=>k.cancel('other',p));assert.throws(()=>k.cancel('one',{...p,actionHash:'0'.repeat(64)}));
 assert.equal(k.cancel('one',p).withdrawn,true);assert.throws(()=>k.cancel('one',p));
 assert.throws(()=>k.decide('operator',{id:p.id,actionHash:p.actionHash,decision:'ALLOW'}));assert.equal(k.verified().count,0)
 }finally{k.close()}
});
test('a saturated queue cannot crowd out a second session',t=>{
 const k=open(temp(t));try{
 for(let i=0;i<12;i++)k.propose('original','one',input);
 assert.throws(()=>k.propose('original','one',input),/SESSION_QUEUE_LIMIT/);
 k.propose('original','two',input);k.revoke('one');assert.equal(k.queue().length,1)
 }finally{k.close()}
});
test('field names must match individually, including delimiters',()=>{
 assert.throws(()=>exact({'id,actionHash':1},'id,actionHash'));exact({},'')
});
test('structured module operations reject duplicate members even inside nested records',()=>{
 const key0='original:settings',op=catalog.find(q=>q.key===key0).op;
 for(const text of ['{"theme":"\\ud800"}','{"\\udcff":"value"}','{"size":1e999}'])
   assert.throws(()=>execute({key:key0,op,text},{}),/INVALID_UNICODE|NUMBER_RANGE/);
 for(const [key,text] of [['original:settings','{"theme":"light","theme":"dark"}'],['compact:openapi','{"openapi":"3.1.0","paths":{"/a":{"get":{},"get":{}}}}']]){
   const m=catalog.find(q=>q.key===key);assert.throws(()=>execute({key,op:m.op,text},{}),/DUPLICATE_FIELD/)
 }
});
