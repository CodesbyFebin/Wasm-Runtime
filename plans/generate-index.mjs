import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const rel=f=>new URL('../registry/'+f,import.meta.url),load=f=>readFileSync(rel(f));
const hash=b=>createHash('sha256').update(b).digest('hex');
const expected='3edea491e46527d134eaa2a814ff342cafe36bb6122099af84f7abf3998c5410',build_sha='384022ad7450ee7ba8c1f09681f7152e652a0860';
const bytes=load('rc310/runtime.wasm'),sha256=hash(bytes),module=new WebAssembly.Module(bytes),inst=new WebAssembly.Instance(module);
assert.equal(sha256,expected);assert.equal(load('rc310/runtime.wasm.sha256').toString().trim(),expected);
assert.equal(inst.exports.memory.buffer.byteLength,65536);assert.throws(()=>inst.exports.memory.grow(1),RangeError);
const imports=WebAssembly.Module.imports(module),symbols=WebAssembly.Module.exports(module);
assert.equal(imports.length,0);
const path='rc310/runtime.wasm',name='wasm-runtime',version='0.1.0-rc310',target='wasm32-unknown-unknown',rust_version='1.85.0',repo='https://github.com/CodesbyFebin/Wasm-Runtime';
const build_command='sh build-rust.sh',ci_run=repo+'/actions/runs/52947755705';
const flags=['--edition=2021','--target',target,'--crate-type','cdylib',...['opt-level=z','panic=abort','lto=yes','codegen-units=1','strip=symbols','link-arg=-zstack-size=4096','link-arg=--initial-memory=65536','link-arg=--max-memory=65536'].flatMap(v=>['-C',v])];
const data={
 'rc310/provenance.json':{source_sha:build_sha,build_command,build_runner:'github-actions/ubuntu-24.04',ci_run,archive_sha256:'a0cd900b57b64499c111e52dbf64d4ea04b20dfc58140d9b7b2c54504288fb19',archive:'Agentic-Browser-Ultimate-11.0-MAX-RC310-FULLSTACK.zip',wasm_sha256:sha256,signed_by:null,signed_at:null,reviewer_status:'unverified',scope:'Historical RC310 distribution. Builder provenance does not sign the full archive.'},
 'rc310/metadata.json':{name,version,description:'Bounded zero-import core WebAssembly policy runtime for Agentic Browser RC310',license:'NOASSERTION',repository:repo,branch:'qualification/rc310',build:{rust:rust_version,target,flags,imports,exports:symbols,initial_memory_pages:1,max_memory_pages:1,input_limit:inst.exports.input_limit(),source:'src/lib.rs'},qualification:{browser_targets:['Google Chrome 159.0.8154.112','Edge 159.0.4402.72','Chromium 151.0.7922.34','Firefox 153.0','WebKit 26.5','Blood Browser 0.1.14'],results:'62 module contexts and 484 WASM checks per target in the RC310 archive',ci_run,production:false}}
};
const encode=o=>JSON.stringify(o,null,2)+'\n';
data['index.json']={schemaVersion:1,updated:'2026-12-31',packages:[{name,version,path,sha256,size_bytes:bytes.length,imports,exports:symbols.map(x=>x.name),target,rust_version,build_sha,status:'qualified',qualification:'Scoped WASM compatibility across six browser targets',production_qualified:false,files:Object.fromEntries([...Object.entries(data).map(([k,v])=>[k,hash(encode(v))]),...['rc310/package.blood','rc310/runtime.wasm.sha256'].map(k=>[k,hash(load(k))])])}]};
for(const [file,value]of Object.entries(data))if(process.argv.includes('--write'))writeFileSync(rel(file),encode(value));else assert.equal(load(file).toString(),encode(value),file)
