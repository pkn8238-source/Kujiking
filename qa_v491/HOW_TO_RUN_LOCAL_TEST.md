# 로컬 DB 테스트 실행 방법 (이 샌드박스 기준)

`supabase/test_raid_auto_match_local.py` 는 `raid_open_ready.sql` → `kujiking_raid_auto_match.sql`
을 **진짜 PostgreSQL** 에 그대로 올린 뒤 시나리오를 돌린다(현재 63 PASS / 0 FAIL).

## 일반 환경(집·서버처럼 /etc/passwd 가 있는 곳)

```
cd work/kujiking-raid-dev
python3 supabase/test_raid_auto_match_local.py
```

## 이 샌드박스에서 (특이 사항 두 가지)

1. `/etc/passwd` 가 없어 `initdb`/`postgres` 가 `getpwuid()` 에서 죽는다 →
   `tmp/fakeuser2.c` 를 zig 로 컴파일한 `tmp/libfakeuser.so` 를 `LD_PRELOAD` 로 끼워 준다.
   (zig 는 PyPI `ziglang==0.13.0` 휠 안의 `ziglang/zig` 바이너리 + `ZIG_LIB_DIR`)
2. `/tmp` 가 128MB tmpfs 라 DB 를 `/workspace/tmp` 아래에 만든다(`KJ_TEST_DB_ROOT`).

```
export LD_PRELOAD=/workspace/tmp/libfakeuser.so
export KJ_TEST_DB_ROOT=/workspace/tmp
python3 supabase/test_raid_auto_match_local.py
```

`fakeuser2.c` 재컴파일이 필요할 때:
`ZIG_LIB_DIR=... ziglang/lib /path/to/zig cc -shared -fPIC -nostdlib -O1 -o libfakeuser.so fakeuser2.c`

> 이 shim 은 **테스트용 DB 를 띄우기 위한 것**이며 서비스 코드·서버와 무관합니다.
