#!/usr/bin/env python3
"""쿠지킹 결제 미지급(PAID 인데 kj_payments 없음) 조회·멱등 복구.

기본은 조회 전용(--dry-run). 실제 복구는 --apply --payment-id <id> 로 한 건씩만 한다.
  · 포트원에서 결제 상태 PAID·상점·통화·금액을 다시 확인한 뒤에만 지급한다.
  · kj_payments INSERT(payment_id PK)로 선점 → 이미 있으면 아무것도 하지 않는다(중복 지급 방지).
  · 쿠폰은 admin_grant_coupons 를 note("카드결제 <pid> · N장") 기준으로 멱등 지급한다.
  · 자동 환불·자동 취소는 하지 않는다. 배송비 결제·customData 가 없는 건은 MANUAL 로 보고만 한다.

사용(서버):
  sudo python3 recover_unissued.py --dry-run --hours 24
  sudo python3 recover_unissued.py --dry-run --hours 0.5 --json
  sudo python3 recover_unissued.py --apply --payment-id kujiking1796...
  python3 recover_unissued.py --self-test

종료 코드: 0 = 미지급 없음/복구 성공, 3 = 미지급 발견(dry-run), 1 = 오류
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

PORTONE_BASE = "https://api.portone.io"
ENV_FILE = "/etc/kjpay/env"
PAGE_MAX = 10          # GET /payments 기본 페이지 크기 (API 가 page 파라미터를 받지 않는다)
PID_RE = re.compile(r"^[A-Za-z0-9_\-]{6,80}$")


def load_env(path: str) -> dict:
    env = dict(os.environ)
    p = Path(path)
    if p.exists() and os.access(p, os.R_OK):
        for line in p.read_text(encoding="utf-8", errors="replace").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            env.setdefault(k.strip(), v.strip().strip('"').strip("'"))
    return env


def http_json(url: str, method: str = "GET", headers: dict | None = None, body: dict | None = None,
              timeout: int = 20) -> tuple[int, dict | list | None, str]:
    data = json.dumps(body).encode() if body is not None else None
    h = {"Accept": "application/json", "User-Agent": "KujikingRecover/1.0"}
    if body is not None:
        h["Content-Type"] = "application/json"
    if headers:
        h.update(headers)
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read()
            try:
                return r.status, json.loads(raw), ""
            except Exception:  # noqa: BLE001
                return r.status, None, raw[:300].decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw), ""
        except Exception:  # noqa: BLE001
            return e.code, None, raw[:300].decode("utf-8", "replace")
    except Exception as e:  # noqa: BLE001
        return 0, None, f"{type(e).__name__}: {e}"


class Recover:
    def __init__(self, env: dict):
        self.portone = (env.get("PORTONE_V2_SECRET") or env.get("PORTONE_SECRET") or "").strip()
        self.store = (env.get("PORTONE_STORE_ID") or env.get("STORE_ID") or "").strip()
        self.supa = (env.get("SUPABASE_URL") or "").strip().rstrip("/")
        self.key = (env.get("SUPABASE_SERVICE_ROLE_KEY") or env.get("SUPABASE_SERVICE_KEY") or "").strip()

    # ── 포트원 ──
    def p_get(self, pid: str):
        return http_json(f"{PORTONE_BASE}/payments/{urllib.parse.quote(pid, safe='')}",
                         headers={"Authorization": "PortOne " + self.portone}, timeout=20)

    def p_list_page(self, frm: datetime, until: datetime, page: int, size: int = 200) -> tuple[list[dict], int]:
        """GET /payments 는 조건을 requestBody 쿼리(JSON)로 받는다.
           page.size 로 한 번에 최대 1000건, page.number 는 0부터."""
        body = {
            "page": {"number": page, "size": size},
            "filter": {
                "storeId": self.store,
                "timestampType": "STATUS_CHANGED_AT",
                "from": frm.strftime("%Y-%m-%dT%H:%M:%SZ"),
                "until": until.strftime("%Y-%m-%dT%H:%M:%SZ"),
                "status": ["PAID"],
            },
        }
        q = urllib.parse.urlencode({"requestBody": json.dumps(body, separators=(",", ":"))})
        st, d, err = http_json(f"{PORTONE_BASE}/payments?{q}",
                               headers={"Authorization": "PortOne " + self.portone}, timeout=30)
        if st == 429:
            time.sleep(2)
            st, d, err = http_json(f"{PORTONE_BASE}/payments?{q}",
                                   headers={"Authorization": "PortOne " + self.portone}, timeout=30)
        if st != 200 or not isinstance(d, dict):
            raise RuntimeError(f"포트원 결제 목록 실패 HTTP {st} {err[:200]}")
        items = d.get("items") or []
        total = int(((d.get("page") or {}).get("totalCount")) or 0)
        return items, total

    def p_list(self, hours: float) -> list[dict]:
        """기간 내 PAID 결제를 페이지 끝까지 읽는다(최대 1000건/페이지)."""
        end = datetime.now(timezone.utc)
        start = end - timedelta(hours=hours)
        by_id: dict[str, dict] = {}
        page = 0
        size = 200
        while page * size < 60000:  # API 상한: (number+1)*size ≤ 60,000
            items, total = self.p_list_page(start, end, page, size)
            for it in items:
                if isinstance(it, dict) and it.get("id"):
                    by_id[it["id"]] = it
            page += 1
            if not items or page * size >= total:
                break
            time.sleep(0.15)
        return list(by_id.values())

    # ── Supabase ──
    def s_get(self, path: str):
        return http_json(self.supa + "/rest/v1" + path,
                         headers={"apikey": self.key, "Authorization": "Bearer " + self.key}, timeout=20)

    def s_post(self, path: str, body, prefer: str = "return=representation"):
        return http_json(self.supa + "/rest/v1" + path, method="POST",
                         headers={"apikey": self.key, "Authorization": "Bearer " + self.key,
                                  "Prefer": prefer}, body=body, timeout=20)

    def s_delete(self, path: str):
        return http_json(self.supa + "/rest/v1" + path, method="DELETE",
                         headers={"apikey": self.key, "Authorization": "Bearer " + self.key,
                                  "Prefer": "return=minimal"}, timeout=20)

    def rpc(self, name: str, body: dict):
        return http_json(self.supa + "/rest/v1/rpc/" + name, method="POST",
                         headers={"apikey": self.key, "Authorization": "Bearer " + self.key},
                         body=body, timeout=25)

    def payment_row(self, pid: str):
        st, rows, err = self.s_get("/kj_payments?select=payment_id,kind,user_id,board_id,qty,amount,status&payment_id=eq."
                                   + urllib.parse.quote(pid, safe=""))
        if st != 200 or not isinstance(rows, list):
            raise RuntimeError(f"kj_payments 조회 실패 HTTP {st} {err[:160]}")
        return rows[0] if rows else None

    # ── 분류 ──
    @staticmethod
    def parse_custom(raw) -> dict:
        if isinstance(raw, dict):
            return raw
        if isinstance(raw, str) and raw.strip():
            try:
                d = json.loads(raw)
                return d if isinstance(d, dict) else {}
            except Exception:  # noqa: BLE001
                return {}
        return {}

    def classify(self, it: dict) -> dict:
        pid = str(it.get("id") or "")
        out = {"payment_id": pid, "status": it.get("status"), "paid_at": it.get("paidAt"),
               "total": ((it.get("amount") or {}).get("total")), "kind": None, "problem": None,
               "custom": self.parse_custom(it.get("customData"))}
        if it.get("status") != "PAID":
            out["problem"] = "not_paid"
            return out
        c = out["custom"]
        out["kind"] = c.get("kind")
        if out["kind"] != "coupon":
            out["problem"] = "manual_kind"      # 배송비 결제 등 — 자동 복구 대상 아님
            return out
        try:
            qty = int(c.get("qty"))
        except Exception:  # noqa: BLE001
            qty = 0
        if not (c.get("userId") and c.get("boardId") and 1 <= qty <= 500):
            out["problem"] = "missing_custom_data"
        return out

    # ── 복구 ──
    def apply(self, pid: str) -> dict:
        st, pay, err = self.p_get(pid)
        if st != 200 or not isinstance(pay, dict):
            raise RuntimeError(f"포트원 결제 조회 실패 HTTP {st} {err[:160]}")
        info = self.classify(pay)
        if info["status"] != "PAID":
            raise RuntimeError(f"PAID 아님(status={info['status']})")
        if info["kind"] != "coupon":
            raise RuntimeError(f"자동 복구 대상 아님(kind={info['kind']}) — 수동 확인 필요")
        if info["problem"]:
            raise RuntimeError(f"복구 정보 부족({info['problem']}) — 수동 확인 필요")
        if self.store and pay.get("storeId") and pay.get("storeId") != self.store:
            raise RuntimeError("다른 상점의 결제입니다.")
        if str(pay.get("currency") or "KRW") != "KRW":
            raise RuntimeError(f"통화 불일치({pay.get('currency')})")

        c = info["custom"]
        uid, bid, qty = str(c["userId"]), str(c["boardId"]), int(c["qty"])
        st, rows, err = self.s_get("/boards?select=id,title,status,price,ticket_count&id=eq."
                                   + urllib.parse.quote(bid, safe=""))
        if st != 200 or not isinstance(rows, list) or not rows:
            raise RuntimeError(f"판 조회 실패 HTTP {st} {err[:120]}")
        board = rows[0]
        price, total = int(board.get("price") or 0), int(info["total"] or 0)
        if price <= 0 or total != price * qty:
            raise RuntimeError(f"금액 불일치(결제 {total}원 ≠ 판가 {price}원×{qty}장)")
        if str(board.get("status")) != "open":
            raise RuntimeError(f"판이 open 이 아님(status={board.get('status')}) — 자동 지급 보류")

        prev = self.payment_row(pid)
        if prev:
            if prev.get("kind") != "coupon" or prev.get("user_id") != uid:
                raise RuntimeError("이미 다른 내용으로 기록된 결제입니다.")
            return {"ok": True, "already": True, "payment_id": pid, "qty": prev.get("qty")}

        row = {"payment_id": pid, "kind": "coupon", "user_id": uid, "board_id": bid,
               "qty": qty, "amount": total, "points_used": 0, "coupons": qty,
               "pg_provider": str(((pay.get("channel") or {}).get("pgProvider")) or ""),
               "status": "paid"}
        st, d, err = self.s_post("/kj_payments", row, prefer="resolution=ignore-duplicates,return=representation")
        inserted = bool(st in (200, 201) and isinstance(d, list) and d)
        if not inserted:
            prev = self.payment_row(pid)
            if prev and prev.get("user_id") == uid:
                return {"ok": True, "already": True, "payment_id": pid, "qty": prev.get("qty")}
            raise RuntimeError(f"결제 기록 선점 실패 HTTP {st} {err[:160]}")

        note = "카드결제 %s · %d장" % (pid, qty)
        have = 0
        try:
            st, rows, err = self.s_get("/coupons?select=id&user_id=eq.%s&board_id=eq.%s&note=eq.%s"
                                       % (urllib.parse.quote(uid, safe=""), urllib.parse.quote(bid, safe=""),
                                          urllib.parse.quote(note, safe="")))
            have = len(rows) if (st == 200 and isinstance(rows, list)) else 0
            need = qty - have
            if need > 0:
                st2, d2, err2 = self.rpc("admin_grant_coupons",
                                         {"p_user_id": uid, "p_board_id": bid, "p_qty": need, "p_note": note})
                if not (st2 == 200 and isinstance(d2, int) and d2 == need):
                    raise RuntimeError(f"쿠폰 지급 실패 HTTP {st2} {str(d2)[:120]}")
            st3, rows3, _ = self.s_get("/coupons?select=id&user_id=eq.%s&board_id=eq.%s&note=eq.%s"
                                       % (urllib.parse.quote(uid, safe=""), urllib.parse.quote(bid, safe=""),
                                          urllib.parse.quote(note, safe="")))
            final = len(rows3) if (st3 == 200 and isinstance(rows3, list)) else -1
            if final != qty:
                raise RuntimeError(f"쿠폰 수 검증 실패(기대 {qty}, 실제 {final})")
        except Exception:
            # 방금 우리가 선점한 행만 되돌린다(다음 실행에서 다시 시도할 수 있게). 기존 행은 건드리지 않는다.
            if inserted:
                self.s_delete("/kj_payments?payment_id=eq." + urllib.parse.quote(pid, safe=""))
            raise

        bonus = None
        try:
            st4, d4, _ = self.rpc("claim_ten_plus_one", {"p_payment_id": pid})
            bonus = {"status": st4, "result": d4}
        except Exception as e:  # noqa: BLE001
            bonus = {"error": str(e)}

        return {"ok": True, "already": False, "payment_id": pid, "qty": qty, "amount": total,
                "board": board.get("title"), "user_id": uid, "ten_plus_one": bonus}

    # ── dry-run ──
    def dry_run(self, hours: float) -> dict:
        items = self.p_list(hours)
        paid = [it for it in items if it.get("status") == "PAID"]
        if not paid:
            return {"hours": hours, "scanned": len(items), "paid": 0, "unissued": [], "manual": []}
        ids = [it["id"] for it in paid]
        found: dict[str, dict] = {}
        for i in range(0, len(ids), 50):
            chunk = ids[i:i + 50]
            q = ",".join(urllib.parse.quote(x, safe="") for x in chunk)
            st, rows, err = self.s_get("/kj_payments?select=payment_id,status&payment_id=in.(%s)" % q)
            if st != 200 or not isinstance(rows, list):
                raise RuntimeError(f"kj_payments 조회 실패 HTTP {st} {err[:160]}")
            for r in rows:
                found[r["payment_id"]] = r
        unissued, manual = [], []
        for it in paid:
            if it["id"] in found:
                continue
            info = self.classify(it)
            if info["problem"] in ("manual_kind", "missing_custom_data"):
                manual.append(info)
            else:
                unissued.append(info)
        return {"hours": hours, "scanned": len(items), "paid": len(paid),
                "unissued": unissued, "manual": manual}


# ── 자체 검증(네트워크 없음) ──
def self_test() -> int:
    r = object.__new__(Recover)
    cases = [
        ({"id": "p1", "status": "PAID", "amount": {"total": 15500},
          "customData": '{"userId":"u","kind":"coupon","boardId":"b","qty":1}'}, None),
        ({"id": "p2", "status": "PAID", "amount": {"total": 4000},
          "customData": '{"userId":"u","kind":"delivery","card":4000}'}, "manual_kind"),
        ({"id": "p3", "status": "READY", "customData": "{}"}, "not_paid"),
        ({"id": "p4", "status": "PAID", "customData": "not-json"}, "manual_kind"),
        ({"id": "p5", "status": "PAID", "customData": '{"kind":"coupon","qty":0}'}, "missing_custom_data"),
    ]
    ok = True
    for it, expect in cases:
        got = r.classify(it)["problem"]
        good = got == expect
        ok &= good
        print(("PASS" if good else "FAIL"), it["id"], "problem=", got, "expect=", expect)
    print("self-test", "PASS" if ok else "FAIL")
    return 0 if ok else 1


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--env-file", default=ENV_FILE)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--payment-id", default="")
    ap.add_argument("--hours", type=float, default=24.0)
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    args = ap.parse_args()

    if args.self_test:
        return self_test()

    env = load_env(args.env_file)
    r = Recover(env)
    missing = [k for k, v in (("PORTONE_SECRET", r.portone), ("SUPABASE_URL", r.supa),
                              ("SUPABASE_SERVICE_ROLE_KEY", r.key)) if not v]
    if missing:
        print(json.dumps({"ok": False, "error": "missing_env", "missing": missing}, ensure_ascii=False))
        return 1

    try:
        if args.apply:
            if not PID_RE.match(args.payment_id or ""):
                print(json.dumps({"ok": False, "error": "bad_payment_id"}, ensure_ascii=False))
                return 1
            out = r.apply(args.payment_id)
            print(json.dumps(out, ensure_ascii=False, indent=2 if not args.json else None))
            return 0
        out = r.dry_run(args.hours)
        out["ok"] = True
        print(json.dumps(out, ensure_ascii=False, indent=None if args.json else 2))
        return 3 if out["unissued"] else 0
    except Exception as e:  # noqa: BLE001
        print(json.dumps({"ok": False, "error": type(e).__name__, "message": str(e)[:400]}, ensure_ascii=False))
        return 1


if __name__ == "__main__":
    sys.exit(main())
