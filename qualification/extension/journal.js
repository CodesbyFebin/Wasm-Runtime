/* Durable atomic lease consumption; fail closed on IDB errors or storage exhaustion. */
(function(root){
'use strict';
function ledger(dbName='abp-extension-rc81'){
 let opening;
 function open(){return opening??=new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,1);r.onupgradeneeded=()=>{r.result.createObjectStore('state');r.result.createObjectStore('leases')};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('STORAGE_BLOCKED'))})}
 async function get(store,key){let db=await open();return new Promise((resolve,reject)=>{let t=db.transaction(store),q=t.objectStore(store).get(key);t.oncomplete=()=>resolve(q.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||Error('STORAGE_ABORT'))})}
 async function add(store,key,val){let db=await open();return new Promise((resolve,reject)=>{let t=db.transaction(store,'readwrite'),s=t.objectStore(store);if(store==='leases'){let c=s.count();c.onsuccess=()=>{if(c.result>=200)t.abort();else s.add(val,key)}}else s.add(val,key);t.oncomplete=resolve;t.onabort=()=>reject(t.error||Error('DUPLICATE_OR_LIMIT'));t.onerror=()=>reject(t.error)})}
 async function epoch(tabId){return (await get('state','nav:'+tabId))||0}
 async function prepare(body,bodyHash,expectedEpoch){let db=await open();return new Promise((resolve,reject)=>{
   let t=db.transaction(['state','leases'],'readwrite'),s=t.objectStore('state'),l=t.objectStore('leases'),q=s.get('nav:'+body.tabId),c=l.count(),reason='STORAGE_ABORT',compared=false;
   function compare(){if(compared||q.readyState!=='done'||c.readyState!=='done')return;compared=true;if((q.result||0)!==expectedEpoch||Date.now()>=body.expires){reason='NAVIGATION_DRIFT_OR_EXPIRED';t.abort();return}if(c.result>=200){reason='LEASE_LIMIT';t.abort();return}l.add({body,bodyHash,epoch:expectedEpoch,status:'prepared'},body.nonce)}
   q.onsuccess=compare;c.onsuccess=compare;t.oncomplete=resolve;t.onabort=()=>reject(Error(reason));t.onerror=()=>reject(t.error)
 })}
 async function revokeTab(tabId,reason){let db=await open();return new Promise((resolve,reject)=>{
  let t=db.transaction(['state','leases'],'readwrite'),s=t.objectStore('state'),l=t.objectStore('leases'),q=s.get('nav:'+tabId),count=0;
  q.onsuccess=()=>{let epoch=(q.result||0)+1;s.put(epoch,'nav:'+tabId);let c=l.openCursor();c.onsuccess=()=>{let x=c.result;if(!x)return;let v=x.value;if(v.body.tabId===tabId&&v.status==='prepared'){x.update({...v,status:'revoked',revocation:{reason,at:Date.now(),epoch}});count++}x.continue()}};t.oncomplete=()=>resolve(count);t.onabort=()=>reject(t.error||Error('REVOCATION_ABORT'));t.onerror=()=>reject(t.error)
 })}
 async function revokeAll(reason){let db=await open();return new Promise((resolve,reject)=>{
  let t=db.transaction('leases','readwrite'),l=t.objectStore('leases'),c=l.openCursor(),count=0;c.onsuccess=()=>{let x=c.result;if(!x)return;let v=x.value;if(v.status==='prepared'){x.update({...v,status:'revoked',revocation:{reason,at:Date.now(),epoch:v.epoch??0}});count++}x.continue()};t.oncomplete=()=>resolve(count);t.onabort=()=>reject(t.error||Error('REVOCATION_ABORT'));t.onerror=()=>reject(t.error)
 })}
 async function consume(nonce,hash,issuer,bodyHash,expires,expectedEpoch){let db=await open();return new Promise((resolve,reject)=>{
   let t=db.transaction(['leases','state'],'readwrite'),l=t.objectStore('leases'),s=t.objectStore('state'),q=l.get(nonce),p=s.get('reviewer');let reason='STORAGE_ABORT',compared=false;
   const abort=(r)=>{reason=r;t.abort()};
   function compare(){if(compared||q.readyState!=='done'||p.readyState!=='done')return;compared=true;let v=q.result;if(!v||v.status!=='prepared'||v.bodyHash!==bodyHash){abort('MISSING_OR_CONSUMED');return}if(!p.result||p.result.pin!==issuer){abort('REVIEWER_CHANGED');return}if(Date.now()>=expires){abort('APPROVAL_EXPIRED');return}if(!Number.isSafeInteger(expectedEpoch)||v.epoch!==expectedEpoch){abort('NAVIGATION_EPOCH_REQUIRED');return}let e=s.get('nav:'+v.body.tabId);e.onsuccess=()=>{if((e.result||0)!==expectedEpoch||Date.now()>=expires){abort('NAVIGATION_DRIFT_OR_EXPIRED');return}l.put({...v,status:'consumed',authorization:hash,consumedAt:Date.now()},nonce)}}
   q.onsuccess=compare;p.onsuccess=compare;t.oncomplete=resolve;t.onabort=()=>reject(Error(reason));t.onerror=()=>reject(t.error)
 })}
 async function finish(nonce,authHash,receipt){let db=await open();return new Promise((resolve,reject)=>{let t=db.transaction('leases','readwrite'),s=t.objectStore('leases'),q=s.get(nonce);q.onsuccess=()=>{let v=q.result;if(!v||v.status!=='consumed'||v.authorization!==authHash){t.abort();return}s.put({...v,status:'finished',receipt},nonce)};t.oncomplete=resolve;t.onabort=()=>reject(Error('OUTCOME_CONFLICT'));t.onerror=()=>reject(t.error)})}
 async function list(){let db=await open();return new Promise((resolve,reject)=>{let t=db.transaction('leases'),q=t.objectStore('leases').getAll();t.oncomplete=()=>resolve(q.result);t.onerror=()=>reject(t.error)})}
 return Object.freeze({get,add,epoch,prepare,revokeTab,revokeAll,consume,finish,list});
}
root.ABPJournal=Object.freeze({ledger});
})(globalThis);
