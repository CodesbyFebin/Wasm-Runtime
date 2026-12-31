import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {DatabaseSync as WASM} from '../../tools/node-sqlite-shim/sqlite-shim.mjs';
import {mkdtempSync,rmSync,linkSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {open} from '../kernel.mjs';
import {catalog} from '../operations.mjs';
import {release} from '../verify.mjs';
import {invocation} from '../isolation.mjs';
function space(t){const d=mkdtempSync(join(tmpdir(),'ab320-'));t.after(()=>rmSync(d,{force:true,recursive:true}));return d}
function seal(k){
 const {op,key,example:text}=catalog[0],p=k.propose('original','one',{op,key,text,agent:'Orion'});
 const {head,body}=k.decide('review',{id:p.id,actionHash:p.actionHash,decision:'ALLOW'});
 return {head,count:body.revision,pin:k.pin,release}
}
test('pinned ledger survives restart and accepts an authentic extension',t=>{
 const dir=space(t),a=open(dir),cp=seal(a);a.close();const b=open(dir,cp);seal(b);b.close();const c=open(dir,cp);assert.equal(c.verified().count,2);c.close()
});
test('a truncated chain fails even when the remaining prefix is signed',t=>{
 const dir=space(t),a=open(dir);seal(a);const cp=seal(a);a.close();
 const b=new DatabaseSync(join(dir,'ledger.sqlite'));b.exec('delete from receipts where revision=2');b.close();
 assert.throws(()=>open(dir,cp),/CHECKPOINT_DIVERGENCE/)
});
test('anchor binds release, key, count, chain head and exact schema',t=>{
 const dir=space(t),a=open(dir),cp=seal(a);a.close();
 for(const bad of [{release:'a'.repeat(64)},{head:cp.pin},{pin:cp.head},{count:0},{unexpected:1}])assert.throws(()=>open(dir,{...cp,...bad}),/CHECKPOINT|SCHEMA/)
});
test('reject key hard links and dangling WAL symlinks',t=>{
 const dir=space(t);open(dir).close();const link=join(dir,'other');linkSync(join(dir,'executor.pem'),link);assert.throws(()=>open(dir),/PRIVATE_FILES/);
 rmSync(link);symlinkSync(link,join(dir,'ledger.sqlite-wal'));assert.throws(()=>open(dir),/PRIVATE_FILES/)
});
test('SQL.js allows only the exact integrity pragma in the read wrapper',t=>{
 const db=new WASM(join(space(t),'r'));assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');
 for(const q of ['pragma journal_mode=off','PRAGMA quick_check; PRAGMA user_version=2','PRAGMA writable_schema=1'])assert.throws(()=>db.prepare(q).all(),/READ_QUERY_REQUIRED/);db.close()
});
test('unknown sandbox modes never fall back to the local launch plan',()=>{
 assert.throws(()=>invocation('x'),/NATIVE_ISOLATION_REQUIRED/);assert.equal(invocation('local')[0],process.execPath)
});
