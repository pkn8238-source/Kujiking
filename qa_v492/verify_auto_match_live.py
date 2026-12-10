#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""실서버에서 자동 매칭(v4.9.2) 적용 확인 + 테스트 판 1건 점유/원복 검증.

- 실제 문자·쪽지 발송 없음: DB RPC(kj_raid_sell_slot/kj_raid_cancel_slot)만 직접 호출한다.
- 테스트 판 fc6745a3 은 항상 10/10 available · preparing · draws 0 으로 되돌린다.
실행: python3 qa_v492/verify_auto_match_live.py
"""
import json
import os
import re
import sys
import time

import requests

HERE = os.path.dirname(os.path.abspath(__file__))
KEY_JSON = "/workspace/work/kujiking-auto-code/.supabase_service_key.json"
BOARD = "fc6745a3-8a41-4d23-8649-4d55df35633e"
FAKE_BOARD = "00000000-0000-0000-0000-000000000000"
ANON = "sb_publishable_Jfdd68hGlV2Sd407K1EK_w_FBENbZEG"
RESULTS = []
OUT = {}

# 계정 이메일은 저장소에 남기지 않는다 — 실행 시 환경변수로 주입한다.
ADMIN_EMAIL = os.environ.get("QA_ADMIN_EMAIL", "admin@example.invalid")
TESTER_EMAIL = os.environ.get("QA_TESTER_EMAIL", "tester@example.invalid")
PG_EMAIL = os.environ.get("QA_PG_EMAIL", "pg@example.invalid")

d = json.load(open(KEY_JSON))
URL = d["url"].rstrip("/")
KEY = d["service_role_key"]
SVC = {"apikey": KEY, "Authorization": f"Bearer {KEY}", "Content-Type": "application/json"}
ANON_H = {"apikey": ANON, "Authorization": f"Bearer {ANON}", "Content-Type": "application/json"}


def check(name, ok, detail=""):
    RESULTS.append((name, bool(ok), str(detail)))
    print(("  PASS " if ok else "  FAIL ") + name + (f" — {detail}" if detail else ""))


def rpc(name, body, token=None, headers=None):
    h = dict(headers) if headers else dict(SVC)
    if token:
        h["Authorization"] = f"Bearer {token}"
    r = requests.post(f"{URL}/rest/v1/rpc/{name}", headers=h, json=body, timeout=25)
    try:
        data = r.json()
    except ValueError:
        data = r.text[:200]
    return r.status_code, data


def rest(path, params=None, method="GET", body=None, prefer=None, token=None):
    h = dict(SVC)
    if token:
        h["Authorization"] = f"Bearer {token}"
    if prefer:
        h["Prefer"] = prefer
    r = requests.request(method, f"{URL}/rest/v1/{path}", headers=h, params=params, json=body, timeout=25)
    try:
        data = r.json()
    except ValueError:
        data = None
    return r.status_code, data


def profile_by_email(email):
    st, rows = rest("profiles", {"select": "id,email,nickname,phone,points", "email": f"eq.{email}"})
    return rows[0] if st == 200 and rows else None


def session_for(email):
    r = requests.post(f"{URL}/auth/v1/admin/generate_link", headers=SVC,
                      json={"type": "magiclink", "email": email, "options": {"should_create_user": False}}, timeout=25)
    if r.status_code not in (200, 201):
        raise SystemExit(f"generate_link 실패 {r.status_code}: {r.text[:200]}")
    data = r.json()
    th = data.get("hashed_token") or (data.get("properties") or {}).get("hashed_token")
    v = requests.post(f"{URL}/auth/v1/verify", headers={"apikey": KEY, "Content-Type": "application/json"},
                      json={"type": "magiclink", "token_hash": th}, timeout=25)
    if v.status_code != 200:
        raise SystemExit(f"verify 실패 {v.status_code}: {v.text[:200]}")
    return v.json()["access_token"]


def board():
    st, rows = rest("boards", {"select": "*", "id": f"eq.{BOARD}"})
    return rows[0] if st == 200 and rows else None


def tickets():
    st, rows = rest("tickets", {"select": "n,status,buyer_id,buyer_phone,buyer_name,grade", "board_id": f"eq.{BOARD}", "order": "n.asc"})
    return rows or []


def draws(user_id=None):
    p = {"select": "n,user_id,grade,tier_label,points,item_status,source,is_last", "board_id": f"eq.{BOARD}", "order": "n.asc"}
    if user_id:
        p["user_id"] = f"eq.{user_id}"
    st, rows = rest("draws", p)
    return rows if st == 200 else []


def codes():
    st, rows = rest("exchange_codes", {"select": "code,slot_n,used_at,used_by,note", "board_id": f"eq.{BOARD}"})
    return rows if st == 200 else []


def ready_rows():
    st, rows = rest("raid_ready", {"select": "user_id", "board_id": f"eq.{BOARD}"})
    return rows if st == 200 else []


def buy_state(n):
    for t in tickets():
        if t["n"] == n:
            return t
    return None


def board_state():
    b = board() or {}
    tks = tickets()
    available = sum(1 for t in tks if t["status"] == "available")
    sold = sum(1 for t in tks if t["status"] == "sold")
    return {
        "status": b.get("status"),
        "available": available,
        "sold": sold,
        "tickets": len(tks),
        "draws": len(draws()),
        "codes": len(codes()),
        "raid_ready": len(ready_rows()),
        "raid_reveal_at": b.get("raid_reveal_at"),
        "raid_early_open_at": b.get("raid_early_open_at"),
        "raid_notified_at": b.get("raid_notified_at"),
        "buyer_id_any": any(t.get("buyer_id") for t in tks),
        "buyer_phone_any": any(t.get("buyer_phone") for t in tks),
    }


def clean_board():
    """테스트 판을 10/10 · preparing · draws 0 으로 되돌린다(비파괴적 경로 우선)."""
    st, res = rpc("admin_raid_test_reset", {"p_board_id": BOARD}, token=ADMIN_TOKEN)
    rest("raid_ready", {"board_id": f"eq.{BOARD}"}, method="DELETE", prefer="return=minimal")
    rest("boards", {"id": f"eq.{BOARD}"}, method="PATCH", prefer="return=minimal",
         body={"raid_reveal_at": None, "raid_notified_at": None, "raid_early_open_at": None})
    rest("tickets", {"board_id": f"eq.{BOARD}"}, method="PATCH", prefer="return=minimal",
         body={"buyer_phone": None})
    return st, res


def main():
    global ADMIN_TOKEN
    b = board()
    if not b:
        raise SystemExit("테스트 판 없음")
    print(f"판: {b['title']} · {b['ticket_count']}구 · mode={b.get('board_mode')} · status={b['status']} · 대기 {b.get('raid_reveal_seconds')}초")
    before = board_state()
    OUT["board_before"] = before
    print("사전 상태:", json.dumps(before, ensure_ascii=False))

    # ── 1) 함수 적용·권한
    st_anon, r_anon = rpc("kj_raid_sell_slot", {"p_board_id": FAKE_BOARD, "p_n": 1, "p_name": "QA", "p_phone": "01000000000", "p_order_no": "QA"}, headers=ANON_H)
    check("anon 키 → kj_raid_sell_slot 차단(401/403)", st_anon in (401, 403), f"{st_anon} {str(r_anon)[:90]}")
    st_svc, r_svc = rpc("kj_raid_sell_slot", {"p_board_id": FAKE_BOARD, "p_n": 1, "p_name": "QA", "p_phone": "01000000000", "p_order_no": "QA"})
    check("service_role 키 → 호출 가능(200) · 없는 판은 board_not_found",
          st_svc == 200 and isinstance(r_svc, dict) and r_svc.get("reason") == "board_not_found", f"{st_svc} {r_svc}")

    admin = profile_by_email(ADMIN_EMAIL)
    tester = profile_by_email(TESTER_EMAIL)
    pg = profile_by_email(PG_EMAIL)
    OUT["accounts"] = {e: ({k: v for k, v in p.items() if k != "phone"} | {"phone_tail": (p.get("phone") or "")[-4:]}) for e, p in
                       [("admin", admin), ("tester", tester), ("pg", pg)] if p}
    ADMIN_TOKEN = session_for(ADMIN_EMAIL)
    st_auth, r_auth = rpc("kj_raid_sell_slot", {"p_board_id": FAKE_BOARD, "p_n": 1, "p_name": "QA", "p_phone": "01000000000", "p_order_no": "QA"}, token=ADMIN_TOKEN)
    check("로그인 회원(authenticated) 토큰 → 차단(401)", st_auth in (401, 403), f"{st_auth} {str(r_auth)[:90]}")

    # ── 2) 후보 번호 확인(읽기 전용)
    st, prows = rest("profiles", {"select": "id,email,nickname,phone", "phone": "not.is.null"})
    norm = lambda s: re.sub(r"\D", "", s or "")
    groups = {}
    for p in prows or []:
        groups.setdefault(norm(p.get("phone")), []).append(p)
    dups = {k: v for k, v in groups.items() if len(v) > 1}
    OUT["profiles_total"] = len(prows or [])
    OUT["dup_groups"] = [{"phone_tail": k[-4:], "count": len(v)} for k, v in sorted(dups.items())]
    print(f"프로필 {len(prows or [])}명 · 중복 번호 그룹 {len(dups)}개:", OUT["dup_groups"])

    # 매칭 후보: 전용 테스트 계정(live@ / pgtest@) 중 DB상 번호가 정확히 1명인 쭉
    cand = None
    for p in [pg, tester]:
        if not p:
            continue
        ph = norm(p.get("phone"))
        hits = len(groups.get(ph, []))
        if 10 <= len(ph) <= 11 and hits == 1:
            cand = p
            break
    if not cand:
        raise SystemExit("전화번호가 유일한 테스트 계정을 찾지 못했습니다: " + json.dumps(OUT["accounts"], ensure_ascii=False))
    cand_phone = cand["phone"]
    OUT["match_candidate"] = {"email": cand["email"], "nickname": cand["nickname"], "phone_tail": norm(cand_phone)[-4:]}
    print(f"매칭 후보: {cand['email']} · phone ...{norm(cand_phone)[-4:]} · points={cand.get('points')}")

    dup_phone = sorted(dups.keys())[0] if dups else None
    virt = None
    for guess in ("01099998877", "01099990001", "01000000001"):
        if guess not in groups:
            virt = guess
            break
    OUT["dup_phone_tail"] = dup_phone[-4:] if dup_phone else None
    OUT["virtual_phone"] = virt
    print(f"중복 번호 ...{OUT['dup_phone_tail']} ({len(dups.get(dup_phone, []))}명) · 미가입 가상 {virt}")

    points_before = cand.get("points") or 0
    n0 = len(draws())

    try:
        # ── 3(a) 정확히 1명 일치 → 자동 귀속
        st, r = rpc("kj_raid_sell_slot", {"p_board_id": BOARD, "p_n": 1, "p_name": "자동매칭QA",
                                          "p_phone": cand_phone, "p_order_no": "QA-AUTO-1"})
        OUT["sell_matched"] = {"status": st, "resp": r}
        check("(a) 응답 ok · auto_matched=true · matched_user_id 일치",
              st == 200 and r.get("ok") and r.get("auto_matched") is True and r.get("matched_user_id") == cand["id"],
              json.dumps(r, ensure_ascii=False))
        check("(a) draw_created=true · remaining=9", r.get("draw_created") is True and r.get("remaining") == 9, json.dumps(r, ensure_ascii=False))
        t1 = buy_state(1)
        check("(a) tickets.buyer_id = 회원 · buyer_phone 저장", t1 and t1.get("buyer_id") == cand["id"] and norm(t1.get("buyer_phone")) == norm(cand_phone),
              json.dumps(t1, ensure_ascii=False))
        dr = draws()
        check("(a) draws 1건 생성(n=1 · source=code)", len(dr) == n0 + 1 and dr and dr[0]["n"] == 1 and dr[0]["source"] == "code", json.dumps(dr, ensure_ascii=False))
        # my_draws_safe 는 뷰라 REST select 로 읽는다
        tok = session_for(cand["email"])
        st2, mine2 = rest("my_draws_safe", {"select": "n,grade,tier_label,points,item_status", "board_id": f"eq.{BOARD}"},
                          token=tok)
        OUT["my_draws_safe"] = mine2
        row = (mine2 or [{}])[0]
        check("(a) 봉인: my_draws_safe grade/tier_label NULL · points 0",
              st2 == 200 and len(mine2 or []) == 1 and row.get("grade") is None and row.get("tier_label") is None and row.get("points") == 0,
              json.dumps(mine2, ensure_ascii=False))
        st3, sold_rows = rpc("board_sold_rows", {"p_board_id": BOARD}, headers=ANON_H)
        sr = next((x for x in (sold_rows or []) if x.get("n") == 1), None)
        check("(a) 봉인: board_sold_rows(anon) 1번 grade NULL", st3 == 200 and sr is not None and sr.get("grade") is None, json.dumps(sold_rows, ensure_ascii=False))
        after = profile_by_email(cand["email"])
        check("(a) 포인트 변화 없음(P상 0P · 보관중)", (after.get("points") or 0) == points_before, f"{points_before} → {after.get('points')}")
        st, cr = rpc("raid_ready_state", {"p_board_id": BOARD}, headers=ANON_H)
        OUT["ready_state_after_sell"] = cr
        check("(a) 구매자 1명으로 집계(i_own=true for 회원)", cr.get("total") == 1, json.dumps(cr, ensure_ascii=False))

        # ── 3(a) 취소 원복
        st, c = rpc("kj_raid_cancel_slot", {"p_board_id": BOARD, "p_n": 1, "p_code": "", "p_reason": "QA 자동매칭 원복"})
        OUT["cancel_matched"] = {"status": st, "resp": c}
        check("(a) 취소 ok · remaining=10", st == 200 and c.get("ok") and c.get("remaining") == 10, json.dumps(c, ensure_ascii=False))
        t1 = buy_state(1)
        check("(a) 취소 후 1번 available · buyer_id/phone NULL",
              t1 and t1["status"] == "available" and not t1.get("buyer_id") and not t1.get("buyer_phone"), json.dumps(t1, ensure_ascii=False))
        check("(a) 취소 후 draws 0건", len(draws()) == n0, json.dumps(draws(), ensure_ascii=False))
        b2 = board()
        check("(a) 타이머·조기오픈 해제 · status preparing", b2.get("raid_reveal_at") is None and b2.get("raid_early_open_at") is None and b2.get("status") == "preparing",
              json.dumps({k: b2.get(k) for k in ("status", "raid_reveal_at", "raid_early_open_at")}, ensure_ascii=False))

        # ── 3(b-1) 중복 번호 → 자동 귀속 금지
        if dup_phone:
            st, r = rpc("kj_raid_sell_slot", {"p_board_id": BOARD, "p_n": 2, "p_name": "중복QA",
                                              "p_phone": dup_phone, "p_order_no": "QA-DUP-2"})
            OUT["sell_dup"] = {"status": st, "resp": r}
            check("(b) 중복 번호 → auto_matched=false · duplicate_phone · matched_user_id null",
                  st == 200 and r.get("ok") and r.get("auto_matched") is False and r.get("auto_match") == "duplicate_phone" and r.get("matched_user_id") is None,
                  json.dumps(r, ensure_ascii=False))
            check("(b) 중복 번호 → draw_created=false · draws 0", r.get("draw_created") is False and len(draws()) == n0, json.dumps(draws(), ensure_ascii=False))
            t2 = buy_state(2)
            check("(b) 중복 번호 → buyer_id NULL(귀속 안 함) · buyer_phone만 기록", t2 and not t2.get("buyer_id") and norm(t2.get("buyer_phone")) == dup_phone,
                  json.dumps(t2, ensure_ascii=False))
            st, c = rpc("kj_raid_cancel_slot", {"p_board_id": BOARD, "p_n": 2, "p_code": "", "p_reason": "QA 중복 원복"})
            OUT["cancel_dup"] = {"status": st, "resp": c}
            check("(b) 중복 취소 → remaining=10 · 2번 available", c.get("ok") and c.get("remaining") == 10 and buy_state(2)["status"] == "available",
                  json.dumps(c, ensure_ascii=False))

        # ── 3(b-2) 미가입 번호 → 코드 발급 경로
        if virt:
            st, r = rpc("kj_raid_sell_slot", {"p_board_id": BOARD, "p_n": 3, "p_name": "미가입QA",
                                              "p_phone": virt, "p_order_no": "QA-VIRT-3"})
            OUT["sell_virtual"] = {"status": st, "resp": r}
            check("(b) 미가입 번호 → auto_matched=false · no_profile",
                  st == 200 and r.get("ok") and r.get("auto_matched") is False and r.get("auto_match") == "no_profile",
                  json.dumps(r, ensure_ascii=False))
            st, c = rpc("kj_raid_cancel_slot", {"p_board_id": BOARD, "p_n": 3, "p_code": "", "p_reason": "QA 미가입 원복"})
            OUT["cancel_virtual"] = {"status": st, "resp": c}
            check("(b) 미가입 취소 → remaining=10 · 3번 available", c.get("ok") and c.get("remaining") == 10 and buy_state(3)["status"] == "available",
                  json.dumps(c, ensure_ascii=False))
    finally:
        # ── 4) 최종 원상복구(이미 취소됐어도 한 번 더 무해하게)
        for t in tickets():
            if t["status"] == "sold":
                rpc("kj_raid_cancel_slot", {"p_board_id": BOARD, "p_n": t["n"], "p_code": "", "p_reason": "QA 안전 원복"})
        if len(draws()) or any(t["status"] != "available" for t in tickets()):
            clean_board()
        final = board_state()
        OUT["board_final"] = final
        check("최종 — 10/10 available · preparing · draws 0 · 타이머 NULL",
              final["available"] == 10 and final["sold"] == 0 and final["status"] == "preparing" and final["draws"] == 0
              and final["raid_reveal_at"] is None and not final["buyer_id_any"] and not final["buyer_phone_any"],
              json.dumps(final, ensure_ascii=False))
        st, rs = rpc("raid_ready_state", {"p_board_id": BOARD}, headers=ANON_H)
        OUT["ready_state_final"] = rs
        check("최종 — anon raid_ready_state total 0 · ready 0 · opened false",
              rs.get("total") == 0 and rs.get("ready") == 0 and rs.get("opened") is False, json.dumps(rs, ensure_ascii=False))

    ok = sum(1 for _, p, _ in RESULTS if p)
    OUT["summary"] = {"pass": ok, "fail": len(RESULTS) - ok, "total": len(RESULTS)}
    print(f"\n결과: PASS {ok} · FAIL {len(RESULTS) - ok} (총 {len(RESULTS)})")
    os.makedirs(HERE, exist_ok=True)
    with open(os.path.join(HERE, "verify_auto_match_live.json"), "w", encoding="utf-8") as f:
        json.dump(OUT, f, ensure_ascii=False, indent=2)
    return 0 if ok == len(RESULTS) else 1


if __name__ == "__main__":
    sys.exit(main())
