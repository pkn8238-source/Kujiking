#!/usr/bin/env bash
# 쿠지킹 작업 전 백업·복구 지점 생성
#   scripts/backup_checkpoint.sh [--with-server] [--label "작업 이름"]
#
# - 프런트: index.html, policy.html, assets/app.js, assets/styles.css
# - 서버(--with-server): 가비아 1.201.107.96 의 kjpay/api_server.py, kujiking_worker.py
# - backups/<YYYYmmdd_HHMMSS>_<label>/ 에 원본 경로 구조 그대로 저장
# - MANIFEST.sha256, git_revision.txt, RESTORE.sh, (서버) RESTORE_SERVER.sh 생성
# - 기존 백업은 지우지 않는다.
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
WORKSPACE="$(cd "$REPO/../.." && pwd)"
WITH_SERVER=0
LABEL="manual"
while [ $# -gt 0 ]; do
  case "$1" in
    --with-server) WITH_SERVER=1; shift ;;
    --label) LABEL="${2:-manual}"; shift 2 ;;
    -h|--help) sed -n '2,12p' "$0"; exit 0 ;;
    *) echo "알 수 없는 인자: $1" >&2; exit 2 ;;
  esac
done

SAFE_LABEL="$(printf '%s' "$LABEL" | tr -c 'A-Za-z0-9가-힣._-' '_' | cut -c1-60)"
[ -n "$SAFE_LABEL" ] || SAFE_LABEL="manual"
STAMP="$(TZ=Asia/Seoul date +%Y%m%d_%H%M%S)"
DEST="$REPO/backups/${STAMP}_${SAFE_LABEL}"
mkdir -p "$DEST"

FILES=(
  "index.html"
  "policy.html"
  "assets/app.js"
  "assets/styles.css"
)
OPTIONAL_FILES=(
  "assets/admin-panel.js"
  "assets/config.js"
  "assets/pay-config.js"
  "manifest.webmanifest"
)

copy_one() {
  local rel="$1" optional="${2:-0}"
  if [ -f "$REPO/$rel" ]; then
    mkdir -p "$DEST/files/$(dirname "$rel")"
    cp -p "$REPO/$rel" "$DEST/files/$rel"
    echo "  saved $rel"
  elif [ "$optional" = "0" ]; then
    echo "  !! 필수 파일 없음: $rel" >&2
    return 1
  fi
}

echo "[backup] $DEST"
for f in "${FILES[@]}"; do copy_one "$f" 0; done
for f in "${OPTIONAL_FILES[@]}"; do copy_one "$f" 1; done

# 체크포인트 시점의 git 상태
{
  echo "repo=$REPO"
  echo "time=$(TZ=Asia/Seoul date '+%Y-%m-%d %H:%M:%S %Z')"
  echo "git_head=$(git -C "$REPO" rev-parse HEAD 2>/dev/null || echo 'no-git')"
  echo "git_branch=$(git -C "$REPO" rev-parse --abbrev-ref HEAD 2>/dev/null || echo 'no-git')"
  echo "dirty_files:"
  git -C "$REPO" status --porcelain 2>/dev/null | sed 's/^/  /' || true
} > "$DEST/git_revision.txt"

SERVER_OK=0
if [ "$WITH_SERVER" = "1" ]; then
  echo "[backup] 가비아 서버 스냅샷 (읽기 전용)"
  mkdir -p "$DEST/server"
  if SFTP_DEST="$DEST" WORKSPACE="$WORKSPACE" python3 - <<'PY'
import os, sys, hashlib, pathlib
try:
    import paramiko
except Exception as exc:  # noqa: BLE001
    print("  !! paramiko 없음: %s" % exc); sys.exit(3)
key = os.path.join(os.environ["WORKSPACE"], "downloads", "kujiking-gabia.pem")
dest = pathlib.Path(os.environ["SFTP_DEST"])
remotes = {
    "/home/ubuntu/kujiking-auto-code/kjpay/api_server.py": "server/kjpay/api_server.py",
    "/home/ubuntu/kujiking-auto-code/kujiking_worker.py": "server/kujiking_worker.py",
}
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
try:
    c.connect("1.201.107.96", username="ubuntu", key_filename=key, timeout=20,
              banner_timeout=30, auth_timeout=30)
    sftp = c.open_sftp()
    for src, rel in remotes.items():
        out = dest / rel
        out.parent.mkdir(parents=True, exist_ok=True)
        sftp.get(src, str(out))
        h = hashlib.sha256(out.read_bytes()).hexdigest()
        print("  saved %s (%d bytes, sha256 %s)" % (rel, out.stat().st_size, h[:16]))
    # 배포 중인 버전 표식도 남긴다
    with sftp.open("/home/ubuntu/kujiking-auto-code/kjpay/api_server.py") as f:
        head = f.read(200000).decode("utf-8", "replace")
    import re
    m = re.search(r'VERSION\s*=\s*"([^"]+)"', head)
    (dest / "server/VERSION.txt").write_text("api_server VERSION=%s\n" % (m.group(1) if m else "?"), encoding="utf-8")
except Exception as exc:  # noqa: BLE001
    print("  !! 서버 스냅샷 실패: %s: %s" % (type(exc).__name__, exc)); sys.exit(4)
finally:
    try: c.close()
    except Exception: pass
PY
  then SERVER_OK=1; else SERVER_OK=0; echo "  (서버 스냅샷 없이 프런트 백업만 완료)" >&2; fi
fi

# 해시 목록
( cd "$DEST" && { [ -d files ] && find files -type f; [ -d server ] && find server -type f; true; } | sort | xargs -r sha256sum > MANIFEST.sha256 )
echo "  manifest: $(wc -l < "$DEST/MANIFEST.sha256") files"

# 로컬 복구 스크립트 — 복구 전 현재 상태를 다시 백업한다(복구도 되돌릴 수 있게)
cat > "$DEST/RESTORE.sh" <<'EOS'
#!/usr/bin/env bash
# 이 체크포인트로 프런트 파일을 되돌린다. 실행 전 현재 파일을 backups/pre_restore_<시각>/ 에 백업한다.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
STAMP="$(TZ=Asia/Seoul date +%Y%m%d_%H%M%S)"
mkdir -p "$REPO/backups/pre_restore_$STAMP"
for f in index.html policy.html assets/app.js assets/styles.css assets/admin-panel.js assets/config.js assets/pay-config.js manifest.webmanifest; do
  if [ -f "$REPO/$f" ]; then
    mkdir -p "$REPO/backups/pre_restore_$STAMP/$(dirname "$f")"
    cp -p "$REPO/$f" "$REPO/backups/pre_restore_$STAMP/$f"
  fi
  if [ -f "$HERE/files/$f" ]; then
    mkdir -p "$REPO/$(dirname "$f")"
    cp -p "$HERE/files/$f" "$REPO/$f"
    echo "restored $f"
  fi
done
echo "완료. 되돌리기 전 상태: backups/pre_restore_$STAMP"
echo "서버 코드는 이 스크립트로 복구되지 않는다(RESTORE_SERVER.sh 참고)."
EOS
chmod +x "$DEST/RESTORE.sh"

if [ "$SERVER_OK" = "1" ]; then
cat > "$DEST/RESTORE_SERVER.sh" <<'EOS'
#!/usr/bin/env bash
# 가비아 서버 코드를 이 체크포인트로 되돌린다. 서버에서 실행:
#   sudo bash RESTORE_SERVER.sh
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
STAMP="$(TZ=Asia/Seoul date +%Y%m%d_%H%M%S)"
for rel in kjpay/api_server.py kujiking_worker.py; do
  src="$HERE/server/$rel"
  [ -f "$src" ] || continue
  dst="/home/ubuntu/kujiking-auto-code/$rel"
  cp -p "$dst" "$dst.bak_restore_$STAMP" 2>/dev/null || true
  cp -p "$src" "$dst"
  echo "restored $dst (이전: $dst.bak_restore_$STAMP)"
done
python3 -m py_compile /home/ubuntu/kujiking-auto-code/kjpay/api_server.py
python3 -m py_compile /home/ubuntu/kujiking-auto-code/kujiking_worker.py
systemctl restart kjpay-api
systemctl restart kujiking-worker
sleep 2
systemctl is-active kjpay-api kujiking-worker
EOS
chmod +x "$DEST/RESTORE_SERVER.sh"
fi

# 라이브 서버 스냅샷을 검사기가 읽는 고정 위치에도 둔다(비밀 없음, git 제외)
if [ "$SERVER_OK" = "1" ]; then
  mkdir -p "$REPO/server/live_snapshot"
  cp -p "$DEST/server/kjpay/api_server.py" "$REPO/server/live_snapshot/api_server.py"
  cp -p "$DEST/server/kujiking_worker.py" "$REPO/server/live_snapshot/kujiking_worker.py"
  echo "  live snapshot: server/live_snapshot/ (검사기 입력)"
fi

echo "[backup] 완료: $DEST"
echo "  복구: bash $DEST/RESTORE.sh"
if [ "$SERVER_OK" = "1" ]; then echo "  서버 복구: sudo bash $DEST/RESTORE_SERVER.sh"; fi
