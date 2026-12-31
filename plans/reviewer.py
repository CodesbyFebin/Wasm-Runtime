"""Read-only gate. Never check out, install or run the candidate in this job."""
import os,sys,subprocess,json,re,datetime as dt
from pathlib import Path
repo='CodesbyFebin/Wasm-Runtime'
def need(valid,why):
 if not valid:raise ValueError(why)
def api(endpoint):
 return json.loads(subprocess.check_output(['gh','api','repos/'+repo+'/'+endpoint],timeout=25))
def policy():
 d=json.loads(Path('.github/policy/promotion-reviewer.json').read_bytes())
 need(d.get('enabled') is True and d['schemaVersion']==1 and d['type']=='Bot' and d['slug']=='rc310-reviewer' and d['login']=='rc310-reviewer[bot]','Unconfigured reviewer')
 need(all(type(d[k]) is int and d[k]>0 for k in ('id','botUserId')),'Missing app ID or bot user ID')
 need(d['productionReviewer']=='CodesbyFebin' and d['record']=='plans/app-registration-20261231.md','Wrong operator record')
 return d
def inputs():
 sha=os.environ.get('CANDIDATE_SHA','');digest=os.environ.get('ARCHIVE_SHA256','')
 need(re.fullmatch('[a-f0-9]{40}',sha) and re.fullmatch('[a-f0-9]{64}',digest),'Candidate and archive digests required')
 return sha,digest
def verify():
 sha,digest=inputs()
 policyRef=os.environ.get('GITHUB_SHA')
 need(os.getenv('GITHUB_REPOSITORY')==repo and os.getenv('GITHUB_REF')=='refs/heads/main','Use the protected default branch')
 d=policy()
 need(api('commits/main')['sha']==policyRef,'Policy ref changed')
 need(api('branches/main')['protected'] is True,'Unprotected default branch')
 need(api('commits/qualification/rc310')['sha']==sha,'Stale branch head')
 need(api('compare/'+sha+'...'+policyRef)['status'] in ('identical','ahead'),'Candidate must first pass protected integration')
 checks=api('commits/'+sha+'/check-runs?check_name=promotion-review&filter=all&per_page=100')
 need(0<checks['total_count']==len(checks['check_runs'])<=100,'Absent or truncated review checks')
 runs=[c for c in checks['check_runs'] if c['name']=='promotion-review' and c['app']['id']==d['id'] and c['app']['slug']==d['slug']]
 need(bool(runs),'No check from pinned app')
 c=max(runs,key=lambda x:x['id'])
 need(c['head_sha']==sha and c['status']=='completed' and c['conclusion']=='success' and c['external_id']=='sha256:'+digest,'Current pinned check does not approve this archive')
 age=dt.datetime.now(dt.timezone.utc)-dt.datetime.fromisoformat(c['completed_at'].replace('Z','+00:00'))
 need(0<=age.total_seconds()<=86400,'Review expired')
 env=api('environments/production')
 need(any(r.get('type')=='required_reviewers' and r.get('prevent_self_review') is True and len(r.get('reviewers',[]))==1 and r['reviewers'][0]['type']=='User' and r['reviewers'][0]['reviewer']['login']==d['productionReviewer'] for r in env['protection_rules']),'Production reviewer protection missing')
 print(json.dumps({'candidate':sha,'zip':digest,'app':d['id'],'check':c['id'],'scope':'Review prerequisite only','deploymentAuthorized':False}))
if __name__=='__main__':
 try:verify()
 except Exception as exc:sys.exit('BLOCKED '+str(exc))
