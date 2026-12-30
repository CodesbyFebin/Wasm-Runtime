/* Isolated content-script bridge. Only extension service-worker messages accepted. */
(()=>{
'use strict';if(globalThis.__ABP_RC81_CONTENT__)return;globalThis.__ABP_RC81_CONTENT__=true;
const G=globalThis.ABPGateway,{observe,execute}=globalThis.ABPDomGuard;
chrome.runtime.onMessage.addListener((m,s,reply)=>{
 if(s.id!==chrome.runtime.id||s.tab||!m||m.channel!=='abp.rc81.worker')return false;
 (async()=>{if(m.op==='observe')return observe(m.action);if(m.op==='execute')return execute(m.body);G.deny('ACTION_DENIED')})().then(v=>reply({ok:true,value:v}),e=>reply({ok:false,error:String(e.message||e)}));return true;
});
})();
