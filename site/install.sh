#!/bin/sh
# Nabitab one-line installer for macOS.
#   curl -fsSL https://nabitab.set-up.cloud/install.sh | sh
#
# What it does:
#   1. Downloads the nabitab helper (universal binary) from the latest GitHub release and checks its SHA-256.
#   2. Runs "nabitab install": copies it to ~/.nabitab and registers it with Chrome.
#   3. Runs "nabitab connect all": adds Nabitab to every installed AI agent (config files are backed up).
#   4. Opens the extension's Chrome Web Store page so you can add it to Chrome.
# Source: https://github.com/teach97/nabitab
set -eu

main() {
  store_url='https://chromewebstore.google.com/detail/hgkfdnhnmlhecnejdcbcmkpgolaklkif'
  # NABITAB_RELEASE_BASE is only for testing the script against local files.
  base="${NABITAB_RELEASE_BASE:-https://github.com/teach97/nabitab/releases/latest/download}"
  home_="$HOME/.nabitab"
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT

  if [ "$(uname -s)" != "Darwin" ]; then
    echo "Nabitab: this installer is for macOS. On Windows, run: irm https://nabitab.set-up.cloud/install.ps1 | iex" >&2
    exit 1
  fi

  echo 'Nabitab: downloading the helper...'
  curl -fsSL "$base/nabitab-macos" -o "$tmp/nabitab"
  curl -fsSL "$base/nabitab-macos.sha256" -o "$tmp/nabitab.sha256"
  want=$(cut -d' ' -f1 "$tmp/nabitab.sha256")
  got=$(shasum -a 256 "$tmp/nabitab" | cut -d' ' -f1)
  if [ -z "$want" ] || [ "$want" != "$got" ]; then
    echo 'Nabitab install failed: the downloaded helper does not match the published checksum. Nothing was installed.' >&2
    exit 1
  fi
  chmod +x "$tmp/nabitab"

  echo 'Nabitab: registering with Chrome...'
  "$tmp/nabitab" install

  echo 'Nabitab: connecting your AI agents...'
  "$home_/nabitab" connect all || echo 'Some agents could not be connected. Open the Nabitab panel in Chrome to connect them.' >&2

  echo ''
  echo "Last step: add the extension to Chrome (skip this if you already have it) -> $store_url"
  if [ -d "$home_/extension" ]; then
    echo '  If you loaded Nabitab from a folder before, remove it in chrome://extensions first so you do not end up with two.'
  fi
  open -a 'Google Chrome' "$store_url" || open "$store_url" || true
  echo 'Then restart your AI agent. Done.'
}

main "$@"
