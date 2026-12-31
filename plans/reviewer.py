"""Read-only checks for the RC330 review prerequisite. No candidate checkout or deployment."""
import base64
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

REPO = "CodesbyFebin/Wasm-Runtime"
BRANCH = "qualification/rc330"
ROOT = Path(__file__).resolve().parents[1]
POLICY = ROOT / ".github/policy/promotion-reviewer.json"


def need(ok, reason):
    if not ok:
        raise ValueError(reason)


def unique(pairs):
    result = {}
    for key, value in pairs:
        need(key not in result, "Duplicate JSON field")
        result[key] = value
    return result


def gh(path):
    return json.loads(subprocess.check_output(
        ["gh", "api", "--hostname", "github.com", path], timeout=25), object_pairs_hook=unique)


def api(endpoint):
    return gh("repos/" + REPO + "/" + endpoint)


def policy(path=POLICY):
    d = json.loads(path.read_bytes(), object_pairs_hook=unique)
    need(d.get("enabled") is True and type(d["schemaVersion"]) is int and d["schemaVersion"] == 1,
         "Unconfigured reviewer")
    need(d["type"] == "Bot" and d["slug"] == "rc310-reviewer" and d["login"] == "rc310-reviewer[bot]",
         "Wrong bot")
    for name, value in (("id", 6483278), ("botUserId", 376035113),
                        ("productionReviewerId", 98605691), ("repositoryId", 1517368571)):
        need(type(d[name]) is int and d[name] == value, "Wrong identity field " + name)
    need(d["productionReviewer"] == "CodesbyFebin" and
         d["record"] == "plans/app-registration-20261231.md" and (ROOT / d["record"]).is_file(),
         "Wrong operator record")
    pin = d["reviewerKeySha256"]
    need(pin is None or re.fullmatch("[a-f0-9]{64}", pin), "Invalid public key digest")
    return d


def identity(d):
    actor = gh("users/rc310-reviewer%5Bbot%5D")
    need(actor["login"] == d["login"] and actor["type"] == "Bot" and
         actor["id"] == d["botUserId"] and actor["html_url"] == "https://github.com/apps/" + d["slug"],
         "Reviewer bot changed")
    repo = gh("repos/" + REPO)
    need(repo["id"] == d["repositoryId"] and repo["full_name"] == REPO
         and repo["owner"]["id"] == d["productionReviewerId"], "Repository identity changed")
    return {"login": actor["login"], "botUserId": actor["id"], "configuredAppId": d["id"],
            "repositoryId": repo["id"], "reviewKeyPinned": bool(d["reviewerKeySha256"]),
            "deploymentAuthorized": False}


def inputs(sha, digest):
    need(re.fullmatch("[a-f0-9]{40}", sha) and re.fullmatch("[a-f0-9]{64}", digest),
         "Full candidate and archive digests required")


def environment(d):
    env = api("environments/production")
    need(env["name"] == "production" and env.get("can_admins_bypass") is False,
         "Production bypass enabled or unverifiable")
    rules = [r for r in env["protection_rules"] if r["type"] == "required_reviewers"]
    need(len(rules) == 1 and rules[0]["prevent_self_review"] is True and
         len(rules[0]["reviewers"]) == 1, "Required independent human approval missing")
    human = rules[0]["reviewers"][0]
    need(human["type"] == "User" and human["reviewer"]["id"] == d["productionReviewerId"]
         and human["reviewer"]["login"] == d["productionReviewer"], "Wrong environment reviewer")


def review_message(sha, digest, issued):
    inputs(sha, digest)
    return ("ABP_REVIEW_V2\n" + REPO + "\n" + sha + "\n" + digest + "\n" +
            str(issued) + "\nAPPROVE\n").encode("ascii")


def verify_proof(proof, pin, sha, digest, now):
    need(pin and re.fullmatch("[a-f0-9]{64}", pin), "Independent reviewer key is not pinned")
    need(set(proof) == {"issued", "spki", "signature"}, "Unexpected proof fields")
    issued = proof["issued"]
    need(type(issued) is int and 0 <= now - issued <= 86400, "Review expired or future dated")
    key = base64.b64decode(proof["spki"], validate=True)
    sig = base64.b64decode(proof["signature"], validate=True)
    need(len(key) == 44 and key[:12] == bytes.fromhex("302a300506032b6570032100") and
         len(sig) == 64 and hashlib.sha256(key).hexdigest() == pin, "Reviewer key or signature rejected")
    with tempfile.TemporaryDirectory() as temp:
        p = Path(temp)
        (p/"key.der").write_bytes(key)
        (p/"sig").write_bytes(sig)
        (p/"msg").write_bytes(review_message(sha, digest, issued))
        result = subprocess.run(["openssl", "pkeyutl", "-verify", "-pubin", "-inkey", "key.der",
                                 "-keyform", "DER", "-rawin", "-in", "msg", "-sigfile", "sig"],
                                cwd=p, capture_output=True, timeout=10)
        need(result.returncode == 0, "Independent signature mismatch")


def verify():
    sha, digest = os.getenv("CANDIDATE_SHA", ""), os.getenv("ARCHIVE_SHA256", "")
    inputs(sha, digest)
    need(os.getenv("GITHUB_REPOSITORY") == REPO and os.getenv("GITHUB_REF") == "refs/heads/main",
         "Use the protected default branch")
    d = policy()
    identity(d)
    main = os.environ["GITHUB_SHA"]
    need(api("commits/main")["sha"] == main, "Policy head changed")
    need(api("branches/main")["protected"] is True, "Default branch unprotected")
    need(api("commits/" + BRANCH)["sha"] == sha, "Stale branch head")
    need(api("compare/" + sha + "..." + main)["status"] in ("identical", "ahead"),
         "Candidate must first pass protected integration")
    environment(d)
    checks = api("commits/" + sha + "/check-runs?check_name=promotion-review&filter=all&per_page=100")
    need(0 < checks["total_count"] == len(checks["check_runs"]) <= 100, "Missing or truncated checks")
    runs = [c for c in checks["check_runs"] if c["name"] == "promotion-review"
            and c["app"]["id"] == d["id"] and c["app"]["slug"] == d["slug"]]
    need(bool(runs), "No check from pinned App")
    c = max(runs, key=lambda x: x["id"])
    need(c["head_sha"] == sha and c["status"] == "completed" and c["conclusion"] == "success"
         and c["external_id"] == "sha256:" + digest, "Current App check does not approve this archive")
    now = int(dt.datetime.now(dt.timezone.utc).timestamp())
    completed = int(dt.datetime.fromisoformat(c["completed_at"].replace("Z", "+00:00")).timestamp())
    need(0 <= now - completed <= 86400, "Check expired")
    proof = json.loads(c["output"]["summary"], object_pairs_hook=unique)
    verify_proof(proof, d["reviewerKeySha256"], sha, digest, now)
    need(proof["issued"] <= completed, "Check predates the signed decision")
    print(json.dumps({"candidate": sha, "zip": digest, "app": c["app"]["id"], "check": c["id"],
                      "scope": "Independent review prerequisite", "deploymentAuthorized": False}))


if __name__ == "__main__":
    try:
        if sys.argv[1:] == ["--identity"]:
            print(json.dumps(identity(policy())))
        elif sys.argv[1:] == ["--environment"]:
            environment(policy())
            print("Production reviewer verified. No deployment.")
        else:
            need(len(sys.argv) == 1, "Unknown command")
            verify()
    except Exception as exc:
        sys.exit("BLOCKED " + str(exc))
