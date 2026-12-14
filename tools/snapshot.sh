#!/bin/bash
# The "nothing changed" check for code cleanups: builds the site with the clock pinned, renders every page (tools/crawl.js)
# and dumps every story's facts (tools/facts.js) plus news.js and live.js --dry-run, once on the archived seasons and, given a
# saved copy of the live site's data.js, once more on it (the season in progress only exists there). Run it before and after
# a change and compare: diff -r <before> <after> should print nothing.
# Usage: tools/snapshot.sh <out dir> [saved data.js]
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=$(realpath -m "$1"); FX=${2:+$(realpath "$2")}
export SNAP_NOW=${SNAP_NOW:-2026-12-14T15:10:00Z}
rm -rf "$OUT"; mkdir -p "$OUT"
node -r ./tools/freeze.js build.js > "$OUT/build.log" 2>&1
cp public/data.js "$OUT/data.js"
variant() {
  local d="$OUT/$1"; mkdir -p "$d"
  node -r ./tools/freeze.js tools/facts.js "$d/facts.txt"
  node -r ./tools/freeze.js news.js --dry-run > "$d/news-dry-run.txt" 2>&1
  node -r ./tools/freeze.js live.js --dry-run > "$d/live-dry-run.txt" 2>&1 || echo "exit $?" >> "$d/live-dry-run.txt"
  node tools/crawl.js public "$d/site" > "$d/crawl.log"
  echo "$1: $(tail -1 "$d/crawl.log")"
}
variant local
if [ -n "$FX" ]; then
  cp public/data.js "$OUT/.built-data.js"; trap 'cp "$OUT/.built-data.js" public/data.js; rm -f "$OUT/.built-data.js"' EXIT
  cp "$FX" public/data.js
  variant live
fi
