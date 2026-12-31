// Only the disposable GitHub runner uses elevated namespace setup. Never a server endpoint.
import {invocation} from '../isolation.mjs';
import {spawnSync} from 'node:child_process';
import {confirmObservation} from '../blood.mjs';
import {release} from '../verify.mjs';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
const action={key:'original:web',op:'blood.read',cap:16,id:randomBytes(32).toString('hex'),prior:'0'.repeat(64),release,text:'<p>Read inside an isolated private network.</p>'};
const hosted=process.env.GITHUB_ACTIONS==='true';
const [cmd,...args]=[...(hosted?['sudo','-n']:[]),...invocation('required',hosted)];
const p=spawnSync(cmd,args,{input:JSON.stringify(action),encoding:'utf8',timeout:11500,killSignal:'SIGKILL',maxBuffer:180000});
assert.equal(p.status,0,p.stderr);
const observation=confirmObservation(action,JSON.parse(p.stdout));
assert(observation.markdown.includes('inside an isolated private network'));
console.log('AB320_CAPTURE '+JSON.stringify({action,observation,hosted,commit:process.env.GITHUB_SHA}));
