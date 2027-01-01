const icons={grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',layers:'m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',terminal:'M2 4h20v16H2zM6 9l3 3-3 3M12 15h5',code:'m7 7-5 5 5 5M17 7l5 5-5 5M14 3l-4 18',shield:'M12 2 3 6v6q0 6 9 10 9-4 9-10V6zM8 12l3 3 5-6',pulse:'M2 12h5l3-8 4 16 3-8h5',database:'M3 6a9 3.5 0 1 1 18 0A9 3.5 0 1 1 3 6M3 6v12a9 3.5 0 0 0 18 0V6M3 12a9 3.5 0 0 0 18 0',cpu:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',mesh:'M9 5a3 3 0 1 1 6 0 3 3 0 1 1-6 0M1 18a3 3 0 1 1 6 0 3 3 0 1 1-6 0M17 18a3 3 0 1 1 6 0 3 3 0 1 1-6 0M12 8v4m-6 4 6-4 6 4',cube:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',seal:'M2 12a10 10 0 1 1 20 0 10 10 0 1 1-20 0m6 0 3 3 5-6',export:'M12 2v13m-5-5 5 5 5-5M3 15v6h18v-6',key:'M21 8a6 6 0 1 1-12 0 6 6 0 1 1 12 0m-10 5-9 9v-5l8-7M5 19l2 2',folder:'M3 5h7l2 2h9v13H3zM3 10h18',doc:'M5 2h10l4 5v15H5zM14 2v6h5M9 12h6m-6 4h5',monitor:'M2 4h20v13H2zM12 17v4m-4 0h8',tool:'M15 3a6 6 0 0 0-6 8L2 18l4 4 7-7a6 6 0 0 0 8-7l-4 4-5-5z'};
const svg=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>';
function button(parent,task,icon,label){
 const b=document.createElement('button');b.dataset.task=task;b.innerHTML=svg(icon);b.append(label);el(parent).append(b);return b;
}
const home=el('home'),mods=cfg.modules,dir=el('directory'),find=el('find'),records=el('records');
let filter='all',pendingLaunch=0,ready=false;
const getModule=k=>mods.find(m=>m.key===k),goals=[
 ['original:manifest','code','Manifest DSL'],['compact:browser-agents','mesh','Browser agents'],['original:runtime','cpu','Runtime fabric'],['original:terminal','terminal','Terminal'],['original:sql','database','SQL workspace'],['original:files','folder','Files'],['original:editor','code','Code editor']];
for(const it of goals)button('routes',...it);
for(const it of [['compact:mcp','layers','MCP & tools'],['original:policy','shield','Policy & identity'],['original:evidence','seal','Evidence vault'],['original:sealed','key','Recovery']])button('tools',...it);
for(const n of root.querySelectorAll('[data-icon]'))n.insertAdjacentHTML('afterbegin',svg(n.dataset.icon));
function plane(index,id,icon,title,label,color){
 const b=button('planes',id,icon,title);b.style.setProperty('--t',color);
 b.insertAdjacentHTML('afterbegin','<svg class="hex" viewBox="0 0 220 166" aria-hidden="true"><defs><linearGradient id="s'+index+'" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".37"/><stop offset=".56" stop-color="currentColor" stop-opacity=".05"/><stop offset="1" stop-color="currentColor" stop-opacity=".43"/></linearGradient></defs><g stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"><path fill="currentColor" opacity=".11" d="M8 56 110 18 212 56V119L110 164 8 119Z"/><path fill="url(#s'+index+')" d="M8 43Q8 39 13 37L105 3Q110 1 115 3L207 37Q212 39 212 43V101Q212 105 207 107L115 146Q110 148 105 146L13 107Q8 105 8 101Z"/><path d="M8 99v10q0 4 5 6l92 39q5 2 10 0l92-39q5-2 5-6V99" opacity=".46" fill="none"/></g></svg>');
 const info=document.createElement('small');info.textContent=label;b.append(info)
}
plane(1,'original:sandbox','cpu','Rust / WASM','Policy runtime','#ff8463');
plane(2,'original:linux','terminal','Linux guests','WebVM · v86','#54ecea');
plane(3,'compact:gpu-inference','cube','Local AI','Models · WebGPU','#bc90ff');
const agents=[['Architect','cube','Plan','manifest'],['Forge','tool','Isolate','sandbox'],['Sentinel','shield','Inspect','security'],['Oracle','database','Classify','vault'],['Verifier','seal','Validate','assurance'],['Sealer','key','Seal','evidence']];
agents.forEach(([name,ic,verb,id])=>{const b=button('agents','original:'+id,ic,name);b.title='Open '+getModule('original:'+id).name;const small=document.createElement('small');small.textContent=verb;b.append(small)});
const quick=['original:editor','compact:pglite','compact:wasm-workers','original:security'];
const theme=['#ff8b70','#62e2dc','#ca9bff','#ffba74'];
let favorites=[];
try{const list=JSON.parse(localStorage.getItem('ab340-pins')||'[]');if(Array.isArray(list))favorites=[...new Set(list.filter(k=>getModule(k)))].slice(0,62)}catch{}
function redraw(){
 const keys=[...new Set([...favorites,...quick])].slice(0,4);el('pinned').replaceChildren();
 el('favTitle').textContent=favorites.length?'Pinned & quick access':'Quick access';
 keys.forEach((k,i)=>{
  const m=getModule(k),b=button('pinned',k,({'original:editor':'code','compact:pglite':'database','compact:wasm-workers':'cpu','original:security':'shield'})[k]||'layers','');b.className='shortcut';b.style.setProperty('--t',theme[i]);const t=document.createElement('span');t.textContent=m.name;
  const s=document.createElement('small');s.textContent=m.op;t.append(s);b.append(t);
 });
}
redraw();
function rows(){
 const q=find.value.trim().toLowerCase(),list=mods.filter(m=>(filter==='all'||filter==='pins'&&favorites.includes(m.key)||m.key.split(':')[0]===filter)&&[m.name,m.key,m.op].join(' ').toLowerCase().includes(q));
 el('items').replaceChildren();el('matches').textContent=list.length?list.length+' modules · Star a module to pin it':'No matching modules';
 for(const b of el('filters').children)b.setAttribute('aria-pressed',String(b.dataset.filter===filter));
 for(const m of list){
  const item=document.createElement('div'),op=document.createElement('small'),b=document.createElement('button'),star=document.createElement('button');
  b.textContent=m.name;b.className='launch';b.dataset.task=m.key;op.textContent=m.key.split(':')[0]+' · '+m.op;b.append(op);
  const on=favorites.includes(m.key);star.textContent=on?'★':'☆';star.className=on?'saved':'';star.setAttribute('aria-label',(on?'Unpin ':'Pin ')+m.name);star.onclick=()=>{
    favorites=on?favorites.filter(x=>x!==m.key):[m.key,...favorites];
    try{localStorage.setItem('ab340-pins',JSON.stringify(favorites))}catch{}
    const pos=el('items').scrollTop;rows();el('items').scrollTop=pos;redraw()
  };
  item.className='item';item.append(star,b);el('items').append(item)
 }
}
function library(){if(!ready)return;filter='all';find.value='';rows();dir.showModal();find.focus()}
find.oninput=rows;find.onkeydown=e=>{if(e.key==='Enter')el('items').querySelector('.launch')?.click()};
const gates=[['01 · Managed browser','Managed extension installation and approved site coverage'],['02 · Isolation','OS isolation across the deployed workers'],['03 · GPU','Physical hardware dispatch and verified readback'],['04 · Identity','Public federation and enterprise sign-in'],['05 · Settlement','External payment authorization and confirmation'],['06 · Independent review','A separately trusted reviewer must sign the archive'],['07 · Coverage','Full mediation of legacy and external actions']];
function row(title,txt,kind,detail){
 const line=document.createElement('div'),name=document.createElement('span'),d=document.createElement('small'),v=document.createElement('span');
 line.className='checkrow';v.className='verdict '+kind;v.textContent=txt;name.textContent=title;if(detail){d.textContent=detail;name.append(d)}line.innerHTML='<i class="dot '+kind+'"></i>';line.append(name,v);return line;
}
function checks(){return [...document.querySelectorAll('#bootStages .boot-row')].map(x=>[x.querySelector('b').textContent,x.querySelector('.boot-status').textContent,x.querySelector('small').textContent])}
const resultKind=s=>/^pass/i.test(s)?'pass':/^fail/i.test(s)?'fail':'conditional';
function inspect(task){
 const release=task==='gates';el('recordTitle').textContent=release?'Production gates · 0 of 7':'Startup diagnostics';
 el('recordBody').replaceChildren(...(release?gates.map(([t,d])=>row(t,'OPEN','conditional',d)):checks().map(([t,s,d])=>row(t,s,resultKind(s),d))));
 records.showModal();
}
function screen(isHome){
 home.hidden=!isHome;
 el('overview').setAttribute('aria-current','page');
 el('brand').setAttribute('aria-pressed',String(isHome));
 if(isHome){frame.hidden=true;el('classic').setAttribute('aria-pressed','false');el('compact').setAttribute('aria-pressed','false')}
 for(const n of document.body.children)if(n!==host&&!['SCRIPT','STYLE'].includes(n.tagName)){
  if(isHome&&!n.inert){n.setAttribute('data-ab-home','');n.inert=true}
  if(!isHome&&n.hasAttribute('data-ab-home')){n.inert=false;n.removeAttribute('data-ab-home')}
 }
}
async function launch(k){
 if(!ready)return;
 const job=++pendingLaunch;
 if(dir.open)dir.close();
 if(k==='home'){await show(false);screen(true);home.scrollTop=0;return}
 const compact=k==='compact'||k.startsWith('compact:');
 screen(false);await show(compact);
 if(job!==pendingLaunch||!getModule(k))return;
 const id=k.split(':')[1];
 if(!compact){
  const b=document.querySelector('#appShortcuts button[data-open="'+id+'"]');if(!b)throw Error('Module unavailable');
  b.closest('details')?.setAttribute('open','');b.click();return;
 }
 const end=Date.now()+18000;
 for(;;){
  if(job!==pendingLaunch)return;
  const doc=frame.contentDocument,field=doc?.querySelector('input.os-address');
  if(field&&doc.querySelector('[role=tab][aria-selected=true]')){
   const w=frame.contentWindow;
   Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set.call(field,'agentic://'+id);
   field.dispatchEvent(new w.Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,25));
   if(job===pendingLaunch)field.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',code:'Enter',bubbles:true}));return
  }
  if(Date.now()>end)throw Error('Compact workspace did not start');await new Promise(r=>setTimeout(r,60))
 }
}
function action(k){
 if(k==='library')return library();
 if(k==='gates'||k==='report')return inspect(k);
 if(k==='proof')return el('proof').click();
 launch(k).catch(e=>{el('recordTitle').textContent='Workspace unavailable';el('recordBody').textContent=e.message;records.showModal()})
}
el('classic').onclick=()=>action('original');el('compact').onclick=()=>action('compact');el('brand').onclick=el('overview').onclick=()=>action('home');
el('report').onclick=()=>document.querySelector('#bootReportBtn').click();
root.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.hasAttribute('data-dismiss'))b.closest('dialog').close();
 else if(b.dataset.filter){filter=b.dataset.filter;rows()}
 else if(b.dataset.task)action(b.dataset.task)
});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&ready&&!root.querySelector('dialog[open]')){e.preventDefault();library()}});
function onBoot(){
 const boot=document.getElementById('bootOverlay'),enter=document.getElementById('bootEnter');
 function sync(){
  host.hidden=!boot.hidden;
  if(!boot.hidden){host.style.visibility='hidden';return}
  host.style.visibility='visible';const all=checks(),passed=all.filter(x=>resultKind(x[1])==='pass').length;
  el('ready').textContent=passed+'/'+all.length;
  el('checkCaption').textContent=all.filter(x=>resultKind(x[1])==='conditional').length+' conditional · '+all.filter(x=>resultKind(x[1])==='fail').length+' failed';
  el('bars').replaceChildren(...all.map(([t,s])=>{const i=document.createElement('i');i.className=resultKind(s);i.title=t+' · '+s;return i}));
  el('highlights').replaceChildren(...all.slice(0,6).map(([t,s])=>row(t,s,resultKind(s))));
  ready=true;screen(true);home.setAttribute('tabindex','-1');home.focus({preventScroll:true})
 }
 const observer=new MutationObserver(sync);observer.observe(boot,{attributes:true,attributeFilter:['hidden']});sync();
 const auto=()=>{if(!enter.disabled&&document.querySelector('#bootState').textContent==='READY')setTimeout(()=>{if(!boot.hidden&&!enter.disabled&&document.querySelector('#bootState').textContent==='READY'&&!boot.dataset.manual)enter.click()},1200)};
 new MutationObserver(auto).observe(enter,{attributes:true,attributeFilter:['disabled']});auto();
 boot.addEventListener('pointerdown',()=>boot.dataset.manual='1');boot.addEventListener('keydown',()=>boot.dataset.manual='1')
}
document.addEventListener('DOMContentLoaded',onBoot,{once:true});
async function gpuProbe(){
 const result={qualified:false,state:'UNAVAILABLE',message:'WebGPU unavailable on this device.'};
 if(!navigator.gpu)return result;
 let device;
 try{
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
  if(!adapter)return result;
  const info=adapter.info||{},deviceLabel=[info.vendor,info.architecture,info.device,info.description].filter(Boolean).join(' ');
  const software=!!(adapter.isFallbackAdapter||info.isFallbackAdapter||/swiftshader|llvmpipe|software|lavapipe|warp|fallback|virtual|mesa offscreen/i.test(deviceLabel));
  result.adapter=deviceLabel||'Undisclosed';result.software=software;
  device=await adapter.requestDevice();
  const count=16*16, size=count*4;
  const buf=usage=>device.createBuffer({size,usage});
  const input=buf(GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST),out=buf(GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC),read=buf(GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST);
  const v=Uint32Array.from({length:count},(_,i)=>(i*13+7)%29);device.queue.writeBuffer(input,0,v);
  const module=device.createShaderModule({code:'@group(0) @binding(0) var<storage,read> a:array<u32>; @group(0) @binding(1) var<storage,read_write> b:array<u32>; @compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u) { var s=0u; for(var k=0u;k<16u;k++){s+=a[id.y*16u+k]*a[k*16u+id.x];} b[id.y*16u+id.x]=s; }'});
  const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}});
  const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[input,out].map((buffer,binding)=>({binding,resource:{buffer}}))});
  const cmd=device.createCommandEncoder(),pass=cmd.beginComputePass();pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(2,2);pass.end();
  cmd.copyBufferToBuffer(out,0,read,0,size);device.queue.submit([cmd.finish()]);await read.mapAsync(GPUMapMode.READ);
  const data=new Uint32Array(read.getMappedRange()).slice();read.unmap();
  for(let i=0;i<count;i++){
   let sum=0;for(let k=0;k<16;k++)sum+=v[(i>>4)*16+k]*v[k*16+i%16];
   if(data[i]!==sum)return {...result,state:'MISMATCH',message:'Readback mismatch at element '+i}
  }
  return {...result,state:software?'SOFTWARE':'UNATTESTED',message:'256 products matched the CPU reference. '+(software?'Software adapter excluded.':'Physical hardware needs independent verification.'),sha256:await hash(data.buffer)}
 }catch{return {...result,state:'ERROR',message:'The GPU test could not complete.'}}
 finally{device?.destroy()}
}
el('gpuCheck').onclick=async()=>{
 const b=el('gpuCheck');b.disabled=true;
 try{
  const probe=await gpuProbe();
  el('recordTitle').textContent='WebGPU readback';
  el('recordBody').replaceChildren(row('Device',probe.state,'conditional',probe.adapter||'No adapter'),row('Matrix test',probe.sha256?'MATCH':'OPEN',probe.sha256?'pass':'conditional',probe.message),row('Physical qualification','OPEN','conditional',probe.sha256||'No result digest'));
  if(!records.open)records.showModal();
 }finally{b.disabled=false}
};
