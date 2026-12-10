#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""토벌전 워커 모듈 테스트 — 가짜 백엔드(실서버·실문자·실DB 없음).

    python3 test_raid_worker.py        → 시나리오 6개
"""
import json
import os
import sqlite3
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import kujiking_raid as raid  # noqa: E402

BOARD = "fc6745a3-8a41-4d23-8649-4d55df35633e"
PID = "13999999999"


class FakeDB:
    """Supabase + RPC 대역. SQL 마이그레이션의 규칙을 그대로 흉내 낸다."""

    def __init__(self, applied=True):
        self.applied = applied
        self.dup_phone = False      # True 면 번호 중복(2명) 상황처럼 응답
        self.code_patch_fail = False
        self.board = {
            "id": BOARD, "title": "피카츄 10구 토벌전", "ticket_count": 10,
            "raid_reveal_at": None, "raid_notified_at": None, "raid_reveal_seconds": 300,
            "board_mode": "raid", "status": "open",
        }
        self.tickets = {n: {"n": n, "status": "available", "buyer_id": None,
                            "buyer_phone": None, "buyer_name": None, "grade": None} for n in range(1, 11)}
        self.codes = {}
        self.notes = []
        self.sms = []
        self.draws = []
        self.ready = set()
        self.seq = 0

    # --- helpers ---
    def buyers(self):
        ids = set()
        for t in self.tickets.values():
            if t["status"] != "sold":
                continue
            if t["buyer_id"]:
                ids.add(t["buyer_id"])
            elif t["buyer_phone"]:
                ids.add("p:" + t["buyer_phone"])
        return ids

    def stats(self):
        return len(self.buyers()), len([u for u in self.ready if any(
            t["status"] == "sold" and t["buyer_id"] == u for t in self.tickets.values())])

    # --- HTTP 대역 ---
    def get(self, path):
        if path.startswith("/rest/v1/boards"):
            rows = [self.board] if "raid_notified_at=is.null" not in path or self.board["raid_notified_at"] is None else []
            if "raid_reveal_at=not.is.null" in path and self.board["raid_reveal_at"] is None:
                rows = []
            return 200, rows
        if path.startswith("/rest/v1/tickets"):
            rows = []
            for t in self.tickets.values():
                if t["status"] == "sold":
                    rows.append({"buyer_id": t["buyer_id"], "buyer_phone": t["buyer_phone"]})
            return 200, rows
        if path.startswith("/rest/v1/profiles"):
            return 200, [{"phone": "01011112222"}]
        return 404, []

    def patch(self, path, body):
        if path.startswith("/rest/v1/exchange_codes"):
            if self.code_patch_fail:
                return 404, {"message": "permission denied"}
            code = path.split("code=eq.", 1)[1].split("&")[0]
            row = self.codes.get(code)
            if not row or row.get("used_at"):
                return 200, []
            row.update(body)
            return 200, [row]
        if path.startswith("/rest/v1/boards"):
            if "raid_notified_at=is.null" in path:
                if self.board["raid_notified_at"] is not None:
                    return 200, []
                self.board["raid_notified_at"] = body["raid_notified_at"]
                return 200, [self.board]
            self.board.update(body)
            return 200, [self.board]
        return 404, []

    def post(self, path, body):
        if path.startswith("/rest/v1/member_notes"):
            self.notes.append(body[0])
            return 201, None
        return 404, None

    def rpc(self, name, body):
        if not self.applied:
            return 404, {"message": "Could not find the function"}
        if name == "kj_raid_sell_slot":
            n = body["p_n"]
            t = self.tickets.get(n)
            if not t:
                return 200, {"ok": False, "reason": "no_ticket"}
            if t["status"] == "sold":
                return 200, {"ok": False, "reason": "taken", "buyer_name": t["buyer_name"], "n": n}
            phone = "".join(ch for ch in str(body.get("p_phone") or "") if ch.isdigit())
            matched = phone == "01011112222" and not self.dup_phone
            t.update(status="sold", buyer_phone=phone or None,
                     buyer_id=("u-01011112222" if matched else None),
                     buyer_name=body.get("p_name"), grade="P")
            left = len([x for x in self.tickets.values() if x["status"] == "available"])
            if left == 0 and self.board["raid_reveal_at"] is None:
                self.board["raid_reveal_at"] = (datetime.now(timezone.utc)
                                                + timedelta(seconds=self.board["raid_reveal_seconds"])
                                                ).isoformat()
            # SQL 과 같은 판정: 정확히 1명만 매칭(중복은 skip)
            if matched:
                self.draws.append({"user_id": "u-01011112222", "n": n})
            return 200, {"ok": True, "n": n, "remaining": left, "sold_out": left == 0,
                         "matched": matched, "auto_matched": matched,
                         "matched_user_id": "u-01011112222" if matched else None,
                         "auto_match": ("duplicate_phone" if self.dup_phone else
                                        ("ok" if matched else "no_profile")),
                         "draw_created": matched,
                         "open_at": self.board["raid_reveal_at"]}
        if name == "raid_ready_state":
            total, ready = self.stats()
            return 200, {"ok": True, "total": total, "ready": ready,
                         "open_at": self.board["raid_reveal_at"],
                         "opened": bool(self.board["raid_reveal_at"] and
                                        datetime.fromisoformat(self.board["raid_reveal_at"]) <= datetime.now(timezone.utc))}
        if name == "kj_raid_cancel_slot":
            n = body["p_n"]
            code = body.get("p_code")
            if code and code in self.codes:
                self.codes[code]["used_at"] = self.codes[code].get("used_at") or "now"
            opened = bool(self.board["raid_reveal_at"] and
                          datetime.fromisoformat(self.board["raid_reveal_at"]) <= datetime.now(timezone.utc))
            if opened:
                return 200, {"ok": True, "blocked": True, "after_open": True, "n": n}
            t = self.tickets[n]
            t.update(status="available", buyer_id=None, buyer_phone=None,
                     buyer_name=None, grade=None)
            self.board.update(raid_reveal_at=None, raid_notified_at=None, raid_early_open_at=None)
            self.ready.clear()
            left = len([x for x in self.tickets.values() if x["status"] == "available"])
            return 200, {"ok": True, "reopened": True, "n": n, "remaining": left}
        return 404, {"message": "unknown"}

    def recent_changes(self, token, minutes):
        return self.changes


def make_conn():
    path = tempfile.mktemp(suffix=".db")
    conn = sqlite3.connect(path)
    conn.execute("""CREATE TABLE processed_orders (
        product_order_id TEXT PRIMARY KEY, order_id TEXT, buyer_name TEXT, phone TEXT,
        board_id TEXT, qty INTEGER, code TEXT, status TEXT, created_at TEXT,
        bonus_points INTEGER DEFAULT 0, slot_n INTEGER)""")
    conn.commit()
    return conn


def bind(db, conn, titles=None):
    def mark(conn_, poid, oid, name, phone, board_id, qty, code, status, bonus_points=0, slot_n=None):
        conn_.execute("INSERT OR REPLACE INTO processed_orders VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                      (poid, oid, name, phone, board_id, qty, code, status,
                       datetime.now().isoformat(), bonus_points, slot_n))
        conn_.commit()

    def create_code(board_id, qty, bonus=0, slot_n=None, note=None):
        db.seq += 1
        code = f"KJ-T{db.seq:03d}-TEST"
        db.codes[code] = {"code": code, "board_id": board_id, "qty": qty, "slot_n": slot_n,
                          "note": note, "used_at": None}
        return code

    def proc_row(conn_, poid):
        r = conn_.execute("SELECT board_id, slot_n, code FROM processed_orders WHERE product_order_id=?",
                          (poid,)).fetchone()
        return tuple(r) if r else None

    def proc_status(conn_, poid):
        r = conn_.execute("SELECT status FROM processed_orders WHERE product_order_id=?", (poid,)).fetchone()
        return r[0] if r else None

    def is_proc(conn_, poid):
        return conn_.execute("SELECT 1 FROM processed_orders WHERE product_order_id=?", (poid,)).fetchone() is not None

    raid.bind(
        log=lambda m: None,
        sb_get=db.get, sb_patch=db.patch, sb_post=db.post, rpc=db.rpc,
        sms=lambda phone, text, lms=False: db.sms.append({"to": phone, "text": text, "lms": lms}) or True,
        is_optout=lambda p: False,
        mark_processed=mark, create_code=create_code,
        dispatch_after=lambda *a, **k: True,
        board_title=lambda bid: db.board["title"],
        processed_row=proc_row, processed_status=proc_status, is_processed=is_proc,
        buyer_phone=lambda uid: "01011112222",
        recent_changes=db.recent_changes,
    )


class RaidWorkerTest(unittest.TestCase):
    def setUp(self):
        self.cfg_path = raid.CONFIG_PATH
        self.tmpcfg = tempfile.mktemp(suffix=".json")
        with open(self.tmpcfg, "w", encoding="utf-8") as f:
            json.dump({"enabled": True, "products": {PID: {"board_id": BOARD, "slots": 10}}}, f)
        raid.CONFIG_PATH = self.tmpcfg
        raid.reload_config()
        self.db = FakeDB()
        self.conn = make_conn()
        bind(self.db, self.conn)

    def tearDown(self):
        raid.CONFIG_PATH = self.cfg_path
        raid.reload_config()

    def order(self, poid, option, name="김손님", phone="010-1111-2222"):
        po = {"productOrderId": poid, "productId": PID, "productOption": option,
              "productName": "피카츄 10구 토벌전", "quantity": 1, "expectedDeliveryMethod": "DELIVERY"}
        order = {"orderId": "O" + poid, "ordererName": name, "ordererTel": phone}
        return po, order

    # 1) 옵션 '3번' → 3번 점유 + 코드 문자
    def test_order_sells_slot_and_sends_code(self):
        po, od = self.order("P1", "3번")
        board, slot = raid.raid_target(po)
        self.assertEqual((board, slot), (BOARD, 3))
        self.assertTrue(raid.handle_order(self.conn, po, od, board, slot))
        self.assertEqual(self.db.tickets[3]["status"], "sold")
        self.assertEqual(self.db.tickets[3]["buyer_phone"], "01011112222")
        self.assertEqual(len(self.db.codes), 1)
        code = list(self.db.codes)[0]
        self.assertEqual(self.db.codes[code]["slot_n"], 3)
        self.assertEqual(self.db.codes[code]["board_id"], BOARD)
        self.assertEqual(len(self.db.sms), 1)
        self.assertIn(code, self.db.sms[0]["text"])
        self.assertIn("3번", self.db.sms[0]["text"])
        # 같은 주문번호로 다시 처리되지 않도록 기록
        self.assertEqual(raid._HOST["processed_row"](self.conn, "P1")[1], 3)

    # 2) 옵션 표기 변형
    def test_option_variants(self):
        self.assertEqual(raid.slot_from_text("7번"), 7)
        self.assertEqual(raid.slot_from_text("RAID-10"), 10)
        self.assertEqual(raid.slot_from_text("02"), None)   # '번'도 RAID도 없으면 모름
        self.assertEqual(raid.slot_from_text(None, "9 번"), 9)

    # 3) 이미 팔린 번호 → 실패 기록, 문자 없음
    def test_taken_slot(self):
        self.db.tickets[5].update(status="sold", buyer_id="u-x", buyer_name="먼저산사람")
        po, od = self.order("P2", "5번")
        self.assertTrue(raid.handle_order(self.conn, po, od, BOARD, 5))
        self.assertEqual(len(self.db.sms), 0)
        self.assertEqual(raid._HOST["processed_status"](self.conn, "P2"), "RAID_FAIL")

    # 4) 완판 → 5분 오픈 시각 + 알림 1통/1인(중복 구매 1통)
    def test_soldout_notify_dedup(self):
        for n in range(1, 11):
            po, od = self.order(f"P{n}", f"{n}번", name=f"손님{n}", phone=f"0100000{n:04d}")
            raid.handle_order(self.conn, po, od, BOARD, n)
        self.assertIsNotNone(self.db.board["raid_reveal_at"])
        keep = self.db.sms[:]
        self.db.sms.clear()
        # 같은 사람이 2구를 산 경우 → 그 사람은 문자 1통
        self.db.tickets[1].update(buyer_phone="01000000001", buyer_id="u-same")
        self.db.tickets[2].update(buyer_phone="01000000001", buyer_id="u-same")
        sent = raid.notify_soldout()
        self.assertEqual(sent, 1)
        uid_buyers = [b for b in self.db.buyers() if not str(b).startswith("p:")]
        self.assertEqual(len(self.db.notes), len(uid_buyers))
        tos = [s["to"] for s in self.db.sms]
        self.assertEqual(len(tos), len(set(tos)))
        self.assertEqual(len(tos), len(self.db.buyers()))
        self.assertIn("오픈 예정", self.db.sms[0]["text"])
        self.assertTrue(self.db.sms[0]["lms"])
        # 두 번째 주기에는 다시 보내지 않는다
        self.db.sms.clear()
        self.assertEqual(raid.notify_soldout(), 0)
        self.assertEqual(self.db.sms, [])
        del keep

    # 5) 취소: 오픈 전 원복 / 오픈 후 차단
    def test_cancel_before_and_after_open(self):
        po, od = self.order("P9", "9번")
        raid.handle_order(self.conn, po, od, BOARD, 9)
        self.db.changes = [{"productOrderId": "P9", "productOrderStatus": "CANCEL_DONE"}]
        self.assertEqual(raid.handle_cancels(self.conn, "tok"), 1)
        self.assertEqual(self.db.tickets[9]["status"], "available")
        self.assertIsNone(self.db.board["raid_reveal_at"])
        self.assertEqual(raid._HOST["processed_status"](self.conn, "P9"), "RAID_CANCEL")

        # 오픈 후 취소 → 차단
        po2, od2 = self.order("P10", "10번")
        raid.handle_order(self.conn, po2, od2, BOARD, 10)
        self.db.board["raid_reveal_at"] = (datetime.now(timezone.utc) - timedelta(seconds=1)).isoformat()
        self.db.changes = [{"productOrderId": "P10", "productOrderStatus": "CANCEL_DONE"}]
        raid.handle_cancels(self.conn, "tok")
        self.assertEqual(self.db.tickets[10]["status"], "sold")   # 번호 유지(차단)

    # 6) SQL 미적용 DB — 워커가 죽지 않고 문자도 안 나간다
    def test_without_migration(self):
        self.db.applied = False
        po, od = self.order("P3", "3번")
        self.assertTrue(raid.handle_order(self.conn, po, od, BOARD, 3))
        self.assertEqual(len(self.db.sms), 0)
        self.assertEqual(raid._HOST["processed_status"](self.conn, "P3"), "RAID_FAIL")

    # 7) 전원 준비완료 → 워커가 오픈 시각 앞당김
    def test_early_open_watch(self):
        for n in (1, 2):
            po, od = self.order(f"E{n}", f"{n}번", phone="01011112222")
            raid.handle_order(self.conn, po, od, BOARD, n)
        self.db.board["raid_reveal_at"] = (datetime.now(timezone.utc) + timedelta(minutes=5)).isoformat()
        self.db.ready = {"u-01011112222"}
        self.assertEqual(raid.early_open_watch(), 1)
        self.assertIsNotNone(self.db.board.get("raid_early_open_at"))

    # 8) 휴대폰 자동 매칭 → '계정에 바로 등록' 문자 + 교환코드 사용 완료
    def test_auto_matched_order(self):
        po, od = self.order("A1", "4번", phone="010-1111-2222")
        self.assertTrue(raid.handle_order(self.conn, po, od, BOARD, 4))
        self.assertEqual(self.db.tickets[4]["buyer_id"], "u-01011112222")
        self.assertEqual(len(self.db.draws), 1)
        text = self.db.sms[0]["text"]
        self.assertIn("바로 등록됐어요", text)
        self.assertIn("오픈 준비완료", text)
        self.assertNotIn("코드를 넣으면", text)
        code = list(self.db.codes)[0]
        self.assertIn(code, text)                       # 문의용 코드는 남긴다
        self.assertIsNotNone(self.db.codes[code]["used_at"])
        self.assertEqual(self.db.codes[code]["used_by"], "u-01011112222")
        self.assertEqual(self.db.codes[code]["used_n"], 1)
        self.assertIn("자동매칭", self.db.codes[code]["note"])
        self.assertEqual(raid._HOST["processed_status"](self.conn, "A1"), "RAID")

    # 9) 가입 회원 없는 번호 → 예전 코드 안내 문자 그대로 + 코드 소진 안 함
    def test_unmatched_order_keeps_code_sms(self):
        po, od = self.order("A2", "5번", phone="010-5555-6666")
        raid.handle_order(self.conn, po, od, BOARD, 5)
        text = self.db.sms[0]["text"]
        self.assertIn("홈페이지에서 코드를 넣으면", text)
        self.assertNotIn("바로 등록됐어요", text)
        code = list(self.db.codes)[0]
        self.assertIsNone(self.db.codes[code]["used_at"])
        self.assertEqual(self.db.draws, [])

    # 10) 번호 중복(2명) → 자동 매칭 생략, 코드 안내 그대로(오매칭 없음)
    def test_duplicate_phone_skips_auto_match(self):
        self.db.dup_phone = True
        po, od = self.order("A3", "6번", phone="010-3333-4444")
        raid.handle_order(self.conn, po, od, BOARD, 6)
        self.assertIsNone(self.db.tickets[6]["buyer_id"])
        self.assertEqual(self.db.draws, [])
        self.assertIn("홈페이지에서 코드를 넣으면", self.db.sms[0]["text"])
        code = list(self.db.codes)[0]
        self.assertIsNone(self.db.codes[code]["used_at"])

    # 11) 코드 소진 표시가 실패해도 주문 처리·문자는 그대로(중복 지급은 SQL 이 막는다)
    def test_consume_failure_does_not_break_order(self):
        self.db.code_patch_fail = True
        po, od = self.order("A4", "7번", phone="010-1111-2222")
        self.assertTrue(raid.handle_order(self.conn, po, od, BOARD, 7))
        self.assertEqual(raid._HOST["processed_status"](self.conn, "A4"), "RAID")
        self.assertIn("바로 등록됐어요", self.db.sms[0]["text"])
        code = list(self.db.codes)[0]
        self.assertIsNone(self.db.codes[code]["used_at"])

    # 12) SQL 미적용(구버전 응답) — auto_matched 키가 없어도 예전 문자 그대로
    def test_old_sql_response_keeps_code_sms(self):
        orig = self.db.rpc

        def rpc_old(name, body):
            st, data = orig(name, body)
            if isinstance(data, dict):
                for k in ("auto_matched", "matched_user_id", "auto_match", "draw_created"):
                    data.pop(k, None)
            return st, data

        raid.bind(rpc=rpc_old, log=lambda m: None,
                  sb_get=self.db.get, sb_patch=self.db.patch, sb_post=self.db.post,
                  sms=lambda phone, text, lms=False: self.db.sms.append({"to": phone, "text": text, "lms": lms}) or True,
                  is_optout=lambda p: False,
                  mark_processed=lambda *a, **k: None,
                  create_code=lambda *a, **k: "KJ-OLD-0001",
                  dispatch_after=lambda *a, **k: True,
                  board_title=lambda bid: self.db.board["title"],
                  processed_row=lambda c, p: None, processed_status=lambda c, p: None,
                  is_processed=lambda c, p: False, buyer_phone=lambda uid: "01011112222",
                  recent_changes=lambda t, m: [])
        po, od = self.order("A5", "8번", phone="010-1111-2222")
        raid.handle_order(self.conn, po, od, BOARD, 8)
        self.assertIn("홈페이지에서 코드를 넣으면", self.db.sms[0]["text"])
        bind(self.db, self.conn)


if __name__ == "__main__":
    unittest.main(verbosity=2)
