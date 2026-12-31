// Run from a trusted checkout on the independent reviewer's workstation.
import {createPublicKey,verify,createHash} from 'node:crypto';
import {readFileSync,createReadStream} from 'node:fs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const repo = 'CodesbyFebin/Wasm-Runtime';
export async function review(config,keyFile,signatureFile,candidate,archive,seconds) {
  assert.equal(config.schemaVersion,1);
  assert.equal(config.enabled,true);
  assert.equal(config.type,'Bot');
  assert.equal(config.id,6483278);
  assert.equal(config.botUserId,376035113);
  assert.equal(config.repositoryId,1517368571);
  assert.equal(config.slug,'rc310-reviewer');
  assert.equal(config.login,'rc310-reviewer[bot]');
  assert.match(candidate,/^[0-9a-f]{40}$/);
  assert.match(seconds,/^[1-9][0-9]{9}$/);
  const issued = Number(seconds);
  const age = Math.floor(Date.now()/1000)-issued;
  assert(age>=0 && age<=86400,'Expired or future review');
  assert(config.reviewerKeySha256, 'Independent reviewer key is not pinned');
  const key = readFileSync(keyFile,'utf8');
  assert(key.trim().startsWith('-----BEGIN PUBLIC KEY-----') && !key.includes('PRIVATE KEY'),'Expected SPKI public key only');
  const pub = createPublicKey(key);
  assert.equal(pub.asymmetricKeyType,'ed25519');
  const der = pub.export({type:'spki',format:'der'});
  assert.equal(createHash('sha256').update(der).digest('hex'),config.reviewerKeySha256);
  const h = createHash('sha256');
  for await(const chunk of createReadStream(archive)) h.update(chunk);
  const digest = h.digest('hex');
  const sig = readFileSync(signatureFile);
  const message = Buffer.from(['ABP_REVIEW_V2',repo,candidate,digest,seconds,'APPROVE',''].join('\n'));
  assert(verify(null,message,pub,sig),'Review signature mismatch');
  const proof = {issued,spki:der.toString('base64'),signature:sig.toString('base64')};
  return {digest, proof};
}

async function report() {
  const config = JSON.parse(readFileSync(new URL('../.github/policy/promotion-reviewer.json',import.meta.url)));
  const args = process.argv.slice(2);
  assert.equal(args.length,5,'Expected public key, signature, commit, ZIP, Unix seconds');
  const {digest,proof} = await review(config,...args);
  const candidate = args[2];
  const token = process.env.REVIEW_INSTALLATION_TOKEN;
  assert(token,'App installation token required');
  const api = async (path,body)=>{
    const r = await fetch('https://api.github.com/'+path,{method:body?'POST':'GET',redirect:'error',
      signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json',
      'Content-Type':'application/json'},body:body&&JSON.stringify(body)});
    assert(r.ok,'GitHub HTTP '+r.status);
    return r.json();
  };
  const scope = await api('installation/repositories');
  assert.equal(scope.total_count,1);
  assert.equal(scope.repositories.length,1);
  assert.equal(scope.repositories[0].full_name,repo);
  assert.equal(scope.repositories[0].id,config.repositoryId);
  const actor = await api('users/rc310-reviewer%5Bbot%5D');
  assert.equal(actor.type,'Bot');
  assert.equal(actor.id,config.botUserId);
  assert.equal(actor.login,config.login);
  const commit = await api('repos/'+repo+'/commits/qualification/rc310');
  assert.equal(commit.sha,candidate);
  const check = await api('repos/'+repo+'/check-runs',{name:'promotion-review',head_sha:candidate,
    external_id:'sha256:'+digest,status:'completed',conclusion:'success',
    output:{title:'Signed independent review of this archive',summary:JSON.stringify(proof)}});
  assert.equal(check.app.id,config.id);
  assert.equal(check.app.slug,config.slug);
  assert.equal(check.external_id,'sha256:'+digest);
  assert.equal(check.head_sha,candidate);
  console.log(check.html_url);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await report();
