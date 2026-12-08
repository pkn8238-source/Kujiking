#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""raid_notify.py 로컬 검증 — 가짜 백엔드로 완판 알림 1회 발송·중복 방지·실패 복구를 확인한다.
실행: python3 deploy/test_raid_notify.py   (실서버·실문자 없음)
"""
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raid_notify as R  # noqa: E402


class Fake:
    def __init__(self):
        self.boards = []
        self.tickets = []
        self.profiles = {}
        self.notes = []
        self.sms = []
        self.logs = []
        self.post_fail = False

    # 워커 함수 모양
    def log(self, msg):
        self.logs.append(str(msg))

    def sb_admin_get(self, path):
        if path.startswith("/rest/v1/boards?"):
            rows = [b for b in self.boards if b.get("raid_reveal_at") and b.get("raid_notified_at") is None]
            return 200, [{k: b[k] for k in ("id", "title", "ticket_count", "raid_reveal_at", "raid_reveal_seconds")} for b in rows]
        if path.startswith("/rest/v1/tickets?"):
            bid = path.split("board_id=eq.")[1].split("&")[0]
            bid = bid.replace("%2C", ",")
            return 200, [{"buyer_id": t["buyer_id"]} for t in self.tickets if t["board_id"] == bid and t["status"] == "sold"]
        return 200, []

    def sb_patch(self, path, body, prefer=None):
        if path.startswith("/rest/v1/boards?id=eq."):
            bid = path.split("id=eq.")[1].split("&")[0]
            cond_null = "raid_notified_at=is.null" in path
            hit = [b for b in self.boards if b["id"] == bid]
            if not hit:
                return 200, []
            b = hit[0]
            if cond_null and b.get("raid_notified_at") is not None:
                return 200, []
            b.update(body)
            return 200, [dict(b)]
        return 200, []

    def sb_post(self, path, body, prefer=None):
        if self.post_fail:
            return 500
        if path.startswith("/rest/v1/member_notes"):
            self.notes.extend(body)
            return 201
        return 201

    def solapi_send_sms(self, phone, text):
        self.sms.append((phone, text))
        return True, ""


def setup():
    f = Fake()
    R.configure(log=f.log, sb_admin_get=f.sb_admin_get, sb_patch=f.sb_patch, sb_post=f.sb_post,
                solapi_send_sms=f.solapi_send_sms, buyer_phone=lambda uid: f.profiles.get(uid, ""),
                service_key="x", supabase_url="http://localhost")
    f.boards = [{
        "id": "b-raid", "title": "[포켓몬] 10구 토벌전 · 오리파 레이드", "ticket_count": 10,
        "raid_reveal_at": time.strftime("%Y-%m-%dT%H:%M:%S+00:00", time.gmtime(time.time() + 120)),
        "raid_reveal_seconds": 180, "raid_notified_at": None,
    }]
    f.tickets = [{"board_id": "b-raid", "buyer_id": u, "status": "sold"} for u in ("u1", "u2", "u3")]
    f.tickets.append({"board_id": "b-raid", "buyer_id": "u1", "status": "sold"})   # 중복 구매자
    f.profiles = {"u1": "01011112222", "u2": "", "u3": "01033334444"}
    return f


def test_send_once():
    f = setup()
    n = R.poll_and_notify()
    assert n == 1, n
    assert len(f.notes) == 3, f.notes        # 구매자 3명(중복 제거)에게 쪽지
    assert len(f.sms) == 2, f.sms            # 번호가 있는 2명에게만 문자
    assert f.boards[0]["raid_notified_at"], "선점 시각이 남아야 한다"
    assert "토벌 완료" in f.sms[0][1] and "kujiking.co.kr/#/board/b-raid" in f.sms[0][1]
    print("PASS 1회 발송 — 쪽지 3 · 문자 2 · notified 기록")

    f2 = R.poll_and_notify()
    assert f2 == 0 and len(f.sms) == 2, "두 번째 주기에는 다시 보내지 않는다"
    print("PASS 중복 발송 없음")


def test_retry_after_failure():
    f = setup()
    f.post_fail = True
    R.poll_and_notify()     # 쪽지 insert 실패 → 선점 되돌림
    assert f.boards[0]["raid_notified_at"] is None, "실패하면 선점을 되돌려 다음 주기에 재시도"
    f.post_fail = False
    n = R.poll_and_notify()
    assert n == 1 and len(f.notes) == 3
    print("PASS 실패 후 재시도")


def test_dry_run():
    f = setup()
    n = R.poll_and_notify(dry_run=True)
    assert n == 1
    assert not f.notes and not f.sms and f.boards[0]["raid_notified_at"] is None
    print("PASS dry-run — 쓰기 없음")


def test_revealed_wording():
    f = setup()
    f.boards[0]["raid_reveal_at"] = time.strftime("%Y-%m-%dT%H:%M:%S+00:00", time.gmtime(time.time() - 60))
    R.poll_and_notify()
    assert "결과가 공개되었습니다" in f.sms[0][1], f.sms[0][1]
    print("PASS 공개 후 문구")


if __name__ == "__main__":
    test_send_once()
    test_retry_after_failure()
    test_dry_run()
    test_revealed_wording()
    print("all raid_notify tests passed")
