# WASM Package Registry

The RC310 archive is the distribution. This repository directory is the digest-pinned registry for its bounded WebAssembly module. The module uses the core WebAssembly format and has no WIT component interface. The companion package.blood is metadata source only.

## Fetch and verify

Use a trusted, immutable commit containing this directory. The historical build commit in the index predates publication of the registry. From the verified checkout run the following.

```bash
set -eu
REV=$(git rev-parse --verify 'HEAD^{commit}')
BASE=https://raw.githubusercontent.com/CodesbyFebin/Wasm-Runtime
SHA=$(cat registry/rc310/runtime.wasm.sha256)
curl --proto '=https' --proto-redir '=https' -fsSL "$BASE/$REV/registry/rc310/runtime.wasm" -o runtime.wasm
printf '%s  runtime.wasm\n' "$SHA" | sha256sum -c -
node registry/verify.mjs
```

The SHA-256 of the RC310 artifact is `3edea491e46527d134eaa2a814ff342cafe36bb6122099af84f7abf3998c5410`. Inspect the actual imports, exports, memory limit and qualification scope in metadata.json. An absent independent signature is represented as null. No separate licensing terms are inferred from other packages.

## Maintainer procedure

Build the historical module with the pinned Rust toolchain and `sh build-rust.sh`. Compare dist/runtime.wasm with registry/rc310/runtime.wasm and run the verification command. To reproduce the index use `node plans/generate-index.mjs --write`. For a new version, add a new directory and its own verified provenance. Review the digest set before committing. A version may be yanked in the index and retained for audits. Preserve published files and never move an issued tag. A mutable branch alone is not an integrity pin.

Qualification covers the recorded compatibility tests only. The reviewer gate, full archive custody and live deployment are separate. No wa.dev, GHCR, third-party registry credentials or external package service is used.
