#!/usr/bin/env bash
# 쿠지킹 배포 게이트 훅 설치 + 동작 확인
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO"

chmod +x .githooks/pre-push scripts/*.sh scripts/*.py
git config core.hooksPath .githooks

echo "core.hooksPath = $(git config core.hooksPath)"
echo "pre-push       = $(ls -l .githooks/pre-push | awk '{print $1, $NF}')"

# 훅이 실제로 실행되는지: main 이 아닌 ref 는 게이트를 건너뛰어야 한다.
#   (실제 push 없이 훅에 표준입력을 넣어 확인한다 — 저장소 전체를 복사하지 않는다)
out="$(printf 'refs/heads/gate-selftest aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa refs/heads/gate-selftest bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\n' | .githooks/pre-push gate-selftest file:///nonexistent 2>&1)"
if printf '%s' "$out" | grep -q "게이트를 건너뜁니다"; then
  echo "훅 실행 확인: PASS (비배포 브랜치는 게이트 생략)"
else
  echo "훅 실행 확인 실패" >&2
  printf '%s\n' "$out" | tail -20 >&2
  exit 1
fi
echo ""
echo "설치 완료. 이제 main 으로 가는 git push 는 자동으로 검사 후 차단/통과됩니다."
echo "차단 동작까지 확인하려면: bash scripts/install_hooks.sh --full-test  (약 1분)"
if [ "${1:-}" = "--full-test" ]; then
  set +e
  printf 'refs/heads/main aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa refs/heads/main bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\n' | .githooks/pre-push origin https://github.com/pkn8238-source/Kujiking.git
  rc=$?
  set -e
  if [ "$rc" -eq 0 ]; then echo "경고: 현재 상태에서 게이트가 통과했습니다(실패 항목이 없을 때만 정상)." >&2
  else echo "차단 확인: PASS (FAIL 이 있어 push 를 거부했다, exit $rc)"; fi
fi
