#!/bin/sh
# run.sh - runs HANZAI-ORIGINS on this machine (macOS or Linux): serves web/
# and opens it in the default browser. Ctrl+C stops it.
#
#   sh scripts/run.sh [--release] [--port N] [--no-open]
#
# It runs as for development unless told otherwise: offline caching is off,
# so a reload always shows the files as they are now (http://localhost:5178).
# --release serves it as the published site is served, with the service
# worker (http://localhost:5179). On Windows: scripts/run.ps1.
set -eu
cd "$(dirname "$0")/.."

usage="Usage: sh scripts/run.sh [--release] [--port N] [--no-open]"
mode=--dev
port=
open=--open
while [ $# -gt 0 ]; do
  case $1 in
    --release) mode= ;;
    --port) [ $# -gt 1 ] || { echo "$usage" >&2; exit 2; }; port=$2; shift ;;
    --port=*) port=${1#--port=} ;;
    --no-open) open= ;;
    -h|--help) echo "$usage"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; echo "$usage" >&2; exit 2 ;;
  esac
  shift
done
case $port in
  *[!0-9]*) echo "The port has to be a number: $port" >&2; exit 2 ;;
esac

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js was not found: run sh scripts/setup.sh first." >&2
  exit 1
fi
# The empty options drop out unquoted.
exec node scripts/serve.mjs web $port $mode $open
