#!/bin/bash
# Written by Claude. Prompt (summary): user asked for a visible build identifier in the page so they can tell
# whether a GitHub Pages deploy has landed. This stamps index.html with a content hash, UTC time and unix timestamp (BUILD_TS, used for the URL's minimum-version check), then commits and pushes.
# Usage: ./deploy.sh "commit message"
set -e; cd "$(dirname "$0")"
sed -i "s/^const BUILD = .*/const BUILD = 'dev', BUILD_TS = 0; \/\/ BUILD_TS = unix seconds of the deploy; stamped by deploy.sh/" index.html
H=$(sha1sum index.html | cut -c1-7)
sed -i "s/^const BUILD = .*/const BUILD = '$H $(date -u '+%Y-%m-%d %H:%MZ')', BUILD_TS = $(date +%s); \/\/ BUILD_TS = unix seconds of the deploy; stamped by deploy.sh/" index.html
git add -A
git commit -m "$1" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
git push
echo "stamped: $(grep '^const BUILD' index.html)"
