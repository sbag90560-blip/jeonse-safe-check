#!/usr/bin/env bash
# 빌드 결과를 gh-pages 브랜치에 올린다 (Pages Source: Deploy from a branch / gh-pages / root).
# 사용법: scripts/publish.sh [owner/repo]
set -euo pipefail

REPO="${1:-sbag90560-blip/jeonse-safe-check}"
SRC="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$(mktemp -d)"

cd "$SRC"
echo "== 빌드"
npm run build

cp -r dist/. "$OUT"/
touch "$OUT/.nojekyll"

cd "$OUT"
git init -q -b gh-pages
git add -A
git -c user.email="sbag90560@gmail.com" -c user.name="sbag90560-blip" \
  commit -q -m "전월세 안전 판독기 배포 $(date +%Y-%m-%d\ %H:%M)"
git remote add origin "https://github.com/${REPO}.git"
git push -f origin gh-pages

echo "완료: https://${REPO%%/*}.github.io/${REPO##*/}/"
