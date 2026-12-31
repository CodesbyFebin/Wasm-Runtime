"""Local cryptographic interoperability checks. No GitHub writes or release credentials."""
import base64
import hashlib
import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile
import time
import unittest

here = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("policy", here/"reviewer.py")
r = importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)


class TestReview(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.work = Path(self.temp.name)
        self.config = r.policy()
        self.now = int(time.time())
        # Sign only the digest of this test file in a disposable directory.
        self.data = Path(__file__).read_bytes()
        self.sha = hashlib.sha1(b"blob " + str(len(self.data)).encode() + b"\0" + self.data).hexdigest()
        self.digest = hashlib.sha256(self.data).hexdigest()
        (self.work/"input").write_bytes(self.data)
        (self.work/"msg").write_bytes(r.review_message(self.sha,self.digest,self.now))
        def ssl(*args):
            return subprocess.check_output(["openssl", *args], cwd=self.work)
        ssl("genpkey","-algorithm","Ed25519","-out","temp.pem")
        ssl("pkey","-in","temp.pem","-pubout","-out","public.pem")
        der = ssl("pkey","-in","temp.pem","-pubout","-outform","DER")
        sig = ssl("pkeyutl","-sign","-inkey","temp.pem","-rawin","-in","msg")
        (self.work/"temp.pem").unlink()
        (self.work/"sig").write_bytes(sig)
        self.pin = hashlib.sha256(der).hexdigest()
        self.proof = dict(issued=self.now,spki=base64.b64encode(der).decode(),signature=base64.b64encode(sig).decode())

    def test_interoperability(self):
        # Call only the local signature verifier. The network publisher is never invoked.
        js = ('import {review} from '+json.dumps((here/"report-review.mjs").as_uri())+';'
              'const [cfg,sha,time]=process.argv.slice(1);'
              'console.log(JSON.stringify(await review(JSON.parse(cfg),"public.pem","sig",sha,"input",time)))')
        result = json.loads(subprocess.check_output(["node","--input-type=module","-e",js,
            json.dumps(dict(self.config,reviewerKeySha256=self.pin)),self.sha,str(self.now)],cwd=self.work))
        self.assertEqual(result,dict(digest=self.digest,proof=self.proof))
        r.verify_proof(result["proof"],self.pin,self.sha,self.digest,self.now)

    def test_unpinned_and_untrusted_keys(self):
        for pin in [None, "0"*64]:
            with self.assertRaises(ValueError):
                r.verify_proof(self.proof,pin,self.sha,self.digest,self.now)

    def test_commit_and_archive_drift(self):
        for sha,digest in [("0"*40,self.digest),(self.sha,"0"*64)]:
            with self.assertRaisesRegex(ValueError, "signature mismatch"):
                r.verify_proof(self.proof,self.pin,sha,digest,self.now)

    def test_retiming_and_expiry(self):
        for now in (self.now-1,self.now+86401):
            with self.assertRaises(ValueError):
                r.verify_proof(self.proof,self.pin,self.sha,self.digest,now)
        with self.assertRaisesRegex(ValueError, "signature mismatch"):
            r.verify_proof(dict(self.proof,issued=self.now-5),self.pin,self.sha,self.digest,self.now)

    def test_identity_mixup(self):
        for name, value in [("id",self.config["botUserId"]),("botUserId",self.config["id"]),
                            ("id",True),("slug","github-actions"),("enabled",False)]:
            p = self.work/"policy"
            p.write_text(json.dumps({**self.config,name:value}))
            with self.assertRaises(ValueError):
                r.policy(p)

    def test_duplicate_keys(self):
        with self.assertRaises(ValueError):
            json.loads('{"id":6483278,"id":376035113}',object_pairs_hook=r.unique)

    def test_malformed_input(self):
        for sha,digest in [(self.sha[:8],self.digest),(self.sha,self.digest+"\n"),("main",self.digest)]:
            with self.assertRaises(ValueError):
                r.inputs(sha,digest)

    def test_untrusted_branch(self):
        import os,sys
        p = subprocess.run([sys.executable,"-IB",str(here/"reviewer.py")],env={
            "PATH":os.environ["PATH"],"GITHUB_REPOSITORY":r.REPO,"GITHUB_REF":"refs/heads/"+r.BRANCH,
            "CANDIDATE_SHA":self.sha,"ARCHIVE_SHA256":self.digest},capture_output=True,text=True)
        self.assertEqual(p.returncode,1)
        self.assertIn("Use the protected default branch",p.stderr)


if __name__=="__main__":
    unittest.main(verbosity=2)
