#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""추가 검증 — 자동 매칭 시 '이미 만들어진 교환코드 소진'과 취소 시 무효화(원복)를 실서버에서 확인.

- 테스트용 코드 1건을 직접 INSERT 해서 쓴다(문자·쪽지 없음, 워커 개입 없음).
- 끝나면 코드 행 삭제 + 테스트 판 10/10 원상복구.
"""
import json
import os
import re
import sys

import requests

KEY_JSON = "/workspace/work/kujiking-auto-code/.supabase_service_key.json"
BOARD = "fc6745a3-8a41-4d23-8649-4d55df35633e"
CODE = "KJ-QA-AUTO-092"
N = 4
RESULTS = []

d = json.load(open(KEY_JSON))
URL = d["url"].rstrip("/")
KEY = d["service_role_key"]
SVC = {"apikey": KEY, "Authorization": f"Bearer {KEY}", "Content-Type": "application/json"}


def check(name, ok, detail=""):
    RESULTS.append((name, bool(ok), str(detail)))
    print(("  PASS " if ok else "  FAIL ") + name + (f" — {detail}" if detail else ""))


def rpc(name, body):
    r = requests.post(f"{URL}/rest/v1/rpc/{name}", headers=SVC, json=body, timeout=25)
    try:
        return r.status_code, r.json()
    except ValueError:
        return r.status_code, r.text[:200]


def rest(path, params=None, method="GET", body=None, prefer=None):
    h = dict(SVC)
    if prefer:
        h["Prefer"] = prefer
    r = requests.request(method, f"{URL}/rest/v1/{path}", headers=h, params=params, json=body, timeout=25)
    try:
        return r.status_code, r.json()
    except ValueError:
        return r.status_code, None


def norm(s):
    return re.sub(r"\D", "", s or "")


def ticket(n):
    st, rows = rest("tickets", {"select": "n,status,buyer_id,buyer_phone", "board_id": f"eq.{BOARD}", "n": f"eq.{n}"})
    return rows[0] if st == 200 and rows else None


def code_row():
    st, rows = rest("exchange_codes", {"select": "code,slot_n,qty,used_at,used_by,used_n", "code": f"eq.{CODE}"})
    return rows[0] if st == 200 and rows else None


def draws():
    st, rows = rest("draws", {"select": "n,user_id", "board_id": f"eq.{BOARD}"})
    return rows if st == 200 else []


st, pg = rest("profiles", {"select": "id,email,phone,points", "email": "eq." + os.environ.get("QA_PG_EMAIL", "pg@example.invalid")})
pg = pg[0]
print(f"계정 {pg['email']} · phone ...{norm(pg['phone'])[-4:]} · points={pg['points']}")

try:
    # 테스트 코드 1건(이미 발급된 코드가 있는 상황 재현)
    rest("exchange_codes", {"code": f"eq.{CODE}"}, method="DELETE", prefer="return=minimal")
    st, _ = rest("exchange_codes", method="POST", prefer="return=minimal",
                 body=[{"code": CODE, "board_id": BOARD, "qty": 1, "slot_n": N, "note": "QA 코드소진 검증"}])
    c0 = code_row()
    check("준비 — 슬롯 4번 미사용 코드 1건 생성", st in (200, 201) and c0 and c0["used_at"] is None, json.dumps(c0, ensure_ascii=False))

    st, r = rpc("kj_raid_sell_slot", {"p_board_id": BOARD, "p_n": N, "p_name": "코드소진QA",
                                      "p_phone": pg["phone"], "p_order_no": "QA-CODE-4"})
    check("자동 매칭 응답(auto_matched=true, draw_created=true)",
          st == 200 and r.get("auto_matched") is True and r.get("draw_created") is True, json.dumps(r, ensure_ascii=False))
    c1 = code_row()
    check("자동 매칭이 기존 코드를 소진(used_at/used_by=회원/used_n=1)",
          c1 and c1["used_at"] is not None and c1["used_by"] == pg["id"] and c1["used_n"] == 1, json.dumps(c1, ensure_ascii=False))
    check("draws 1건(4번)", len([x for x in draws() if x["n"] == N]) == 1, json.dumps(draws(), ensure_ascii=False))

    st, c = rpc("kj_raid_cancel_slot", {"p_board_id": BOARD, "p_n": N, "p_code": "", "p_reason": "QA 코드 원복"})
    check("취소 ok · remaining=10", st == 200 and c.get("ok") and c.get("remaining") == 10, json.dumps(c, ensure_ascii=False))
    c2 = code_row()
    # kj_raid_cancel_slot 설계: 취소해도 그 코드는 '소진'으로 남겨 재사용을 막는다(used_at 통일 now()).
    check("취소 후에도 코드는 소진 상태 유지(재사용 차단) — used_at 있음 · used_by 유지",
          c2 and c2["used_at"] is not None and c2["used_by"] == pg["id"], json.dumps(c2, ensure_ascii=False))
    check("취소 후 draws 0 · 4번 available", len(draws()) == 0 and ticket(N)["status"] == "available", json.dumps(ticket(N), ensure_ascii=False))
finally:
    rest("exchange_codes", {"code": f"eq.{CODE}"}, method="DELETE", prefer="return=minimal")
    for t in rest("tickets", {"select": "n,status", "board_id": f"eq.{BOARD}"})[1] or []:
        if t["status"] == "sold":
            rpc("kj_raid_cancel_slot", {"p_board_id": BOARD, "p_n": t["n"], "p_code": "", "p_reason": "QA 안전 원복"})
    st, tks = rest("tickets", {"select": "n,status,buyer_id,buyer_phone", "board_id": f"eq.{BOARD}"})
    st2, dr = rest("draws", {"select": "n", "board_id": f"eq.{BOARD}"})
    st3, ec = rest("exchange_codes", {"select": "code", "board_id": f"eq.{BOARD}"})
    st4, b = rest("boards", {"select": "status,raid_reveal_at", "id": f"eq.{BOARD}"})
    final = {"available": sum(1 for t in tks if t["status"] == "available"), "draws": len(dr or []), "codes": len(ec or []),
             "status": b[0]["status"], "reveal": b[0]["raid_reveal_at"],
             "leftover_buyer": [t["n"] for t in tks if t.get("buyer_id") or t.get("buyer_phone")]}
    check("최종 — 10/10 available · draws 0 · codes 0 · preparing · 구매자 흔적 0",
          final["available"] == 10 and final["draws"] == 0 and final["codes"] == 0 and final["status"] == "preparing"
          and final["reveal"] is None and not final["leftover_buyer"], json.dumps(final, ensure_ascii=False))
    print("최종 상태:", json.dumps(final, ensure_ascii=False))

ok = sum(1 for _, p, _ in RESULTS if p)
print(f"\n결과: PASS {ok} · FAIL {len(RESULTS) - ok} (총 {len(RESULTS)})")
sys.exit(0 if ok == len(RESULTS) else 1)
