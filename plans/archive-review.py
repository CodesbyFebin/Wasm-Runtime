"""Generate the exact bytes an external reviewer may sign, or verify their detached response.
Only accepts a fingerprint already pinned in the separately trusted main policy.
"""
import argparse,time,hashlib,json,sys,importlib.util,base64
from pathlib import Path
spec=importlib.util.spec_from_file_location('reviewer', Path(__file__).with_name('reviewer.py'))
r=importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)
def main():
    p=argparse.ArgumentParser()
    p.add_argument('mode',choices=('request','verify'))
    p.add_argument('sha')
    p.add_argument('archive',type=Path)
    p.add_argument('issued',type=int)
    p.add_argument('--trusted-policy',type=Path)
    p.add_argument('--public-der',type=Path)
    p.add_argument('--signature',type=Path)
    a=p.parse_args()
    now=int(time.time())
    r.need(0<=now-a.issued<=86400,'Invalid review window')
    with a.archive.open('rb') as stream:
        digest=hashlib.file_digest(stream,'sha256').hexdigest()
    msg=r.review_message(a.sha,digest,a.issued)
    if a.mode=='request':
        sys.stdout.buffer.write(msg)
        return
    r.need(a.trusted_policy and a.public_der and a.signature,'Need policy, DER and detached signature')
    pin=r.policy(a.trusted_policy)['reviewerKeySha256']
    r.verify_proof({'issued':a.issued,'spki':base64.b64encode(a.public_der.read_bytes()).decode(),
         'signature':base64.b64encode(a.signature.read_bytes()).decode()},pin,a.sha,digest,now)
    print(json.dumps(dict(candidate=a.sha,sha256=digest,verifiedWithCallerSuppliedPolicy=True,
        deploymentAuthorized=False)))
if __name__=='__main__':
    try: main()
    except Exception as e: sys.exit('BLOCKED '+str(e))
