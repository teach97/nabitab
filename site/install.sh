#!/bin/sh
# Nabitab one-line installer for macOS.
#   curl -fsSL https://nabitab.set-up.cloud/install.sh | sh
#
# What it does:
#   1. Downloads the nabitab helper (universal binary) from the latest GitHub release and checks its SHA-256.
#   2. Runs "nabitab install": copies it to ~/.nabitab and registers it with Chrome.
#   3. Runs "nabitab connect all": adds Nabitab to every installed AI agent (config files are backed up).
#   4. Until the Chrome Web Store listing is live, unpacks the extension to ~/.nabitab/extension.
# Source: https://github.com/teach97/nabitab
set -eu

main() {
  # Set this to the Chrome Web Store page once the listing is live.
  store_url=''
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
  if [ -n "$store_url" ]; then
    echo "Last step: add the extension to Chrome -> $store_url"
    open "$store_url" || true
  else
    curl -fsSL "$base/SHA256SUMS.txt" -o "$tmp/SHA256SUMS.txt"
    curl -fsSL "$base/nabitab-extension.zip" -o "$tmp/extension.zip"
    want_zip=$(awk '/nabitab-extension\.zip[[:space:]]*$/ { print tolower($1) }' "$tmp/SHA256SUMS.txt")
    got_zip=$(shasum -a 256 "$tmp/extension.zip" | cut -d' ' -f1)
    if [ -z "$want_zip" ] || [ "$want_zip" != "$got_zip" ]; then
      echo 'Nabitab install failed: the downloaded extension does not match the published checksum.' >&2
      exit 1
    fi
    rm -rf "$home_/extension"
    unzip -q "$tmp/extension.zip" -d "$tmp"
    mv "$tmp/nabitab-extension" "$home_/extension"
    printf '%s' "$home_/extension" | pbcopy || true
    echo 'Last step: load the extension in Chrome.'
    echo '  1. Open chrome://extensions and turn on Developer mode.'
    echo '  2. Click "Load unpacked" and choose this folder (already copied to your clipboard):'
    echo "     $home_/extension"
  fi
  echo 'Then restart your AI agent. Done.'
}

main "$@"
