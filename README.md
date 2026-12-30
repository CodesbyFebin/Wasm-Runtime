# Wasm Runtime — Agentic Browser RC120

Bounded zero-import Rust 1.85.0 WebAssembly runtime for Agentic Browser. The compatibility exports (admit, approve, add) match the existing 93 vectors. The separate strict capability-mask export denies unknown bits and requires a supplied authentication verdict; caller-side trusted authorization remains essential. CRC32 is a diagnostic and not a signature. Fixed 64 KiB memory and 4 KiB input. Not an arbitrary-code sandbox, general OS isolation, or production qualification.

## Build and verify
Install Rust 1.85.0 with wasm32-unknown-unknown. On Linux:
```sh
cargo test --locked --offline
sh build-rust.sh
sha256sum -c runtime.sha256
node tests/node.mjs
npm ci --ignore-scripts
npx --no-install playwright install --with-deps
node tests/browser.mjs
```
The compiler archive digests and exact URLs are retained in rust-dist-pins.json. GitHub CI rebuilds the artifact, checks its exact pin, runs native tests and tests actual Workers across three installed engines. Node/Playwright dependency versions are locked. This repository contains the new runtime only; full Trust OS deliverables and external infrastructure gates are separate. Hosted build evidence is not independent institutional signing.

No purchase, external website interaction or payment is required. The legacy RC110 capsule remains in the full-stack package for backward compatibility.

## Installed extension test
The optional hosted qualification uses the existing governed extension source under qualification/extension, with only loopback HTTPS test permission. It is not a store submission or branded Edge/Chrome certification.

## RC130 infrastructure qualification
Actual ephemeral PostgreSQL TLS/SCRAM, role isolation and recovery; unprivileged Bubblewrap canaries; uninstrumented MV3 idle/wake; public builder provenance. A failed or blocked test remains a gate, and builder provenance is not independent release custody. These fixtures use only authorized loopback data.
