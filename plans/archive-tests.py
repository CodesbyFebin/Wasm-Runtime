"""Genuine ephemeral Ed25519 signatures over this test source only."""
import tempfile,subprocess,time,hashlib,json,unittest,sys
from pathlib import Path
class Approval(unittest.TestCase):
    def test_detached(self):
        base=Path(__file__).resolve()
        key='bd3e53f14cd69b864c680678afa3a110d4c3d560'
        epoch=str(int(time.time()))
        with tempfile.TemporaryDirectory() as d:
            def run(*args,ok=True):
                p=subprocess.run(args,cwd=d,capture_output=True)
                self.assertEqual(p.returncode==0,ok,str(p.stderr))
                return p.stdout
            def call(mode,*more,sha=key,source=base,issued=epoch,ok=True):
                return run(sys.executable,'-IB',base.with_name('archive-review.py'),mode,sha,source,issued,*more,ok=ok)
            here=Path(d)
            msg=call('request')
            self.assertIn(hashlib.sha256(base.read_bytes()).hexdigest().encode(),msg)
            (here/'challenge').write_bytes(msg)
            run('openssl','genpkey','-algorithm','Ed25519','-out','tmp')
            der=run('openssl','pkey','-in','tmp','-pubout','-outform','DER')
            (here/'key.der').write_bytes(der)
            run('openssl','pkeyutl','-sign','-inkey','tmp','-rawin','-in','challenge','-out','sig')
            (here/'tmp').unlink()
            policy=json.loads((base.parents[1]/'.github/policy/promotion-reviewer.json').read_bytes())
            args=['--trusted-policy','policy','--public-der','key.der','--signature','sig']
            def trust(pin):
                policy['reviewerKeySha256']=pin
                (here/'policy').write_text(json.dumps(policy))
            trust(None);call('verify',*args,ok=False)
            trust('0'*64);call('verify',*args,ok=False)
            trust(hashlib.sha256(der).hexdigest())
            self.assertIs(json.loads(call('verify',*args))['deploymentAuthorized'],False)
            call('verify',*args,source='challenge',ok=False)
            call('verify',*args,sha='0'*40,ok=False)
            call('verify',*args,issued='1',ok=False)
            (here/'sig').write_bytes((here/'sig').read_bytes()[:-1])
            call('verify',*args,ok=False)
if __name__=='__main__':unittest.main()
