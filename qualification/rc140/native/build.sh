#!/bin/sh
set -eu
cd "$(dirname "$0")"
test "$(uname -s)" = Linux && test "$(uname -m)" = x86_64
gcc -O2 -static -Wall -Wextra tool.c -o tool.tmp -lcrypto -lz -lzstd -pthread -ldl
chmod 700 tool.tmp
mv tool.tmp tool
sha256sum tool
