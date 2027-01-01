#!/bin/bash
# Disposable GitHub-hosted runner only. No global sysctl changes or setuid files.
set -euo pipefail
[[ "$GITHUB_ACTIONS" = true && "$RUNNER_ENVIRONMENT" = github-hosted && "$EUID" != 0 ]]
dir=/usr/lib/agentic-ci350
test ! -e "$dir"
sudo apt-get update -qq
sudo apt-get install -y meson ninja-build libcap-dev pkg-config libselinux1-dev apparmor
rev=9ca3b05ec787acfb4b17bed37db5719fa777834f
src=$(mktemp -d)
trap 'rm -rf "$src"' EXIT
git -C "$src" init --quiet
git -C "$src" fetch --no-tags --depth 1 https://github.com/containers/bubblewrap.git "$rev"
git -C "$src" checkout --detach FETCH_HEAD
test "$(git -C "$src" rev-parse HEAD)" = "$rev"
meson setup "$src/build" "$src" -Dtests=false -Dman=disabled --buildtype=release
ninja -C "$src/build" bwrap
sudo install -d -m 0755 -o root -g root "$dir"
sudo install -m 0755 -o root -g root "$src/build/bwrap" "$dir/bwrap"
# Restrict the userns exception to the pinned root-owned executable.
if [[ -f /proc/sys/kernel/apparmor_restrict_unprivileged_userns ]] && [[ $(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns) == 1 ]]; then
  sudo apparmor_parser -a <<'PROFILE'
abi <abi/4.0>,
profile agentic-ci350 /usr/lib/agentic-ci350/bwrap flags=(unconfined) {
  userns,
}
PROFILE
fi
"$dir/bwrap" --version
sha256sum "$dir/bwrap"
echo "$dir" >> "$GITHUB_PATH"
echo "ABP_HOSTED_PROBE=1" >> "$GITHUB_ENV"
