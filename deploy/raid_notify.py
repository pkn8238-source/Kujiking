#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""⚔️ 쿠지킹 토벌전(레이드) 완판 알림 워커 — *초안*

완판되면 서버가 boards.raid_reveal_at 을 박습니다(supabase/raid_mode.sql).
이 모듈은 그 시각이 찍힌 판을 찾아 **구매자 전원에게 쪽지(member_notes) + 솔라피 문자**를
한 번만 보내고 boards.raid_notified_at 을 남깁니다.

■ 붙이는 곳 — 가비아 워커 `kujiking-auto-code` (api_server_live_*.py)
   1) 이 파일을 워커 폴더에 둔다 (api_server 와 같은 디렉터리)
   2) api_server_live_*.py 상단 import 근처에:

        import raid_notify

   3) sync_loop() 안, `n = sync_recent_payments()` 다음 줄에:

        try:
            raid_notify.poll_and_notify()
        except Exception:
            log("토벌전 알림 예외\\n" + traceback.format_exc())

   4) 워커 재시작(systemctl restart kjpay-api)

   · 기존 함수(sb_get/sb_patch/sb_post/solapi_send_sms/buyer_phone/log)를 그대로 쓰므로
     새 키·새 설정이 필요 없습니다. SUPA_SVC(서비스 키)는 워커에 이미 있습니다.
   · 서버를 건드리지 않고 동작만 확인하려면:
        python3 raid_notify.py --dry-run
     (판·구매자·문구만 조회해서 출력 — 쪽지/문자/DB 변경 없음)

■ 안전장치
   · raid_notified_at 이 이미 있으면 아무 것도 하지 않는다 (한 번만 발송)
   · 발송 전에 boards.raid_notified_at 을 먼저 '선점'해서, 워커가 두 개 떠 있어도
     한 번만 나간다. 발송 도중 실패하면 선점을 되돌려 다음 주기에 다시 시도한다.
   · 문자가 이미 있는 전화번호에만 나간다. 번호가 없으면 쪽지만 보낸다.
   · 한 주기에 최대 MAX_BOARDS_PER_TICK 판, 문자는 0.25초 간격(솔라피 초당 한도 보호).
"""
from __future__ import annotations

import json
import sys
import time
import urllib.parse
import urllib.request

VERSION = "raid-notify-0.1-draft"
MAX_BOARDS_PER_TICK = 3
SMS_GAP_SECONDS = 0.25
SITE = "https://kujiking.co.kr"
SENDER_LABEL = "쿠지킹 운영자"

_NOTE_TITLE = "[⚔️ 토벌전] 결과 공개 안내"


# ────────────────────────────── 워커 연결 ──────────────────────────────
_HOST = {}


def configure(**kw):
    """워커의 기존 함수를 그대로 꽂아 쓴다 (import 직후 한 번 호출해도 되고,
    비워 두면 이 모듈이 직접 env 로 접속한다)."""
    _HOST.update(kw)


def _env(name, default=None):
    import os
    v = _HOST.get(name)
    if v is not None:
        return v
    if name == "supabase_url":
        return os.environ.get("SUPA_URL") or os.environ.get("SUPABASE_URL") or ""
    if name == "service_key":
        return os.environ.get("SUPA_SVC") or os.environ.get("SUPABASE_SERVICE_KEY") or ""
    return default


def _log(msg):
    fn = _HOST.get("log")
    if fn:
        return fn(msg)
    print("[raid_notify] " + str(msg), flush=True)


def _q(v):
    return urllib.parse.quote(str(v), safe="")


def _raw_request(method, path, body=None, key=None, prefer=None):
    """워커 sb_get/sb_patch 가 없을 때 쓰는 최소 구현 (--dry-run·단독 실행용)."""
    url = _env("supabase_url").rstrip("/") + path
    data = None if body is None else json.dumps(body, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(url, data=data, method=method)
    k = key or _env("service_key")
    req.add_header("apikey", k)
    req.add_header("Authorization", "Bearer " + k)
    req.add_header("Content-Type", "application/json")
    if prefer:
        req.add_header("Prefer", prefer)
    try:
        with urllib.request.urlopen(req, timeout=12) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except Exception as e:  # noqa: BLE001
        return 0, repr(e)


def _as_json(raw):
    """워커의 http() 는 body 를 bytes 로 준다 — dict/list 로 바꿔 준다."""
    if raw is None:
        return None
    if isinstance(raw, (bytes, bytearray)):
        try:
            raw = raw.decode("utf-8", "replace")
        except Exception:  # noqa: BLE001
            return None
    if isinstance(raw, str):
        try:
            return json.loads(raw)
        except Exception:  # noqa: BLE001
            return None
    return raw


def _unpack(res):
    """워커 함수는 (status, headers, body) 3-튜플, 테스트 대역은 (status, data) 2-튜플."""
    if isinstance(res, int):
        return res, None
    if not isinstance(res, tuple):
        return 0, None
    if len(res) >= 3:
        return res[0], _as_json(res[2])
    return res[0], res[1]


def _get(path):
    fn = _HOST.get("sb_admin_get")
    if fn:
        return _unpack(fn(path))
    st, raw = _raw_request("GET", path)
    return st, _as_json(raw)


def _patch(path, body):
    fn = _HOST.get("sb_patch")
    if fn:
        return _unpack(fn(path, body, prefer="return=representation"))
    st, raw = _raw_request("PATCH", path, body, prefer="return=representation")
    return st, _as_json(raw)


def _post(path, rows):
    fn = _HOST.get("sb_post")
    if fn:
        st, _ = _unpack(fn(path, rows, prefer="return=minimal"))
        return st
    st, _ = _raw_request("POST", path, rows, prefer="return=minimal")
    return st


def _send_sms(phone, text):
    fn = _HOST.get("solapi_send_sms")
    if fn:
        try:
            ok, _ = fn(phone, text)
            return bool(ok)
        except Exception as e:  # noqa: BLE001
            _log("문자 예외 %s: %r" % (phone, e))
            return False
    return False      # 연결이 없으면 문자는 보내지 않는다 (쪽지만)


def _phone_of(uid):
    fn = _HOST.get("buyer_phone")
    if fn:
        try:
            return fn(uid) or ""
        except Exception:  # noqa: BLE001
            return ""
    st, rows = _get("/rest/v1/profiles?select=phone&id=eq." + _q(uid))
    if st == 200 and isinstance(rows, list) and rows:
        return "".join(ch for ch in str(rows[0].get("phone") or "") if ch.isdigit())
    return ""


# ────────────────────────────── 문구 ──────────────────────────────
def _board_link(board_id):
    return SITE + "/#/board/" + str(board_id)


def sms_text(board, revealed):
    title = (board.get("title") or "쿠지킹").strip()
    n = board.get("ticket_count") or 0
    if revealed:
        head = "⚔️ 토벌 완료! 결과가 공개되었습니다."
        tail = "홈페이지에서 지금 바로 확인하세요."
    else:
        head = "⚔️ 토벌 완료! 완판되었습니다."
        tail = "잠시 뒤 홈페이지에서 1~%s번 결과가 한 번에 공개됩니다." % (n or "")
    return ("[쿠지킹] %s\n%s\n%s\n%s" % (
        head, title[:30], tail, _board_link(board.get("id"))
    )).strip()


def note_body(board, revealed):
    title = (board.get("title") or "쿠지킹").strip()
    n = board.get("ticket_count") or 0
    lines = [
        "안녕하세요, 쿠지킹입니다 👑",
        "",
        "'%s' %s구 토벌전이 완판되었습니다." % (title, n),
        "",
    ]
    if revealed:
        lines += ["결과 공개가 시작되었어요. 홈페이지 판 화면에서 카드 셔플 연출과 함께",
                  "1~%s번 결과를 확인하실 수 있습니다." % n]
    else:
        lines += ["곧 홈페이지 판 화면에서 1~%s번 결과가 한 번에 공개됩니다." % n,
                  "카드 셔플 연출 뒤 한 장이 크게 열리고, 나머지가 차례로 뒤집혀요."]
    lines += [
        "",
        "• 결과 확인: %s" % _board_link(board.get("id")),
        "• 당첨 상품은 결과 공개 뒤 내 보관함에서 배송 신청할 수 있어요.",
        "",
        "기다려 주셔서 감사합니다!",
    ]
    return "\n".join(lines)


# ────────────────────────────── 본체 ──────────────────────────────
def _due_boards():
    path = ("/rest/v1/boards?select=id,title,ticket_count,raid_reveal_at,raid_reveal_seconds"
            "&board_mode=eq.raid&raid_reveal_at=not.is.null&raid_notified_at=is.null"
            "&order=raid_reveal_at.asc&limit=%d" % MAX_BOARDS_PER_TICK)
    st, rows = _get(path)
    if st != 200 or not isinstance(rows, list):
        _log("토벌전 판 조회 실패 http=%s" % st)
        return []
    return rows


def _buyers(board_id):
    st, rows = _get("/rest/v1/tickets?select=buyer_id&board_id=eq." + _q(board_id) + "&status=eq.sold")
    if st != 200 or not isinstance(rows, list):
        _log("구매자 조회 실패 board=%s http=%s" % (board_id, st))
        return []
    seen, out = set(), []
    for r in rows:
        uid = (r or {}).get("buyer_id")
        if uid and uid not in seen:
            seen.add(uid)
            out.append(uid)
    return out


def _claim(board_id):
    """raid_notified_at 을 먼저 선점한다 — 두 워커가 떠 있어도 한 번만 보내기 위해."""
    st, rows = _patch("/rest/v1/boards?id=eq." + _q(board_id) + "&raid_notified_at=is.null",
                      {"raid_notified_at": time.strftime("%Y-%m-%dT%H:%M:%S+00:00", time.gmtime())})
    return st in (200, 204) and isinstance(rows, list) and len(rows) == 1


def _unclaim(board_id):
    _patch("/rest/v1/boards?id=eq." + _q(board_id), {"raid_notified_at": None})


def _revealed(board):
    at = str(board.get("raid_reveal_at") or "")
    if not at:
        return False
    try:
        import datetime as _dt
        when = _dt.datetime.fromisoformat(at.replace("Z", "+00:00"))
        return _dt.datetime.now(_dt.timezone.utc) >= when
    except Exception:  # noqa: BLE001
        return False


def poll_and_notify(dry_run=False):
    """한 주기 — 완판 알림이 필요한 판을 찾아 쪽지+문자를 보낸다. 보낸 판 수를 돌려준다."""
    boards = _due_boards()
    if not boards:
        return 0
    sent_boards = 0
    for board in boards:
        bid = board.get("id")
        if not bid:
            continue
        revealed = _revealed(board)
        buyers = _buyers(bid)
        if not buyers:
            _log("구매자 0명 — 알림 건너뜀 board=%s" % bid)
            continue
        if dry_run:
            _log("[dry-run] %s | 구매자 %d명 | %s" % (bid, len(buyers), sms_text(board, revealed).replace("\n", " / ")))
            sent_boards += 1
            continue

        if not _claim(bid):
            _log("선점 실패(이미 처리됨) board=%s" % bid)
            continue

        notes, note_fail, sms_fail = 0, 0, 0
        try:
            for uid in buyers:
                rows = [{
                    "user_id": uid,
                    "title": _NOTE_TITLE,
                    "body": note_body(board, revealed),
                    "sender_label": SENDER_LABEL,
                }]
                if _post("/rest/v1/member_notes", rows) in (200, 201, 204):
                    notes += 1
                else:
                    note_fail += 1
            if note_fail:
                # 쪽지가 하나라도 안 들어갔으면 '발송 완료'로 남기지 않는다 — 다음 주기에 다시 시도
                _log("쪽지 저장 실패 %d/%d — 선점 되돌림 board=%s" % (note_fail, len(buyers), bid))
                _unclaim(bid)
                continue
            for uid in buyers:
                phone = _phone_of(uid)
                if not phone:
                    continue
                if not _send_sms(phone, sms_text(board, revealed)):
                    sms_fail += 1
                time.sleep(SMS_GAP_SECONDS)
        except Exception as e:  # noqa: BLE001
            _log("발송 예외 — 선점 되돌림 board=%s err=%r" % (bid, e))
            _unclaim(bid)
            continue

        _log("토벌전 알림 완료 board=%s 쪽지 %d/%d · 문자 실패 %d" % (bid, notes, len(buyers), sms_fail))
        sent_boards += 1
    return sent_boards


if __name__ == "__main__":
    dry = "--dry-run" in sys.argv
    print("%s — %s" % (VERSION, "dry-run" if dry else "실행"))
    n = poll_and_notify(dry_run=dry)
    print("처리한 판: %d" % n)
