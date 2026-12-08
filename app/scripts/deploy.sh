#!/usr/bin/env bash
# 전월세 안전 판독기를 GitHub Pages에 배포한다.
# 사용법: scripts/deploy.sh [owner/repo]   (기본: sbag90560-blip/jeonse-safe-check)
set -euo pipefail

REPO="${1:-sbag90560-blip/jeonse-safe-check}"
cd "$(dirname "$0")/.."

echo "== 빌드"
npm run build

echo "== 커밋"
git add -A
if ! git diff --cached --quiet; then
  git commit -m "전월세 안전 판독기 업데이트 $(date +%Y-%m-%d\ %H:%M)"
fi

echo "== 원격 연결: $REPO"
git remote remove origin 2>/dev/null || true
git remote add origin "https://github.com/${REPO}.git"
git push -u origin main

echo "== Pages 활성화 (GitHub Actions)"
gh api -X POST "repos/${REPO}/pages" -f build_type=workflow >/dev/null 2>&1 ||
  gh api -X PUT "repos/${REPO}/pages" -f build_type=workflow >/dev/null 2>&1 || true
gh api "repos/${REPO}/pages" --jq '{build_type, html_url}' || true

echo "== 배포 워크플로"
gh workflow run deploy.yml -R "$REPO" 2>/dev/null || true
echo "완료: https://${REPO%%/*}.github.io/${REPO##*/}/"
