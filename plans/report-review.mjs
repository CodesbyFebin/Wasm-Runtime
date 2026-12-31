// Run only on the independently administered reviewer system with an installation token.
import {createPublicKey,verify,createHash} from 'node:crypto';
import {readFileSync,createReadStream} from 'node:fs';
import assert from 'node:assert/strict';
const [keyFile,signatureFile,candidate,archive]=process.argv.slice(2);
assert.match(candidate,/^[0-9a-f]{40}$/);
const config=JSON.parse(readFileSync('.github/policy/promotion-reviewer.json'));
assert(config.enabled===true&&Number.isSafeInteger(config.id)&&config.id>0&&config.slug==='rc310-reviewer');
const pub=createPublicKey(readFileSync(keyFile));assert.equal(pub.asymmetricKeyType,'ed25519');
assert.equal(createHash('sha256').update(pub.export({type:'spki',format:'der'})).digest('hex'),process.env.REVIEW_KEY_SHA256);
const h=createHash('sha256');for await(const chunk of createReadStream(archive))h.update(chunk);
const digest=h.digest('hex'),repo='CodesbyFebin/Wasm-Runtime';
const message=Buffer.from(['ABP_REVIEW_V1',repo,candidate,digest,'APPROVE',''].join('\n'));
assert(verify(null,message,pub,readFileSync(signatureFile)),'Review signature mismatch');
const token=process.env.REVIEW_INSTALLATION_TOKEN;assert(token,'App installation token required');
const api=async (path,body)=>{
 const r=await fetch('https://api.github.com/'+path,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json'},body:body&&JSON.stringify(body)});
 assert(r.ok,'GitHub HTTP '+r.status);return r.json()
};
const scope=await api('installation/repositories');assert.equal(scope.total_count,1);assert.equal(scope.repositories[0].full_name,repo);
const commit=await api('repos/'+repo+'/commits/qualification/rc310');assert.equal(commit.sha,candidate);
const check=await api('repos/'+repo+'/check-runs',{name:'promotion-review',head_sha:candidate,external_id:'sha256:'+digest,status:'completed',conclusion:'success',output:{title:'Signed independent review of this archive',summary:'ZIP SHA-256 '+digest+'. This check does not deploy the product.'}});
assert.equal(check.app.id,config.id);assert.equal(check.app.slug,config.slug);console.log(check.html_url)
