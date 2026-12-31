#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
tar --sort=name --mtime='UTC 2026-12-31' --owner=0 --group=0 --numeric-owner -cf - \
 ab320/{kernel,verify,operations,mcp,backup,server,differential,blood,observe,transport,assets}.mjs ab320/vendor/pin.json ab320/pglite.py ab320/ui ab320/master ab320/isolation.mjs ab320/tests ab320/ci \
 rc260/ui/compact-rc260.html rc260/module-map.json rc270/kernel.mjs rc270/tests/kernel.test.mjs \
 tools/node-sqlite-shim master/wasm-runtime/dist/runtime.wasm master/wasm-runtime/tests/suite.mjs |gzip -n -9 > ../rc320-source.tar.gz
