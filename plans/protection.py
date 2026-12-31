"""Collect and enforce the active rule, reporting ownership coverage separately."""
from pathlib import Path
import subprocess,json,hashlib,os,base64
def get(endpoint):
    return json.loads(subprocess.check_output(['gh','api','repos/CodesbyFebin/Wasm-Runtime/'+endpoint],timeout=25))
def need(cond):
    if not cond: raise ValueError('main protection could not be confirmed')
base=get('branches/main')
need(base['name']=='main' and base['protected'] is True)
rules=get('rules/branches/main')
active={r['type']:r.get('parameters',{}) for r in rules if r.get('ruleset_id')==30996511}
need({'deletion','non_fast_forward','pull_request'}<=active.keys())
p=active['pull_request']
need(p['require_code_owner_review'] is True and p['dismiss_stale_reviews_on_push'] is True)
sha=base['commit']['sha']
refs=get('git/trees/'+sha+'?recursive=1')
need(refs['truncated'] is False)
owners=Path('.github/CODEOWNERS').read_bytes()
matched=[r for r in refs['tree'] if r['path']=='.github/CODEOWNERS']
deployed=False
if matched:
    need(len(matched)==1 and matched[0]['mode']=='100644')
    deployed=base64.b64decode(get('git/blobs/'+matched[0]['sha'])['content'])==owners
need(get('branches/main')['commit']['sha']==sha)
print(json.dumps(dict(branch='main',commit=sha,qualification=os.environ['GITHUB_SHA'],rules=rules,
    ownerFileSha256=hashlib.sha256(owners).hexdigest(),exactOwnerFileOnMain=deployed,
    deploymentAuthorized=False)))
