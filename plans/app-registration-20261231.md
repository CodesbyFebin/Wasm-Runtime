# RC310 reviewer registration

On 31 December 2026 the CodesbyFebin account registered the private GitHub App `rc310-reviewer` with App ID **6483278**. GitHub confirmed the installation was scoped to CodesbyFebin/Wasm-Runtime (repository ID 1517368571). It has read access to contents and metadata and write access to checks. Webhook delivery, user OAuth at install, device flow and public installation are off. No private keys were generated for this registration.

The [GitHub identity lookup](https://github.com/CodesbyFebin/Wasm-Runtime/actions/runs/52983065886) returned `rc310-reviewer[bot]`, type Bot, numeric user ID **376035113**. Check runs carry an App ID, a different identifier. Never substitute a user or installation ID for it. The production environment requires CodesbyFebin, prevents self-review and disables administrator bypass. A different actor must initiate that run.

The registration is enabled for identity checks only. The independent signing key pin is vacant. No approved release, reviewed archive, production rollout or institutional custody is recorded here. Never trust a candidate copy of the policy. Use an owner-reviewed protected main revision and verify all seven production gates separately.

## Review procedure

1. Require pull requests and code-owner review on the trusted base branch. Merge the policy through an independently reviewed change. Check the candidate ancestry before dispatch.
2. Establish a separate reviewer. Obtain and authenticate their Ed25519 public key by an independent channel. Record the SHA-256 of its DER SPKI as `reviewerKeySha256` via a protected policy change. Do not accept a key selected by the candidate. Remove this pin to disable reviews and invalidate them during rotation.
3. The reviewer checks the source and the exact archive, then signs the following UTF-8 lines, ending each with LF. Use `ABP_REVIEW_V2`, `CodesbyFebin/Wasm-Runtime`, the lowercase 40-character candidate SHA, the lowercase 64-character ZIP SHA-256, the issuance time as decimal Unix seconds, and `APPROVE`. The prior V1 message lacked a signed expiry reference and is rejected. Reviews expire after 24 hours.
4. From an independently managed reviewer workstation using a trusted main checkout, supply a short-lived, single-repository App installation token as `REVIEW_INSTALLATION_TOKEN` through a secret manager. Run `node plans/report-review.mjs public.pem signature.bin CANDIDATE_SHA ARCHIVE.zip UNIX_SECONDS`. Only the public key, signature, time and package identifiers are published. Do not provide a private key, signature service or installation credential to candidate code. Retain a separate signed record outside the repository.
5. The default branch workflow checks the current branch tip, ancestry, reviewer identity, production protections, freshest pinned App check, artifact digest, signed issuance time and detached signature. It repeats checks after human approval. A successful run records only a review prerequisite. Neither workflow deploys. A separate reviewer must approve each new commit and ZIP pair.

Revoke compromised credentials at GitHub, remove stale key pins and rotate through an owner-reviewed change. Recheck installation scope after changes. Use only a new, independently issued signature after rotation.
