#!/usr/bin/env bash
# usage: fetch-published-catalog.sh <owner/repo> <work-dir>
# Writes <work-dir>/catalog.json from published non-prerelease releases. Fails if any cannot be read.
set -euo pipefail
repo="$1"
work="$2"
releases="$(mktemp -d)"
trap 'rm -rf "$releases"' EXIT
mkdir -p "$work"
tags="$(gh api --paginate "repos/$repo/releases?per_page=100" \
  --jq '.[] | select(.draft == false and .prerelease == false) | select(.tag_name | test("^tax-pack-[a-z0-9][a-z0-9-]*-v[0-9]+\\.[0-9]+\\.[0-9]+$")) | .tag_name')"
for tag in $tags; do
  gh release download "$tag" --repo "$repo" --pattern catalog.json --output "$releases/$tag.json"
done
node "$(dirname "$0")/build-catalog.cjs" --releases "$releases" --output "$work/catalog.json"
