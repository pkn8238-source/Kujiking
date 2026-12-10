#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
⚔️ 쿠지킹 10구 토벌전 — 네이버 스마트스토어 연동 + 완판 알림 + 오픈 관리
=====================================================================
가비아 워커(kujiking_worker.py)에 붙여 쓰는 모듈.

■ 하는 일
 1) 스토어 주문 → 그 번호 점유
    · 옵션 `3번`(또는 옵션관리코드 `RAID-3`) 주문이 들어오면 RPC `kj_raid_sell_slot` 로
      토벌전 판의 3번을 판매완료 처리하고, `slot_n=3` 이 담긴 교환코드를 문자로 보낸다.
    · 주문자 휴대폰이 회원 계정(profiles.phone)과 **정확히 1명** 일치하면 RPC 가 그 회원에게
      번호를 바로 붙인다(auto_matched·matched_user_id). 그때 워커는 방금 만든 교환코드를
      '사용 완료'로 표시하고 "계정에 바로 등록됐어요 · [오픈 준비완료]만" 문자를 보낸다.
      일치 회원이 없거나 번호가 중복이면 예전처럼 교환코드 안내 문자 그대로(오매칭 없음).
    · 상품 ID → 판 매핑은 `raid_products.json` 한 파일에서만 고친다(실전 상품 ID 등록용).
 2) 완판 알림 (한 번만)
    · 완판으로 `boards.raid_reveal_at`(오픈 예정 시각)이 박히면, 구매자 **고유 인원**에게
      쪽지 + LMS 1통씩. 문구에 오픈 예정 시각(HH시 MM분)과 '오픈 준비완료' 안내 링크.
 3) 전원 준비완료 안전장치
    · 손님이 마지막 한 명까지 준비완료를 누르면 `raid_ready_mark` 가 즉시 오픈하지만,
      워커도 30초마다 확인해 놓친 경우 오픈 시각을 앞당긴다.
 4) 취소/환불
    · 오픈 전(완판 전 + 5분 대기 중): 번호 재판매 가능 원복 + 코드 무효 + 타이머·준비완료 초기화
    · 오픈 후: 환불 불가 원칙 → 번호/코드 사용 차단만
    · 판정은 DB 함수 `kj_raid_cancel_slot` 이 한다(워커는 판단하지 않는다).

■ 안전장치
 · SQL(마이그레이션)이 아직 적용되지 않은 DB에서는 RPC가 404/400 으로 실패한다 →
   로그만 남기고 **일반 주문 처리는 그대로** 계속한다(워커가 멈추지 않는다).
 · 같은 주문을 두 번 처리하지 않는다(processed_orders.product_order_id PK + slot_n 컬럼).
 · 문자는 수신거부(sms_optout) 번호를 건너뛴다.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

KST = timezone(timedelta(hours=9))
HERE = os.path.dirname(os.path.abspath(__file__))
CONFIG_PATH = os.path.join(HERE, "raid_products.json")
SITE = "https://kujiking.co.kr"
NOTE_TITLE = "[⚔️ 토벌전] 오픈 안내"
SENDER_LABEL = "쿠지킹 운영자"
SMS_GAP = 0.25

CANCEL_STATUSES = {"CANCEL_DONE", "RETURN_DONE"}
CANCEL_PENDING = {"CANCEL_REQUEST", "RETURN_REQUEST"}
_CFG_CACHE = {"at": 0, "cfg": None}


# ────────────────────────── 설정 ──────────────────────────
def config():
    """raid_products.json — 60초 캐시. 파일이 없으면 빈 설정(토벌전 연동 꺼짐)."""
    now = time.time()
    if _CFG_CACHE["cfg"] is not None and now - _CFG_CACHE["at"] < 60:
        return _CFG_CACHE["cfg"]
    cfg = {"products": {}, "enabled": True}
    try:
        with open(CONFIG_PATH, encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, dict):
            cfg["products"] = data.get("products") or {}
            cfg["enabled"] = bool(data.get("enabled", True))
    except FileNotFoundError:
        pass
    except Exception as e:  # noqa: BLE001
        log(f"raid_products.json 읽기 실패: {e!r}")
    _CFG_CACHE["cfg"] = cfg
    _CFG_CACHE["at"] = now
    return cfg


def reload_config():
    _CFG_CACHE["cfg"] = None
    return config()


def slot_from_text(*values):
    """옵션명/옵션관리코드에서 번호(1~99)를 뽑는다. '3번' '03' 'RAID-3' 모두 인정."""
    for v in values:
        s = str(v or "").strip()
        if not s:
            continue
        m = re.search(r"RAID[-_ ]?(\d{1,2})", s, re.I)
        if m:
            return int(m.group(1))
        m = re.search(r"(\d{1,2})\s*번", s)
        if m:
            return int(m.group(1))
    return None


def raid_target(po):
    """상품주문 → (board_id, slot_n). 토벌전 상품이 아니면 (None, None)."""
    cfg = config()
    if not cfg.get("enabled"):
        return None, None
    pid = str(po.get("productId") or "").strip()
    entry = (cfg.get("products") or {}).get(pid)
    if not entry:
        return None, None
    board_id = entry.get("board_id") if isinstance(entry, dict) else str(entry)
    slot = slot_from_text(po.get("productOption"), po.get("optionManageCode"))
    if slot is None and isinstance(entry, dict):
        slot = slot_from_text(entry.get("default_slot"))
    return board_id, slot


# ────────────────────────── 워커 연결 ──────────────────────────
_HOST = {}


def bind(**kw):
    """워커의 함수/로그를 꽂는다 (kujiking_worker.py 에서 한 번 호출).
    sb_get : (status, data)          GET /rest/v1/...
    sb_patch: (status, data)         PATCH (Prefer: return=representation)
    sb_post: (status, data)          POST
    rpc    : (status, data)          POST /rest/v1/rpc/<name>
    sms    : (ok, msg) -> bool       문자 발송
    log    : (msg) -> None
    """
    _HOST.update(kw)


def log(msg):
    fn = _HOST.get("log")
    if fn:
        fn(str(msg))
    else:
        print("[raid] " + str(msg), flush=True)


def _q(v):
    return urllib.parse.quote(str(v), safe="")


def _env(name, default=""):
    if name == "url":
        return (os.environ.get("SUPABASE_URL") or os.environ.get("SUPA_URL") or "").rstrip("/")
    if name == "key":
        return os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or os.environ.get("SUPA_SVC") or ""
    return default


def _raw(method, path, body=None, prefer=None):
    url = _env("url") + path
    data = None if body is None else json.dumps(body, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(url, data=data, method=method)
    k = _env("key")
    req.add_header("apikey", k)
    req.add_header("Authorization", "Bearer " + k)
    req.add_header("Content-Type", "application/json")
    if prefer:
        req.add_header("Prefer", prefer)
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            raw = r.read().decode("utf-8", "replace")
            return r.status, (json.loads(raw) if raw.strip() else None)
    except Exception as e:  # noqa: BLE001
        body_text = getattr(e, "read", lambda: b"")()
        try:
            body_text = body_text.decode("utf-8", "replace")
        except Exception:  # noqa: BLE001
            body_text = repr(body_text)
        return 0, {"error": repr(e), "body": body_text[:400]}


def _get(path):
    fn = _HOST.get("sb_get")
    if fn:
        return fn(path)
    return _raw("GET", path)


def _patch(path, body):
    fn = _HOST.get("sb_patch")
    if fn:
        return fn(path, body)
    return _raw("PATCH", path, body, prefer="return=representation")


def _post(path, body):
    fn = _HOST.get("sb_post")
    if fn:
        return fn(path, body)
    return _raw("POST", path, body, prefer="return=minimal")


def rpc(name, body):
    fn = _HOST.get("rpc")
    if fn:
        return fn(name, body)
    return _raw("POST", "/rest/v1/rpc/" + name, body)


# ────────────────────────── 문자(LMS) ──────────────────────────
def _sms_bytes(text):
    return len(text.encode("euc-kr", "replace"))


def send_text(to_phone, text):
    """90바이트 넘으면 LMS 로 보낸다. 수신거부 번호는 호출 전에 거른다."""
    phone = "".join(ch for ch in str(to_phone or "") if ch.isdigit())
    if not phone:
        return False
    optout = _HOST.get("is_optout")
    if optout:
        try:
            if optout(phone):
                log(f"SKIPPED_OPTOUT {phone}")
                return False
        except Exception:  # noqa: BLE001
            pass
    fn = _HOST.get("sms")
    if fn:
        try:
            return bool(fn(phone, text, _sms_bytes(text) > 90))
        except TypeError:
            return bool(fn(phone, text))
        except Exception as e:  # noqa: BLE001
            log(f"문자 실패 {phone}: {e!r}")
            return False
    return False


# ────────────────────────── 1) 주문 → 번호 점유 ──────────────────────────
def sms_code_text(board_title, n, code):
    return (
        f"[쿠지킹] ⚔️ {str(board_title or '10구 토벌전')[:18]} {n}번 구매완료\n"
        f"교환코드: {code}\n"
        f"홈페이지에서 코드를 넣으면 내 번호가 등록됩니다.\n"
        f"{SITE}/#/board/"
    )


def sms_code_text_for(n, code, board_id):
    """자동 매칭 안 된 주문 — 예전 그대로 교환코드를 안내한다."""
    return (
        f"[쿠지킹] ⚔️ 10구 토벌전 {n}번 구매완료\n"
        f"교환코드: {code}\n"
        f"홈페이지에서 코드를 넣으면 내 번호로 등록됩니다.\n"
        f"{SITE}/?board={board_id}"
    )


def sms_auto_text(n, code, board_id):
    """휴대폰 번호가 회원 계정과 바로 매칭된 주문 — 코드 입력 없이 [오픈 준비완료]만."""
    return (
        f"[쿠지킹] ⚔️ 10구 토벌전 {n}번 구매완료\n"
        f"주문하신 번호가 회원님 계정에 바로 등록됐어요!\n"
        f"로그인 후 판 화면에서 [오픈 준비완료]만 눌러 주세요.\n"
        f"{SITE}/?board={board_id}\n"
        f"교환코드(문의용): {code}"
    )


def consume_code(board_id, code, user_id):
    """자동 매칭된 주문의 교환코드를 '사용 완료'로 표시한다(중복 입력·중복 지급 방지).

    SQL(kj_raid_sell_slot)은 주문 시점에 아직 없는 코드를 소진할 수 없어서,
    워커가 코드를 만든 직후 여기서 한 번 소진한다. 실패해도 주문·귀속은 이미 끝났으므로
    로그만 남기고 넘어간다(같은 사람이 코드를 넣어도 중복 지급되지 않는다).
    """
    if not code or not user_id:
        return False
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S+00:00")
    path = ("/rest/v1/exchange_codes?code=eq." + _q(code)
            + "&board_id=eq." + _q(board_id)
            + "&used_at=is.null")
    st, rows = _patch(path, {"used_at": now_iso, "used_by": user_id, "used_n": 1})
    ok_used = st in (200, 204) and isinstance(rows, list) and len(rows) == 1
    if not ok_used:
        log(f"자동매칭 코드 소진 실패 {code}: {st} {str(rows)[:160]}")
    return ok_used


def sell_slot(conn, board_id, n, buyer_name, phone, order_no, product_order_id):
    """RPC kj_raid_sell_slot — 성공하면 {'ok':True,...}

    응답에 auto_matched/matched_user_id 가 있으면 SQL 이 그 회원에게 번호를 바로 붙인 것이다.
    """
    st, data = rpc("kj_raid_sell_slot", {
        "p_board_id": board_id,
        "p_n": int(n),
        "p_name": buyer_name or "",
        "p_phone": phone or "",
        "p_order_no": str(order_no or product_order_id or ""),
    })
    if st not in (200, 201):
        return {"ok": False, "reason": f"rpc_{st}", "detail": data}
    if isinstance(data, list) and data:
        data = data[0]
    return data or {"ok": False, "reason": "empty"}


def handle_order(conn, po, order, board_id, n):
    """토벌전 상품 주문 1건 처리. 처리했으면 True(일반 코드 발급 경로로 넘기지 않는다)."""
    poid = po.get("productOrderId")
    oid = order.get("orderId", "")
    buyer = order.get("ordererName", "")
    phone = order.get("ordererTel") or (po.get("shippingAddress") or {}).get("tel1") or ""

    if n is None:
        log(f"RAID 주문 {poid}: 옵션에서 번호를 읽지 못했습니다 "
            f"(productOption={po.get('productOption')!r}, optionManageCode={po.get('optionManageCode')!r}) — 처리 보류")
        return False

    # 이미 다른 주문이 가져간 번호인지 먼저 확인 (RPC 가 판정)
    res = sell_slot(conn, board_id, n, buyer, phone, oid, poid)
    if not res.get("ok"):
        reason = res.get("reason")
        log(f"RAID 주문 {poid}: {n}번 점유 실패 ({reason}) {json.dumps(res, ensure_ascii=False)[:200]}")
        _HOST["mark_processed"](conn, poid, oid, buyer, phone, board_id, 1, "", "RAID_FAIL")
        return True

    auto_uid = res.get("matched_user_id") if res.get("auto_matched") else None
    note = f"네이버 {oid or poid} · {n}번" + (" · 자동매칭" if auto_uid else "")
    code = _HOST["create_code"](board_id, 1, 0, slot_n=n, note=note)
    if auto_uid:
        consume_code(board_id, code, auto_uid)
    _HOST["mark_processed"](conn, poid, oid, buyer, phone, board_id, 1, code, "RAID", slot_n=n)

    title = _HOST.get("board_title")(board_id) if _HOST.get("board_title") else ""
    text = (sms_auto_text(n, code, board_id) if auto_uid
            else sms_code_text_for(n, code, board_id))
    if phone:
        send_text(phone, text)
    _HOST["dispatch_after"](conn, poid, po.get("expectedDeliveryMethod"), code)
    log(f"RAID 주문 {poid}: {n}번 점유 완료 · 코드 {code} · 남은 {res.get('remaining')} · "
        f"완판={res.get('sold_out')} · 자동매칭="
        f"{('O ' + str(auto_uid)[:8]) if auto_uid else (res.get('auto_match') or 'X')}")
    return True


# ────────────────────────── 2) 완판 알림 ──────────────────────────
def _board_link(board_id):
    return f"{SITE}/?board={board_id}"


def _kst_hhmm(iso):
    try:
        when = datetime.fromisoformat(str(iso).replace("Z", "+00:00")).astimezone(KST)
        return when.strftime("%H시 %M분"), when
    except Exception:  # noqa: BLE001
        return "", None


def _open_line(board):
    """오픈 예정 문구 — 전원 준비완료로 이미 열렸거나 곧 열리면 '지금 오픈'."""
    hhmm, when = _kst_hhmm(board.get("raid_reveal_at"))
    if when is None:
        return "오픈 예정: 곧"
    left = (when - datetime.now(KST)).total_seconds()
    if left <= 60:
        return "지금 오픈합니다!"
    mins = max(1, round(left / 60))
    return f"오픈 예정: {hhmm} ({mins}분 뒤)"


def soldout_sms(board):
    n = board.get("ticket_count") or 0
    return (
        f"[쿠지킹] ⚔️ {n}구 토벌전 완판!\n"
        f"{_open_line(board)}\n"
        f"받으신 코드를 넣고 [오픈 준비완료]를 누르면 전원 완료 시 바로 오픈!\n"
        f"{_board_link(board.get('id'))}"
    )


def soldout_note(board):
    n = board.get("ticket_count") or 0
    return "\n".join([
        "안녕하세요, 쿠지킹입니다 👑",
        "",
        f"{n}구 토벌전이 완판되었습니다!",
        _open_line(board),
        "",
        "판 화면에서 받으신 교환코드를 넣으면 내 번호가 등록되고,",
        "그 화면의 [오픈 준비완료]를 누르면 구매자 전원 완료 시 5분을 기다리지 않고 바로 오픈됩니다.",
        "",
        f"• 판 화면: {_board_link(board.get('id'))}",
        "• 결과는 오픈 순간 카드 연출과 함께 한 번에 공개됩니다.",
        "",
        "기다려 주셔서 감사합니다!",
    ])


def _buyers(board_id):
    """고유 구매자 — 계정 또는 휴대폰 1개 = 1명. (쪽지·문자 1통씩)"""
    st, rows = _get("/rest/v1/tickets?select=buyer_id,buyer_phone&board_id=eq."
                    + _q(board_id) + "&status=eq.sold")
    if st != 200 or not isinstance(rows, list):
        return []
    seen, out = set(), []
    for r in rows:
        uid = (r or {}).get("buyer_id")
        phone = re.sub(r"\D", "", str((r or {}).get("buyer_phone") or ""))
        key = uid or ("p:" + phone if phone else None)
        if not key or key in seen:
            continue
        seen.add(key)
        out.append({"uid": uid, "phone": phone})
    return out


def _claim_notify(board_id):
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S+00:00")
    st, rows = _patch(
        "/rest/v1/boards?id=eq." + _q(board_id) + "&raid_notified_at=is.null",
        {"raid_notified_at": now_iso},
    )
    return st in (200, 204) and isinstance(rows, list) and len(rows) == 1


def _unclaim(board_id):
    _patch("/rest/v1/boards?id=eq." + _q(board_id), {"raid_notified_at": None})


def notify_soldout(dry_run=False):
    """완판 + 오픈 시각이 박혔는데 아직 알림 전인 판 → 구매자 고유 인원에게 1통씩."""
    st, boards = _get("/rest/v1/boards?select=id,title,ticket_count,raid_reveal_at,raid_reveal_seconds"
                      "&board_mode=eq.raid&raid_reveal_at=not.is.null&raid_notified_at=is.null"
                      "&order=raid_reveal_at.asc&limit=3")
    if st != 200 or not isinstance(boards, list) or not boards:
        return 0
    sent = 0
    for board in boards:
        bid = board.get("id")
        buyers = _buyers(bid)
        if not buyers:
            log(f"완판 알림: 구매자 0명 — 건너뜀 {bid}")
            continue
        if dry_run:
            log(f"[dry-run] 완판 알림 {bid} · 대상 {len(buyers)}명 · {soldout_sms(board)}")
            sent += 1
            continue
        if not _claim_notify(bid):
            continue
        note = soldout_note(board)
        text = soldout_sms(board)
        notes_ok, fails = 0, 0
        for b in buyers:
            if not b["uid"]:
                continue
            body = [{"user_id": b["uid"], "title": NOTE_TITLE, "body": note, "sender_label": SENDER_LABEL}]
            s2, _ = _post("/rest/v1/member_notes", body)
            if s2 in (200, 201, 204):
                notes_ok += 1
            else:
                fails += 1
        if fails:
            log(f"완판 알림: 쪽지 {fails}건 실패 — 다음 주기에 재시도 {bid}")
            _unclaim(bid)
            continue
        sms_ok = 0
        for b in buyers:
            phone = b["phone"] or (_HOST.get("buyer_phone") and _HOST["buyer_phone"](b["uid"]) or "")
            if not phone:
                continue
            if send_text(phone, text):
                sms_ok += 1
            time.sleep(SMS_GAP)
        log(f"완판 알림 완료 {bid}: 쪽지 {notes_ok} · 문자 {sms_ok}/{len(buyers)}")
        sent += 1
    return sent


# ────────────────────────── 3) 전원 준비완료 안전장치 ──────────────────────────
def early_open_watch():
    """전원 준비완료인데 아직 오픈 전이면 오픈 시각을 당긴다(함수가 놓친 경우 대비)."""
    now = datetime.now(timezone.utc)
    st, boards = _get("/rest/v1/boards?select=id,raid_reveal_at"
                      "&board_mode=eq.raid&status=neq.closed&raid_reveal_at=not.is.null&limit=20")
    if st != 200 or not isinstance(boards, list):
        return 0
    fixed = 0
    for b in boards:
        try:
            at = datetime.fromisoformat(str(b.get("raid_reveal_at")).replace("Z", "+00:00"))
        except Exception:  # noqa: BLE001
            continue
        if at <= now:
            continue
        st2, state = rpc("raid_ready_state", {"p_board_id": b["id"]})
        if st2 != 200 or not isinstance(state, dict):
            continue
        total, ready = int(state.get("total") or 0), int(state.get("ready") or 0)
        if total > 0 and ready >= total:
            _patch("/rest/v1/boards?id=eq." + _q(b["id"]),
                   {"raid_reveal_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S+00:00"),
                    "raid_early_open_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S+00:00")})
            log(f"전원 준비완료({ready}/{total}) — 즉시 오픈 {b['id']}")
            fixed += 1
    return fixed


# ────────────────────────── 4) 취소/환불 ──────────────────────────
def cancel_slot(conn, product_order_id, order_id, reason, status):
    """처리된 토벌전 주문의 취소 → DB 함수가 오픈 전/후를 판정한다."""
    row = _HOST["processed_row"](conn, product_order_id)
    if not row:
        return False
    board_id, slot_n, code = row
    if not board_id or not slot_n:
        return False
    st, data = rpc("kj_raid_cancel_slot", {
        "p_board_id": board_id,
        "p_n": int(slot_n),
        "p_code": code or "",
        "p_reason": f"네이버 {status} {order_id or product_order_id}".strip(),
    })
    if st not in (200, 201):
        log(f"RAID 취소 실패 {product_order_id}: rpc_{st} {str(data)[:200]}")
        return False
    if isinstance(data, list) and data:
        data = data[0]
    if data.get("blocked"):
        log(f"RAID 취소 {product_order_id}: 오픈 후 — 번호/코드 차단 ({slot_n}번)")
    elif data.get("reopened"):
        log(f"RAID 취소 {product_order_id}: 오픈 전 — {slot_n}번 원복(남은 {data.get('remaining')})")
    _HOST["mark_processed"](conn, product_order_id, order_id, "", "", board_id, 1, code or "",
                            "RAID_CANCEL", slot_n=slot_n)
    return True


def handle_cancels(conn, token):
    """최근 2시간 변경분에서 취소를 찾는다(토벌전 주문만)."""
    fn = _HOST.get("recent_changes")
    if not fn:
        return 0
    try:
        changes = fn(token, 120)
    except Exception as e:  # noqa: BLE001
        log(f"취소 감지: 주문 조회 실패 {e!r}")
        return 0
    done = 0
    for c in changes or []:
        status = c.get("productOrderStatus")
        poid = c.get("productOrderId")
        if status not in CANCEL_STATUSES and status not in CANCEL_PENDING:
            continue
        if not _HOST["is_processed"](conn, poid):
            # 결제 전 취소(아직 우리가 처리 안 한 주문) — 할 일 없음
            continue
        row = _HOST["processed_row"](conn, poid)
        if not row or not row[1]:
            continue
        if _HOST["processed_status"](conn, poid) == "RAID_CANCEL":
            continue
        if status in CANCEL_PENDING:
            log(f"RAID 취소요청 감지 {poid} ({status}) — 확정되면 원복합니다")
            continue
        if cancel_slot(conn, poid, "", "", status):
            done += 1
    if done:
        log(f"RAID 취소 처리 {done}건")
    return done


# ────────────────────────── 주기 실행 ──────────────────────────
def tick(conn, token=None, dry_run=False):
    """워커 메인 루프에서 30초마다 호출. 어떤 예외도 밖으로 던지지 않는다."""
    stats = {"notify": 0, "early": 0, "cancel": 0}
    try:
        stats["notify"] = notify_soldout(dry_run=dry_run)
    except Exception as e:  # noqa: BLE001
        log(f"완판 알림 오류: {e!r}")
    try:
        stats["early"] = early_open_watch()
    except Exception as e:  # noqa: BLE001
        log(f"즉시 오픈 감시 오류: {e!r}")
    if token and not dry_run:
        try:
            stats["cancel"] = handle_cancels(conn, token)
        except Exception as e:  # noqa: BLE001
            log(f"취소 처리 오류: {e!r}")
    return stats


def _load_dotenv(path=None):
    """단독 실행(워커 밖)일 때 .env 를 읽어 SUPABASE_URL/키를 채운다."""
    path = path or os.path.join(HERE, ".env")
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


if __name__ == "__main__":
    # 단독 확인용: python3 kujiking_raid.py --dry-run
    import sys
    _load_dotenv()
    cfg = config()
    print("토벌전 상품 매핑:", json.dumps(cfg.get("products"), ensure_ascii=False))
    print("알림 dry-run:", notify_soldout(dry_run="--dry-run" in sys.argv))
