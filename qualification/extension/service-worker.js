/* RC82 mandatory gateway for this extension's supported actions. */
'use strict';
importScripts('gateway-core.js','journal.js','network.js');
const G=ABPGateway,J=ABPJournal.ledger();
const POPUP=chrome.runtime.getURL('popup.html');
// Event handlers are registered synchronously on every worker incarnation.
// Do not keep the worker artificially alive. Navigation events wake it.
let navQueue=Promise.resolve(),navFault=false;const inFlight=new Map();
function scheduleRevocation(tabId,reason){
 for(const [_,x] of inFlight)if(x.tabId===tabId)x.controller.abort(Error('NAVIGATION_REVOKED'));
 navQueue=navQueue.then(()=>J.revokeTab(tabId,reason)).catch(()=>{navFault=true});
}
function topNavigation(d){if(d.frameId===0)scheduleRevocation(d.tabId,'TOP_LEVEL_NAVIGATION')}
chrome.webNavigation.onBeforeNavigate.addListener(topNavigation);
chrome.webNavigation.onCommitted.addListener(topNavigation);
chrome.webNavigation.onHistoryStateUpdated.addListener(topNavigation);
chrome.webNavigation.onReferenceFragmentUpdated.addListener(topNavigation);
chrome.tabs.onRemoved.addListener(tabId=>scheduleRevocation(tabId,'TAB_CLOSED'));
chrome.tabs.onReplaced.addListener((added,removed)=>{scheduleRevocation(removed,'TAB_REPLACED');scheduleRevocation(added,'TAB_REPLACED')});
function startupRevoke(reason){for(const x of inFlight.values())x.controller.abort(Error(reason));navQueue=navQueue.then(()=>J.revokeAll(reason)).catch(()=>{navFault=true})}
chrome.runtime.onStartup.addListener(()=>startupRevoke('BROWSER_RESTART'));
chrome.runtime.onInstalled.addListener(()=>startupRevoke('EXTENSION_INSTALL_OR_UPDATE'));
async function navBarrier(){await navQueue;G.check(!navFault,'NAVIGATION_STORAGE_FAILURE')}
async function liveFrame(tabId,expectedDoc,expectedUrl){let f=await chrome.webNavigation.getFrame({tabId,frameId:0});G.check(f&&f.documentId===expectedDoc&&f.url===expectedUrl&&f.documentLifecycle==='active','DOCUMENT_DRIFT');return f}

async function identity(){
 let i=await J.get('state','executor');if(i)return i;
 let key=await crypto.subtle.generateKey(G.algorithm,false,['sign','verify']),pub=G.publicPart(await crypto.subtle.exportKey('jwk',key.publicKey));let item={key:key.privateKey,publicKey:pub,pin:await G.pin(pub)};
 try{await J.add('state','executor',item);return item}catch{let old=await J.get('state','executor');G.check(old,'IDENTITY_STORAGE_FAILED');return old}
}
async function activeTab(){
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true});G.check(tab&&Number.isSafeInteger(tab.id)&&tab.url,'ACTIVE_TAB_REQUIRED');G.site(tab.url);return tab;
}
async function pinReviewer(m){
 G.exact(m,'op,publicKey,pin');G.check(await G.pin(m.publicKey)===m.pin,'REVIEWER_PIN_MISMATCH');const i=await identity();G.check(i.pin!==m.pin,'REVIEWER_MUST_DIFFER');
 const old=await J.get('state','reviewer');if(old){G.check(old.pin===m.pin,'REVIEWER_ALREADY_PINNED');return {pin:old.pin}}
 await J.add('state','reviewer',{publicKey:m.publicKey,pin:m.pin});return {pin:m.pin};
}
async function exchange(tabId,docId,message){
 let x=await chrome.tabs.sendMessage(tabId,{channel:'abp.rc81.worker',...message},{documentId:docId});G.check(x&&x.ok===true,x?.error||'DOCUMENT_UNAVAILABLE');return x.value;
}
async function propose(m){
 G.exact(m,'op,action');let reviewer=await J.get('state','reviewer');G.check(reviewer,'REVIEWER_NOT_CONFIGURED');
 let i=await identity(),tab=await activeTab(),u=G.site(tab.url);G.action(m.action,u.origin);await navBarrier();let epoch=await J.epoch(tab.id);
 if(m.action.kind==='network.get')G.check(await chrome.permissions.contains({origins:[u.origin+'/*']}),'HOST_PERMISSION_REQUIRED');
 let injected=await chrome.scripting.executeScript({target:{tabId:tab.id},world:'ISOLATED',files:['gateway-core.js','dom-guard.js','content-script.js']});
 let main=injected.find(x=>x.frameId===0);G.check(main&&main.documentId,'DOCUMENT_ID_REQUIRED');
 let snapshot=await exchange(tab.id,main.documentId,{op:'observe',action:m.action});G.check(snapshot.pageUrl===tab.url,'NAVIGATION_DRIFT');
 let now=Date.now(),body={schema:'abp.extension.mandate.1',issuer:reviewer.pin,audience:i.pin,nonce:G.random(),issued:now,expires:now+120000,tabId:tab.id,documentId:main.documentId,pageUrl:tab.url,stateHash:snapshot.stateHash,action:m.action};G.validateBody(body);
 await liveFrame(tab.id,main.documentId,tab.url);await navBarrier();await J.prepare(body,await G.digest(body),epoch);
 return {body,digest:await G.digest(body),reviewer:reviewer.pin,executor:i.pin};
}
async function execute(m){
 G.check(typeof m.receiptHash==='string'&&/^[0-9a-f]{64}$/.test(m.receiptHash)&&m.envelope?.body,'RECEIPT_REQUIRED');G.exact(m,'op,envelope,receiptHash');let b=m.envelope.body;
 G.validateBody(b);await navBarrier();let lease=await J.get('leases',b.nonce);G.check(lease?.status==='prepared','MISSING_OR_CONSUMED');
 let i=await identity(),reviewer=await J.get('state','reviewer');await G.authorize({envelope:m.envelope,receiptHash:m.receiptHash,expected:lease.body,reviewer,audience:i.pin});
 let tab=await activeTab();G.check(tab.id===b.tabId&&tab.url===b.pageUrl,'NAVIGATION_DRIFT');
 if(b.action.kind==='network.get')G.check(await chrome.permissions.contains({origins:[G.site(b.pageUrl).origin+'/*']}),'HOST_PERMISSION_REQUIRED');
 // Consume BEFORE invoking an effect. An interrupted worker never replays a consumed lease.
 await liveFrame(b.tabId,b.documentId,b.pageUrl);await navBarrier();await J.consume(b.nonce,m.receiptHash,b.issuer,await G.digest(b),b.expires,lease.epoch);
 const controller=new AbortController();inFlight.set(b.nonce,{tabId:b.tabId,controller});
 let status='ambiguous',observed,result;
 try{
  await navBarrier();G.check(!controller.signal.aborted&&await J.epoch(b.tabId)===lease.epoch,'NAVIGATION_REVOKED');await liveFrame(b.tabId,b.documentId,b.pageUrl);G.check(!controller.signal.aborted,'NAVIGATION_REVOKED');let verified=await exchange(b.tabId,b.documentId,{op:'execute',body:b});
  G.check(verified.stateHash===b.stateHash,'STATE_HASH_MISMATCH');
  if(b.action.kind==='network.get'){
   // Navigation and permission checked again immediately before fetch; not atomic with DOM.
   let active=await activeTab();G.check(active.id===b.tabId&&active.url===b.pageUrl,'NAVIGATION_DRIFT');
   G.check(await chrome.permissions.contains({origins:[G.site(b.pageUrl).origin+'/*']}),'HOST_PERMISSION_REQUIRED');
   await navBarrier();G.check(!controller.signal.aborted&&await J.epoch(b.tabId)===lease.epoch,'NAVIGATION_REVOKED');await liveFrame(b.tabId,b.documentId,b.pageUrl);G.check(!controller.signal.aborted,'NAVIGATION_REVOKED');result=await ABPNetwork.getApproved(b,controller.signal);observed=await G.digest(result);
  }else{G.check(typeof verified.observed==='string'&&/^[0-9a-f]{64}$/.test(verified.observed),'OUTCOME_MISSING');observed=verified.observed;result={target:b.action.target}}
  G.check(!controller.signal.aborted,'NAVIGATION_REVOKED');status='completed';
 }catch(e){result={code:String(e.message||e).slice(0,160),note:'Consumed; effect may be ambiguous. Never retry automatically.'};observed=await G.digest(result)}
 inFlight.delete(b.nonce);let receipt=await G.makeOutcome({body:b,authHash:m.receiptHash,status,observed,executor:i.publicKey,key:i.key});
 await J.finish(b.nonce,m.receiptHash,{authorization:m.envelope,outcome:receipt,result});return {status,authorization:m.envelope,outcome:receipt,result};
}
async function route(m){
 G.check(m&&typeof m==='object','INVALID_MESSAGE');
 switch(m.op){
 case 'status':G.exact(m,'op');{let i=await identity(),r=await J.get('state','reviewer');return {executor:i.pin,reviewer:r?.pin||null,mode:'governed-always'}}
 case 'pin-reviewer':return pinReviewer(m);
 case 'propose':return propose(m);
 case 'execute':return execute(m);
 case 'audit':G.exact(m,'op');await navBarrier();{let i=await identity(),out=[];for(let x of await J.list()){let entry={nonce:x.body.nonce,status:x.status,bodyHash:x.bodyHash,receipt:x.receipt||null,authorization:x.authorization||null};if(x.revocation){let body={schema:'abp.extension.revocation.1',nonce:x.body.nonce,bodyHash:x.bodyHash,executor:i.pin,...x.revocation,exportedAt:Date.now()};entry.revocation={body,publicKey:i.publicKey,signature:await G.sign(i.key,'ABP_EXTENSION_REVOCATION_V1',body)}}out.push(entry)}return out}
 default:G.deny('ACTION_DENIED');
 }
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
 // No page-world/content-script/external message can request effects or set a reviewer.
 if(s.id!==chrome.runtime.id||s.url!==POPUP||s.tab){reply({ok:false,error:'UNTRUSTED_SENDER'});return false}
 route(m).then(v=>reply({ok:true,value:v}),e=>reply({ok:false,error:String(e.message||e)}));return true
});
