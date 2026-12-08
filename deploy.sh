#!/usr/bin/env bash
# 빌드 → 저장소 루트에 반영 → main 푸시 (GitHub Pages: main / (root))
set -euo pipefail

cd "$(dirname "$0")"

echo "== 빌드"
(cd app && npm run build)

echo "== 루트에 반영"
rm -rf assets index.html
cp -r app/dist/. .

echo "== 커밋 & 푸시"
git add -A
if ! git diff --cached --quiet; then
  git commit -m "배포 $(date +%Y-%m-%d\ %H:%M)"
fi
git push origin main

echo "완료: https://sbag90560-blip.github.io/jeonse-safe-check/"
