#!/bin/sh
set -eu
cd "$(dirname "$0")"
test "$(rustc --version | cut -d' ' -f2)" = 1.85.0
mkdir -p dist
# No third-party dependencies. Compiler/linker limits are independently tested.
rustc --edition=2021 --target wasm32-unknown-unknown --crate-type cdylib \
  -C opt-level=z -C panic=abort -C lto=yes -C codegen-units=1 -C strip=symbols \
  -C link-arg=-zstack-size=4096 -C link-arg=--initial-memory=65536 \
  -C link-arg=--max-memory=65536 src/lib.rs -o dist/runtime.wasm
sha256sum dist/runtime.wasm
