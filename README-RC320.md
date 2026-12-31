# Agentic Browser · Ultimate 11.0 MAX RC320

This branch qualifies a combined standalone HTML and the local three-origin server. The workflow checks the original and compact workspaces, 62 signed operations, Chromium, Firefox, WebKit, Chrome, Edge and Blood Browser. Only the first five open the standalone file. Blood Browser uses the served split-asset path. Results apply only to the recorded commit. See the Actions tab for runs.

## Rebuild from this branch

Use a clean checkout, Linux x86-64, Node 24, Python 3 and curl. The Bash script fetches the pinned Blood Browser release and checks hashes. Read the script before running it.

```bash
tar xOzf qualification/rc320-source.tar.gz ab320/ci/rebuild.sh | bash
cd qualification/rc320
python3 ab320/master/build.py
node --test ab320/tests/*.test.mjs
node ab320/server.mjs
```

The authoritative source archive contains the dependencies and both UI references used in qualification. The rc320-source directory exposes selected files for review. The original interface is restored from the split assets already tracked on this branch.

Use the private link printed by the server. Keep it secret. Set AB_ISOLATION=required to restrict native Blood reads to the Bubblewrap adapter. An unsupported host will refuse the operation. Default local mode uses a dedicated process without a namespace guarantee. Set AB_CHECKPOINT to a separately retained file with exactly release, pin, head and count to detect rollback past that revision. A local operator must keep that file outside the server's control to gain independent rollback protection.

The HTML contains both workspaces and verifies exported RC320 signatures offline. The local approval desk, SQLite ledger, server-side replay and Blood MCP adapter require the full application. No production promotion is implied by a successful build. Hosted builder attestation alone does not establish reviewer independence.
