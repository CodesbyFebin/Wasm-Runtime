#!/bin/sh
set -eu
cd "$(dirname "$0")"
test "$(uname -s)" = Linux && test "$(uname -m)" = x86_64
gcc -O2 -static -Wall -Wextra -Werror probe.c -o probe.tmp
chmod 700 probe.tmp
mv probe.tmp probe
sha256sum probe
