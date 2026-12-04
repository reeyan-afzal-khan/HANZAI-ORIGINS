#!/bin/sh
# setup.sh - gets a checkout of HANZAI-ORIGINS ready on macOS or Linux.
#
#   sh scripts/setup.sh
#
# Checks for Node.js 22 or later, which every script here runs on, then
# installs the npm packages: Capacitor, which only the Android app needs.
# The web app itself needs nothing else. On Windows: scripts/setup.ps1.
set -eu
cd "$(dirname "$0")/.."

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 22 or later is needed and was not found." >&2
  if [ "$(uname -s)" = Darwin ]; then
    echo "Install it from https://nodejs.org or with: brew install node" >&2
  else
    echo "Install it from https://nodejs.org or with your package manager (it has to be 22 or later)." >&2
  fi
  exit 1
fi
version=$(node --version)
major=${version#v}
major=${major%%.*}
case $major in
  ''|*[!0-9]*) echo "Could not read the Node.js version ($version)." >&2; exit 1 ;;
esac
if [ "$major" -lt 22 ]; then
  echo "Node.js $version is too old: 22 or later is needed (https://nodejs.org)." >&2
  exit 1
fi
echo "Node.js $version"

if command -v npm >/dev/null 2>&1; then
  npm install
else
  echo "npm was not found, so Capacitor was not installed. The web app runs without it; the Android app needs it." >&2
fi

# Only the Android app needs these, so a missing one is reported, not fatal.
command -v java >/dev/null 2>&1 || echo "For the Android app, also install JDK 17 (java was not found)."
if [ -z "${ANDROID_HOME:-}${ANDROID_SDK_ROOT:-}" ] && [ ! -f android/local.properties ]; then
  echo "For the Android app, also install the Android SDK and set ANDROID_HOME."
fi

echo "Ready. Run the app with: sh scripts/run.sh"
