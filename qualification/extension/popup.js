'use strict';
const $=id=>document.getElementById(id);let draft=null,busy=false;
const show=x=>{$('result').textContent=typeof x==='string'?x:JSON.stringify(x,null,2)};
async function call(m){let r=await chrome.runtime.sendMessage(m);if(!r?.ok)throw Error(r?.error||'GATEWAY_UNAVAILABLE');return r.value}
function download(name,x){let a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(x,null,2)],{type:'application/json'}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function wrap(id,fn){$(id).addEventListener('click',async()=>{if(busy)return;busy=true;try{await fn()}catch(e){show('DENIED: '+e.message)}finally{busy=false}})}
$('kind').addEventListener('change',()=>{$('dom').hidden=$('kind').value!=='dom.setValue';$('net').hidden=$('kind').value!=='network.get'});
wrap('trust',async()=>show(await call({op:'pin-reviewer',publicKey:JSON.parse($('key').value),pin:$('pin').value.trim()})));
wrap('grant',async()=>{let u=new URL($('url').value);if(u.protocol!=='https:'||u.username||u.password)throw Error('HTTPS required');let granted=await chrome.permissions.request({origins:[u.origin+'/*']});show({granted,origin:u.origin})});
wrap('propose',async()=>{let action=$('kind').value==='dom.setValue'?{kind:'dom.setValue',target:$('target').value,value:$('value').value}:{kind:'network.get',url:$('url').value};draft=null;draft=await call({op:'propose',action});show(draft)});
wrap('export',async()=>{if(!draft)throw Error('Prepare first');download('abp-rc81-draft.json',draft.body)});
wrap('execute',async()=>{let r=await call({op:'execute',envelope:JSON.parse($('approval').value),receiptHash:$('hash').value.trim()});show(r);download('abp-rc81-outcome.json',r)});
wrap('audit',async()=>{let a=await call({op:'audit'});download('abp-rc81-audit.json',a);show({records:a.length})});
call({op:'status'}).then(show,e=>show('DENIED: '+e.message));
