import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {qualifyRuntime} from './suite.mjs';
const bytes=fs.readFileSync(new URL('../dist/runtime.wasm',import.meta.url));
console.log(JSON.stringify({...await qualifyRuntime(bytes),sha256:createHash('sha256').update(bytes).digest('hex')},null,2));
