#!/bin/bash
set -euo pipefail
# Called at the Wasm-Runtime qualification branch root
mkdir -p qualification/rc320
tar xzf qualification/rc320-source.tar.gz -C qualification/rc320
target=qualification/rc320/master/Agentic-Browser-Ultimate-11.0-MAX-Trust-OS-RC150-Standalone.html
cat qualification/rc300-assets/rc150.gz.??? | gzip -dc > "$target"
echo "542b361f49e6bf60c25281da249838088044e6d2e48686b6cd74f7d9315ea826  $target" | sha256sum -c -
cd qualification/rc320/ab320/vendor
for name in blood-browser-linux-x64.gz NOTICES.txt; do
  curl -fLsS --retry 3 --proto '=https' --proto-redir '=https' "https://github.com/context-dot-dev/blood-browser/releases/download/v0.1.14/$name" -o "$name"
done
echo '415e7da0b603b87ada0b6d73ee000b3125f3924b2be27360ba12cc6a5bdd13cd  blood-browser-linux-x64.gz' | sha256sum -c -
echo '2ef435368d05f715096a22e47b72403b9463c4f77eb0a943deffbf5bb77ee3f6  NOTICES.txt' | sha256sum -c -
gunzip -c blood-browser-linux-x64.gz > blood-browser
echo '54abd7f0cb42145f693a6f00c7dc41aefec8b1a920459214084040d1412be7ef  blood-browser'|sha256sum -c -
chmod 755 blood-browser
