/* ISOLATED world. No fetch, eval, synthetic events, page-world messaging or form submission. */
(()=>{
'use strict';if(globalThis.ABPDomGuard)return;
const G=globalThis.ABPGateway,check=G.check;
function snapshot(a){
 check(location.protocol==='https:'&&window.top===window,'DOCUMENT_DENIED');G.action(a,location.origin);
 const html=document.documentElement.outerHTML;check(html.length<=500000,'DOM_TOO_LARGE');
 let target=null,live=null;
 if(a.kind==='dom.setValue'){
   const found=[...document.querySelectorAll('[data-abp-target]')].filter(e=>e.getAttribute('data-abp-target')===a.target);
   check(found.length===1,'TARGET_NOT_UNIQUE');target=found[0];
   check(target instanceof HTMLTextAreaElement&&!target.form&&!target.closest('form')&&!target.disabled&&!target.readOnly&&target.getClientRects().length>0&&target.getAttribute('autocomplete')==='off','TARGET_NOT_OPTED_IN');
   check(typeof target.value==='string'&&target.value.length<=4096,'TARGET_VALUE_LIMIT');
   live=[target.value,target.selectionStart,target.selectionEnd,target.maxLength];check(target.maxLength<0||a.value.length<=target.maxLength,'TARGET_VALUE_LIMIT');
 }
 return {target,raw:{url:location.href,html,live}};
}
async function observe(a){let x=snapshot(a),h=await G.digest(x.raw),y=snapshot(a);check(x.target===y.target&&G.canonical(x.raw)===G.canonical(y.raw),'DOM_DRIFT');return {stateHash:h,pageUrl:location.href}}
async function execute(b){
 check(Date.now()<b.expires&&location.href===b.pageUrl,'APPROVAL_EXPIRED_OR_NAVIGATED');
 let x=snapshot(b.action),h=await G.digest(x.raw),y=snapshot(b.action);
 check(h===b.stateHash&&x.target===y.target&&G.canonical(x.raw)===G.canonical(y.raw)&&Date.now()<b.expires,'DOM_DRIFT');
 if(b.action.kind==='network.get')return {stateHash:h}; // only the worker may send a request
 // No await between final comparison and the single setter. Never dispatch input/change/submit.
 const setter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;
 setter.call(y.target,b.action.value);
 check(y.target.value===b.action.value,'DOM_OUTCOME_MISMATCH');
 return {stateHash:h,observed:await G.digest({kind:'dom.setValue',target:b.action.target,value:y.target.value})};
}
globalThis.ABPDomGuard=Object.freeze({observe,execute});
})();
