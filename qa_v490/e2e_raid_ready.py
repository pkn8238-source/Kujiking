#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""테스트 판(fc6745a3)에서 토벌전 5분 오픈·전원 준비완료 즉시 오픈·취소 원복을 실제 DB로 검증한다.

전제: supabase/raid_open_ready.sql 이 라이브 DB에 적용됨.
실행: python3 qa_v490/e2e_raid_ready.py
- 실문자·실결제 없음. 테스트 판 티켓만 만졌다가 원상복구한다.
- 세션은 Supabase 관리자 API의 매직링크(메일 발송 없음)로 테스트 계정 2개만 사용한다.
"""
import base64
import json
import os
import sys
import time
import urllib.parse

import requests

HERE = os.path.dirname(os.path.abspath(__file__))
KEY_JSON = "/workspace/work/kujiking-auto-code/.supabase_service_key.json"
BOARD = "fc6745a3-8a41-4d23-8649-4d55df35633e"
RESULTS = []


def key():
    d = json.load(open(KEY_JSON))
    return d["url"].rstrip("/"), d["service_role_key"]


URL, KEY = key()
SVC = {"apikey": KEY, "Authorization": f"Bearer {KEY}", "Content-Type": "application/json"}


def check(name, ok, detail=""):
    RESULTS.append((name, bool(ok), detail))
    print(("  PASS " if ok else "  FAIL ") + name + (f" — {detail}" if detail else ""))


def rpc(name, body, token=None, key_mode="svc"):
    h = dict(SVC)
    if token:
        h["Authorization"] = f"Bearer {token}"
    r = requests.post(f"{URL}/rest/v1/rpc/{name}", headers=h, json=body, timeout=20)
    try:
        data = r.json()
    except ValueError:
        data = None
    return r.status_code, data


def rest(path, params=None, token=None, method="GET", body=None, prefer=None):
    h = dict(SVC)
    if token:
        h["Authorization"] = f"Bearer {token}"
    if prefer:
        h["Prefer"] = prefer
    r = requests.request(method, f"{URL}/rest/v1/{path}", headers=h, params=params, json=body, timeout=20)
    try:
        data = r.json()
    except ValueError:
        data = None
    return r.status_code, data


def profile(email):
    st, rows = rest("profiles", {"select": "id,email,nickname,phone,is_admin", "email": f"eq.{email}"})
    return rows[0] if st == 200 and rows else None


def session_for(email):
    """매직링크 → OTP 검증으로 액세스 토큰만 받는다(비밀번호 변경·메일 발송 없음)."""
    r = requests.post(
        f"{URL}/auth/v1/admin/generate_link",
        headers=SVC,
        json={"type": "magiclink", "email": email, "options": {"should_create_user": False}},
        timeout=20,
    )
    if r.status_code not in (200, 201):
        raise SystemExit(f"generate_link 실패 {r.status_code}: {r.text[:300]}")
    data = r.json()
    token_hash = data.get("hashed_token") or (data.get("properties") or {}).get("hashed_token")
    if not token_hash:
        raise SystemExit("magiclink 응답에 hashed_token 없음")
    v = requests.post(
        f"{URL}/auth/v1/verify",
        headers={"apikey": KEY, "Content-Type": "application/json"},
        json={"type": "magiclink", "token_hash": token_hash},
        timeout=20,
    )
    if v.status_code != 200:
        raise SystemExit(f"verify 실패 {v.status_code}: {v.text[:300]}")
    return v.json()["access_token"]


def board():
    st, rows = rest("boards", {"select": "*", "id": f"eq.{BOARD}"})
    return rows[0] if st == 200 and rows else None


def tickets():
    st, rows = rest("tickets", {"select": "n,status,buyer_id,buyer_phone", "board_id": f"eq.{BOARD}", "order": "n.asc"})
    return rows or []


def reset_board():
    rpc("admin_raid_test_reset", {"p_board_id": BOARD}, token=ADMIN_TOKEN)
    rest("raid_ready", {"board_id": f"eq.{BOARD}"}, method="DELETE")
    rest("boards", {"id": f"eq.{BOARD}"}, method="PATCH",
         body={"raid_reveal_at": None, "raid_notified_at": None, "raid_early_open_at": None})
    rest("tickets", {"board_id": f"eq.{BOARD}"}, method="PATCH",
         body={"buyer_phone": None})


def sell(n, name, phone):
    return rpc("kj_raid_sell_slot", {"p_board_id": BOARD, "p_n": n, "p_name": name,
                                     "p_phone": phone, "p_order_no": f"QA-{n}"})


def state(token=None):
    st, d = rpc("raid_ready_state", {"p_board_id": BOARD}, token=token)
    return d if st == 200 else {"_error": st, "_body": d}


def main():
    global ADMIN_TOKEN
    b = board()
    if not b:
        raise SystemExit("테스트 판을 찾을 수 없습니다")
    if b.get("board_mode") != "raid":
        raise SystemExit("raid 판이 아닙니다")
    st, probe = rpc("raid_ready_state", {"p_board_id": BOARD})
    if st != 200:
        raise SystemExit(f"SQL 마이그레이션 미적용 (raid_ready_state {st}) — raid_open_ready.txt 실행 필요")

    admin = profile("nowon7607@naver.com")
    tester = profile("live@kujiking.co.kr")
    pg = profile("pgtest@kujiking.co.kr")
    print(f"판: {b['title']} · {b['ticket_count']}구 · status={b['status']} · 대기 {b.get('raid_reveal_seconds')}초")
    print(f"계정: 관리자={admin['email']} · 테스터={tester['email']} · PG테스트={pg['email']}")
    ADMIN_TOKEN = session_for("nowon7607@naver.com")
    T1 = session_for("live@kujiking.co.kr")
    T2 = session_for("pgtest@kujiking.co.kr")

    # ── 0) 원상복구 확인
    reset_board()
    tks = tickets()
    check("초기화 — 10구 available", all(t["status"] == "available" for t in tks) and len(tks) == 10)

    # ── A) 1명이 10구 전부 구매 → 준비완료 1번에 즉시 오픈
    for n in range(1, 11):
        st, d = sell(n, "PG테스트", "010-8383-9273")
    check("A. 10구 점유(스토어 주문 대역)", d.get("ok") and d.get("remaining") == 0 and d.get("sold_out"))
    b = board()
    open_at = b.get("raid_reveal_at")
    check("A. 완판 → 오픈 시각 박힘(+5분)", bool(open_at))
    if open_at:
        from datetime import datetime, timezone
        at = datetime.fromisoformat(open_at.replace("Z", "+00:00"))
        gap = (at - datetime.now(timezone.utc)).total_seconds()
        check("A. 대기 5분(280~310초)", 280 <= gap <= 310, f"{gap:.0f}초")
    sa = state(T1)
    check("A. 현황 — 구매자 1명 / 준비 0", sa.get("total") == 1 and sa.get("ready") == 0, json.dumps(sa, ensure_ascii=False))
    check("A. 테스터는 이 판 구매자 아님(i_own=false)", sa.get("i_own") is False)
    st, sb = rpc("raid_ready_mark", {"p_board_id": BOARD}, token=T1)
    check("A. 비구매자 준비완료 거부", st >= 400, str(sb)[:80])
    st, sp = rpc("raid_ready_mark", {"p_board_id": BOARD}, token=T2)
    check("A. 구매자 준비완료 1/1", st == 200 and sp.get("ready") == 1 and sp.get("total") == 1, json.dumps(sp, ensure_ascii=False))
    b = board()
    from datetime import datetime, timezone
    at = datetime.fromisoformat(b["raid_reveal_at"].replace("Z", "+00:00"))
    left = (at - datetime.now(timezone.utc)).total_seconds()
    check("A. 전원 준비완료 → 즉시 오픈(5분 단축)", left <= 3, f"{left:.1f}초 남음")
    check("A. 조기 오픈 시각 기록", bool(b.get("raid_early_open_at")))

    # ── B) 부분 준비완료 + 오픈 전 취소 원복
    reset_board()
    for n in range(1, 6):
        sell(n, "PG테스트", "010-8383-9273")
    for n in range(6, 11):
        sell(n, "미가입손님", "010-9999-0001")
    sb = state(T1)
    check("B. 구매자 2명(계정+휴대폰)", sb.get("total") == 2, json.dumps(sb, ensure_ascii=False))
    st, sb2 = rpc("raid_ready_mark", {"p_board_id": BOARD}, token=T2)
    check("B. 1/2 준비완료 — 아직 오픈 아님", st == 200 and sb2.get("ready") == 1 and sb2.get("opened") is False)
    b1 = board()
    st, c = rpc("kj_raid_cancel_slot", {"p_board_id": BOARD, "p_n": 10, "p_code": "", "p_reason": "QA 취소"})
    check("B. 오픈 전 취소 → 번호 원복", c.get("ok") and c.get("reopened") and c.get("remaining") == 1)
    b2 = board()
    check("B. 취소 → 오픈 타이머·준비완료 초기화",
          b2.get("raid_reveal_at") is None and state(T1).get("ready") == 0)

    # ── C) 코드로 내 번호 등록(추첨 아님)
    reset_board()
    for n in range(1, 11):
        sell(n, "미가입손님", "010-9999-0002")
    code = "KJ-QA10-TEST"
    rest("exchange_codes", method="POST", prefer="return=minimal",
         body=[{"code": code, "board_id": BOARD, "qty": 1, "slot_n": 7, "note": "QA 자동검증"}])
    st, cl = rpc("kj_raid_claim_slot", {"p_board_id": BOARD, "p_code": code}, token=T1)
    check("C. 코드 → 7번이 내 번호로", st == 200 and cl.get("n") == 7 and cl.get("ok"), json.dumps(cl, ensure_ascii=False))
    tks = {t["n"]: t for t in tickets()}
    check("C. 7번 구매자가 테스터로 연결", tks[7]["buyer_id"] == tester["id"])
    st, rows = rest("draws", {"select": "n,grade,points", "board_id": f"eq.{BOARD}", "user_id": f"eq.{tester['id']}"}, token=T1)
    check("C. 보관함(뿌리기) 기록 생성", bool(rows) and rows[0]["n"] == 7)
    st, cl2 = rpc("kj_raid_claim_slot", {"p_board_id": BOARD, "p_code": code}, token=T1)
    check("C. 같은 코드 다시 → 중복 지급 없음(already)", st == 200 and cl2.get("already") is True)
    st, cl3 = rpc("kj_raid_claim_slot", {"p_board_id": BOARD, "p_code": code}, token=T2)
    check("C. 다른 계정이 같은 코드 → 거부", st >= 400)
    # 오픈 후 취소 → 차단
    rpc("admin_raid_reveal_now", {"p_board_id": BOARD}, token=ADMIN_TOKEN)
    st, c2 = rpc("kj_raid_cancel_slot", {"p_board_id": BOARD, "p_n": 7, "p_code": code, "p_reason": "QA 오픈후"})
    check("C. 오픈 후 취소 → 차단(번호 유지)", c2.get("blocked") is True and {t['n']: t for t in tickets()}[7]["status"] == "sold")

    # ── 정리: 테스트 판 원상복구
    rest("exchange_codes", {"code": f"eq.{code}"}, method="DELETE")
    reset_board()
    tks = tickets()
    b = board()
    check("정리 — 판매 기록 0·티켓 10장 available·타이머 없음",
          all(t["status"] == "available" for t in tks) and b.get("raid_reveal_at") is None)

    print()
    ok = sum(1 for _, p, _ in RESULTS if p)
    print(f"결과: PASS {ok} · FAIL {len(RESULTS) - ok} (총 {len(RESULTS)})")
    return 0 if ok == len(RESULTS) else 1


if __name__ == "__main__":
    sys.exit(main())
