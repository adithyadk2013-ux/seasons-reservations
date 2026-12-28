#!/bin/sh
# Copies the app between web/ (real) and web/test/ (testing). Each side keeps its own setup.js; no bookings are touched.
set -e
cd "$(dirname "$0")"
case "$1" in
  to-real) from=web/test to=web ;;
  to-test) from=web to=web/test ;;
  *) echo "Use: sh merge.sh to-real | to-test"; exit 1 ;;
esac
mkdir -p "$to"
for f in "$from"/*; do
  case "${f##*/}" in setup.js|test) continue ;; esac
  rm -rf "$to/${f##*/}"; cp -R "$f" "$to/"
done
