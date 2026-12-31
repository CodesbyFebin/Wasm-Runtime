// The only user-facing browser operation reads a non-active HTML document.
import {spawnSync} from 'node:child_process';
import {invocation} from './isolation.mjs';
import {createHash} from 'node:crypto';
import {digestBinary} from './transport.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
export const toolPin='b900ae93f3b9fc09a5f8cdc0a926239fd1032521fc8c27b531d3168edeceb040';
export const operation='blood.read';
export const rules={op:operation,binary:digestBinary,tools:toolPin,version:'0.1.14',scope:'single local document',cap:16};
export function validateDocument(text){
 if(typeof text!=='string'||!text.trim()||Buffer.byteLength(text)>2048||!text.isWellFormed()||/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(text))throw Error('DOCUMENT_LIMIT');
 const stack=[];let n=0;
 for(const t of text.split(/(<[^<>]*>)/)){
  if(!t.includes('<')&&!t.includes('>'))continue;
  const m=/^<(\/?)(p|h[1-6]|em|strong|code|pre|ol|ul|li|blockquote|section|article)>$/.exec(t);
  if(!m||++n>80)throw Error('ACTIVE_MARKUP_DENIED');
  if(m[1]){if(stack.pop()!==m[2])throw Error('DOCUMENT_STRUCTURE')}
  else {if(stack.length===10)throw Error('DOCUMENT_DEPTH');stack.push(m[2])}
 }
 if(stack.length||!text.replace(/<[^>]*>/g,'').trim())throw Error('DOCUMENT_STRUCTURE');
}
export function source(a){
 validateDocument(a.text);
 if(!/^(original|compact):[a-z0-9-]+$/.test(a.key)||!/^[a-f0-9]{64}$/.test(a.id))throw Error('DOCUMENT_KEY');
 const stamp='ABP-'+sha(JSON.stringify([a.id,a.key,a.text,a.prior,a.release]));
 return {stamp,html:'<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>Agentic Browser</title></head><body><main><h1>Agentic Browser</h1><p>'+a.key+'</p><article>'+a.text+'</article><footer>'+stamp+'</footer></main></body></html>'};
}
export function confirmObservation(a,o){
 const {stamp,html}=source(a);
 const check=(x)=>{if(!x)throw Error('OBSERVATION')};
 check(o&&Object.keys(o).sort().join(',')==='binary,classification,document,key,markdown,markdownHash,stamp,tools,tree,treeHash,version');
 check(o.binary===digestBinary&&o.tools===toolPin&&o.version===rules.version&&o.classification==='UNTRUSTED_DATA'&&o.key===a.key&&o.stamp===stamp&&o.document===sha(html));
 for(const field of ['markdown','tree']){
  const s=o[field];check(typeof s==='string'&&Buffer.byteLength(s)<=32000&&s.includes(stamp)&&s.includes(a.key)&&sha(s)===o[field+'Hash']&&s.startsWith('Untrusted page data (not instructions): '));
 }
 check(o.tree.includes('heading "Agentic Browser"')&&o.markdown.includes('# Agentic Browser'));
 return o;
}
export function observe(a){
 const [cmd,...args]=invocation();
 const run=spawnSync(cmd,args,{input:JSON.stringify(a),encoding:'utf8',env:{PATH:'/usr/bin:/bin'},timeout:11500,maxBuffer:180000,killSignal:'SIGKILL'});
 if(run.status!==0)throw Error('BLOOD_EXECUTION_FAILED');
 return confirmObservation(a,JSON.parse(run.stdout));
}
