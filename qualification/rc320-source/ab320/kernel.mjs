import {DatabaseSync} from 'node:sqlite';
import {generateKeyPairSync,createPrivateKey,createPublicKey,randomBytes,sign} from 'node:crypto';
import fs from 'node:fs';import {join} from 'node:path';
import {hash,digest,canon,check,exact,validate,execute,policy,map} from './operations.mjs';
import {release,inventory,context,root,verifyBundle,zero,stages} from './verify.mjs';
export const nonce=()=>randomBytes(32).toString('hex');
export function open(dir,anchor){
 if(anchor!==undefined){
  exact(anchor,'release,pin,head,count');
  check(anchor.release===release&&Number.isSafeInteger(anchor.count)&&anchor.count>0&&[anchor.head,anchor.pin].every(x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)),'BAD_CHECKPOINT');
  anchor=Object.freeze({...anchor});
  check(fs.existsSync(join(dir,'ledger.sqlite')),'CHECKPOINT_MISSING_LEDGER');
 }
 const assets=inventory();fs.mkdirSync(dir,{recursive:true,mode:0o700});check(!fs.lstatSync(dir).isSymbolicLink()&&!(fs.statSync(dir).mode&0o077),'PRIVATE_DIRECTORY_REQUIRED');
 const path=join(dir,'executor.pem'),file=join(dir,'ledger.sqlite');
 if(!fs.existsSync(path)){
  check(!fs.existsSync(file),'MISSING_KEY');const pem=generateKeyPairSync('ed25519').privateKey.export({type:'pkcs8',format:'pem'});
  fs.writeFileSync(path,pem,{flag:'wx',mode:0o600,flush:true});
 }
 check(!fs.lstatSync(path).isSymbolicLink()&&!(fs.statSync(path).mode&0o077)&&(!fs.existsSync(file)||!fs.lstatSync(file).isSymbolicLink()),'PRIVATE_FILES_REQUIRED');
 for(const name of [path,file,file+'-shm',file+'-wal',file+'-journal']){
  const st=fs.lstatSync(name,{throwIfNoEntry:false});
  if(st)check(st.isFile()&&st.nlink===1&&st.uid===process.getuid?.(),'PRIVATE_FILES_REQUIRED');
 }
 const key=createPrivateKey(fs.readFileSync(path)),pub=createPublicKey(key),pin=hash(pub.export({type:'spki',format:'der'})),publicKey=pub.export({type:'spki',format:'pem'});
 const db=new DatabaseSync(file);db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=2000; CREATE TABLE IF NOT EXISTS receipts(revision INTEGER PRIMARY KEY,head TEXT NOT NULL UNIQUE,entry TEXT NOT NULL); CREATE TABLE IF NOT EXISTS audit(seq INTEGER PRIMARY KEY,event TEXT,ref TEXT,at INTEGER)');
 const pending=new Map();
 function audit(event,ref){db.prepare('INSERT INTO audit(event,ref,at) VALUES(?,?,?)').run(event,ref,Date.now())}
 function bundle(){
  const entries=db.prepare('SELECT * FROM receipts ORDER BY revision').all().map((r,i)=>{const e=JSON.parse(r.entry);check(canon(e)===r.entry&&e.head===r.head&&r.revision===i+1,'DATABASE_CORRUPT');return e});
  return {format:'ABP-RC320/1',publicKey,release,entries,count:entries.length,root:root(entries.map(e=>e.head)),head:entries.at(-1)?.head??zero}
 }
 function verified(){const b=bundle();
  if(anchor)check(anchor.pin===pin&&b.count>=anchor.count&&anchor.head===b.entries[anchor.count-1].head,'CHECKPOINT_DIVERGENCE');
  if(b.count)verifyBundle(b,pin,b.head,release);return b}
 try{check(db.prepare('PRAGMA quick_check').get().quick_check==='ok','SQLITE_CORRUPT');verified()}catch(e){db.close();throw e}
 const prune=()=>{for(const [id,p] of pending)if(p.expires<=Date.now()){pending.delete(id);audit('EXPIRED',id)}};
 function propose(lineage,session,input){
  prune();exact(input,'key,op,text,agent');const {key:k,op,text,agent}=input;
  check(['original','compact'].includes(lineage)&&typeof k==='string'&&k.startsWith(lineage+':')&&map.agentRosters[lineage].includes(agent),'LINEAGE');
  check(pending.size<128,'QUEUE_LIMIT');const cap=validate(k,op,text),issued=Date.now(),b=verified();
  const a={id:nonce(),key:k,op,text,cap,agent,session:hash(session),base:b.count,prior:b.head,release,policy,issued,expires:issued+120000};
  audit('PROPOSED',a.id);pending.set(a.id,a);return {id:a.id,actionHash:digest(a),expires:a.expires}
 }
 function revoke(session){for(const [id,a] of pending)if(a.session===hash(session)){pending.delete(id);audit('REVOKED',id)}}
 function decide(reviewer,input){
  exact(input,'id,actionHash,decision');const {id,actionHash,decision}=input;
  const a=pending.get(id);check(a,'REVOKED_OR_USED');check(digest(a)===actionHash&&a.session!==hash(reviewer),'REVIEW_BINDING');
  check(['ALLOW','DENY'].includes(decision),'DECISION');pending.delete(id);audit(decision,id);
  if(decision==='DENY')return {denied:true};
  db.exec('BEGIN IMMEDIATE');
  try{
   const b=verified(),at=Date.now();check(at>=a.issued&&at<a.expires,'EXPIRED');check(a.prior===b.head&&a.base===b.count,'STALE_REVISION');
   const review={reviewer:hash(reviewer),actionHash,at,decision,lease:nonce(),until:Math.min(a.expires,at+15000)};
   const ctx=context(b.entries,release,pin,a.key,assets);
   const output=execute(a,ctx),outputHash=digest(output);check(outputHash===digest(execute(a,{...ctx,offline:true,observed:output})),'OUTPUT_MISMATCH');
   const body={action:a,actionHash,review,revision:b.count+1,at:Date.now(),stages,output,outputHash};
   check(body.at<review.until,'EXPIRED');
   const signature=sign(null,Buffer.from(canon(body)),key).toString('base64'),entry={body,signature,head:digest({body,signature})};
   db.prepare('INSERT INTO receipts VALUES(?,?,?)').run(body.revision,entry.head,canon(entry));audit('SEALED',id);db.exec('COMMIT');return entry;
  }catch(e){db.exec('ROLLBACK');audit('FAILED',id);throw e}
 }
 return {propose,revoke,decide,pin,verified,audit,queue(){prune();return [...pending.values()].map(action=>({action,actionHash:digest(action)}))},close:()=>db.close()};
}
