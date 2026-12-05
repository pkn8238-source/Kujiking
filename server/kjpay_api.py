#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
쿠지킹(KUJIKING) 카드결제 서버 검증 API
=====================================
· Supabase DB(pg_net) 아웃바운드가 죽어 있어서, 포트원 V2 결제 검증을 이 서버가 대신 한다.
· 프론트(https://kujiking.co.kr)는 결제 승인 뒤 이 API 로 paymentId 를 보내고,
  이 서버가 포트원 API 에 직접 물어 status=PAID · storeId · currency · 금액을 확인한 뒤에만
  쿠폰(뽑기권) 지급 / 배송 신청을 만든다.
· 비밀값(포트원 V2 시크릿, Supabase service 역할 키)은 이 프로세스의 환경변수(/etc/kjpay/env)에만 있다.
  브라우저·GitHub 에는 절대 나가지 않는다.

엔드포인트
  GET  /health                 → {"ok":true,"portone":true,...}
  POST /api/pay/issue-coupons  → 뽑기권 결제 검증 + 쿠폰 발급
  POST /api/pay/delivery       → 택배비(최대 4,000원) 결제 검증 + 배송 신청
  POST /api/pay/cancel         → (관리자) 포트원 결제 취소 + kj_payments='cancelled' + 미사용 쿠폰 회수
  POST /api/pay/webhook        → 포트원 V2 웹훅(취소) 수신 → 포트원 API 재확인 → 위와 같이 반영

보안
  · Authorization: Bearer <supabase access token> 필수 → /auth/v1/user 로 실제 user.id 확인
  · /api/pay/cancel 은 profiles.is_admin 확인(아니면 403)
  · 금액은 클라이언트 값을 쓰지 않고 DB(boards.price)로 다시 계산
  · kj_payments(payment_id PK) 로 재생(replay) 차단
  · 웹훅 본문은 믿지 않는다 — 포트원 GET /payments/{id} 로 실제 상태(CANCELLED)를 다시 확인한 뒤에만 반영
    (PORTONE_WEBHOOK_SECRET 이 있으면 Standard Webhooks 서명까지 검증)
  · CORS 는 kujiking.co.kr 만 허용

v1.1.2 (2026-12-05) — 결제 승인 후 재고 부족(not_enough) 시 포트원 전액 자동 취소 + 문자 안내

v1.1.0 (2026-12-03) — 결제 취소 시 자동 쿠폰 회수
  · 웹훅 + 60초 백그라운드 동기화(최근 24시간 paid 건) + 관리자 취소 API
  · 취소된 결제의 미사용 쿠폰(coupons.used_at is null, note 에 paymentId)만 삭제, 사용된 쿠폰은 로그만
"""

import base64
import hashlib
import hmac
import json
import os
import re
import socket
import ssl
import sys
import threading
import time
import traceback
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

VERSION = "1.1.2"

# ────────────────────────────── 설정 ──────────────────────────────
def _load_env_file(path):
    try:
        with open(path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k and k not in os.environ:
                    os.environ[k] = v
    except (FileNotFoundError, PermissionError, OSError):
        # systemd 가 EnvironmentFile 로 이미 넣어 준 경우엔 읽을 필요 없다
        pass


_load_env_file(os.environ.get("KJPAY_ENV", "/etc/kjpay/env"))

PORTONE_SECRET = os.environ.get("PORTONE_V2_SECRET", "").strip()
STORE_ID = os.environ.get("STORE_ID", "store-533add3e-6389-4cb9-8491-d430f14ca44d").strip()
SUPA_URL = os.environ.get("SUPABASE_URL", "https://ptqonefsjhusyuofgius.supabase.co").rstrip("/")
SUPA_SVC = os.environ.get("SUPABASE_SERVICE_KEY", "").strip()
SUPA_ANON = os.environ.get("SUPABASE_ANON_KEY", "").strip()
ADMIN_EMAIL = os.environ.get("ADMIN_EMAIL", "").strip()
LISTEN_PORTS = [int(p) for p in os.environ.get("LISTEN_PORTS", os.environ.get("LISTEN_PORT", "8443")).split(",") if p.strip().isdigit()]
TLS_CERT = os.environ.get("TLS_CERT", "/opt/kjpay/certs/fullchain.pem")
TLS_KEY = os.environ.get("TLS_KEY", "/opt/kjpay/certs/privkey.pem")
ALLOWED_ORIGINS = [o.strip() for o in os.environ.get(
    "ALLOWED_ORIGINS", "https://kujiking.co.kr,https://www.kujiking.co.kr").split(",") if o.strip()]


def _env_int(name, default, low=30, high=86400):
    try:
        v = int(str(os.environ.get(name) or default).strip())
    except (TypeError, ValueError):
        return default
    return max(low, min(high, v))


# 포트원 웹훅 서명(Standard Webhooks, whsec_...) — 콘솔에서 발급해 /etc/kjpay/env 에 넣으면 켜진다.
# 없어도 웹훅 본문은 신뢰하지 않고 포트원 API 로 상태를 다시 확인하므로 위조 요청으로는 아무것도 바뀌지 않는다.
WEBHOOK_SECRET = os.environ.get("PORTONE_WEBHOOK_SECRET", "").strip()
SYNC_SECONDS = _env_int("KJPAY_SYNC_SECONDS", 60, low=30, high=3600)      # 백그라운드 대조 주기
SYNC_HOURS = _env_int("KJPAY_SYNC_HOURS", 24, low=1, high=168)            # 최근 몇 시간 결제를 볼지

DELIVERY_FEE = 4000          # 택배비(원)
MIN_CARD = 1000              # KG이니시스 최소 카드결제액(원)
MAX_QTY = 500                # 1회 최대 구매 장수 (통털이 포함)
MAX_DRAW_ITEMS = 30          # 한 번에 배송 신청 가능한 상품 수
MAX_BODY = 64 * 1024

PORTONE_BASE = "https://api.portone.io"


# ────────────────────────────── 로그 ──────────────────────────────
_log_lock = threading.Lock()


def log(msg):
    ts = datetime.now(timezone.utc).astimezone().strftime("%Y-%m-%d %H:%M:%S")
    with _log_lock:
        sys.stderr.write("[%s] %s\n" % (ts, msg))
        sys.stderr.flush()


# ────────────────────────────── HTTP 클라이언트 ──────────────────────────────
def http(url, method="GET", headers=None, body=None, timeout=12):
    """(status, headers_dict, body_bytes) — 네트워크 오류면 status 0."""
    h = dict(headers or {})
    data = None
    if body is not None:
        data = body if isinstance(body, bytes) else json.dumps(body).encode("utf-8")
        h.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        try:
            raw = e.read()
        except Exception:
            raw = b""
        return e.code, dict(e.headers or {}), raw
    except socket.timeout:
        return 0, {}, b"timeout"
    except Exception as e:  # URLError, ssl, DNS …
        return 0, {}, str(e).encode("utf-8")


def _json_or_none(raw):
    try:
        return json.loads(raw.decode("utf-8"))
    except Exception:
        return None


# ────────────────────────────── Supabase ──────────────────────────────
def sb_headers(key, token=None, prefer=None):
    h = {"apikey": key, "Accept": "application/json"}
    h["Authorization"] = "Bearer " + (token or key)
    if prefer:
        h["Prefer"] = prefer
    return h


def sb_get(path, key=None, token=None, prefer=None):
    key = key or SUPA_SVC
    return http(SUPA_URL + path, headers=sb_headers(key, token, prefer), timeout=12)


def sb_post(path, body, key=None, token=None, prefer="return=representation"):
    key = key or SUPA_SVC
    return http(SUPA_URL + path, method="POST", headers=sb_headers(key, token, prefer), body=body, timeout=12)


def sb_patch(path, body, key=None, token=None, prefer="return=representation"):
    key = key or SUPA_SVC
    return http(SUPA_URL + path, method="PATCH", headers=sb_headers(key, token, prefer), body=body, timeout=12)


def sb_delete(path, key=None, token=None, prefer="return=representation"):
    key = key or SUPA_SVC
    return http(SUPA_URL + path, method="DELETE", headers=sb_headers(key, token, prefer), timeout=12)


def q(v):
    return urllib.parse.quote(str(v), safe="")


# ── 관리자 세션 (coupons 지급·배송 행 생성용 RPC 는 관리자 권한이 필요하다) ──
_admin = {"token": None, "exp": 0.0}
_admin_lock = threading.Lock()


def admin_token(force=False):
    with _admin_lock:
        now = time.time()
        if not force and _admin["token"] and now < _admin["exp"] - 180:
            return _admin["token"]
        if not ADMIN_EMAIL:
            raise RuntimeError("ADMIN_EMAIL 미설정")
        h = {"apikey": SUPA_SVC, "Authorization": "Bearer " + SUPA_SVC}
        st, _, raw = http(SUPA_URL + "/auth/v1/admin/generate_link", method="POST",
                          headers=h, body={"type": "magiclink", "email": ADMIN_EMAIL}, timeout=12)
        d = _json_or_none(raw)
        if st != 200 or not d or not d.get("hashed_token"):
            raise RuntimeError("admin generate_link 실패(%s)" % st)
        st2, _, raw2 = http(SUPA_URL + "/auth/v1/verify", method="POST", headers=h,
                            body={"type": "magiclink", "token_hash": d["hashed_token"]}, timeout=12)
        d2 = _json_or_none(raw2)
        if st2 != 200 or not d2 or not d2.get("access_token"):
            raise RuntimeError("admin verify 실패(%s)" % st2)
        _admin["token"] = d2["access_token"]
        _admin["exp"] = now + float(d2.get("expires_in") or 3600)
        log("admin session minted (expires in %ss)" % d2.get("expires_in"))
        return _admin["token"]


def rpc_admin(name, body):
    """관리자 세션으로 RPC 호출. 토큰 만료(401)면 한 번 새로 받아 재시도."""
    for attempt in (1, 2):
        tok = admin_token(force=(attempt == 2))
        st, _, raw = sb_post("/rest/v1/rpc/" + name, body, token=tok, prefer="return=representation")
        if st == 401 and attempt == 1:
            continue
        return st, _json_or_none(raw)
    return st, _json_or_none(raw)


def sb_admin_get(path):
    st, _, raw = sb_get(path, token=admin_token())
    return st, _json_or_none(raw)


# ────────────────────────────── 포트원 ──────────────────────────────
def portone_get_payment(payment_id):
    """(payment_json, error_code) — error_code: None|'not_found'|'secret'|'network'|'http_<n>'"""
    url = "%s/payments/%s" % (PORTONE_BASE, urllib.parse.quote(payment_id, safe=""))
    st, _, raw = http(url, headers={"Authorization": "PortOne " + PORTONE_SECRET,
                                    "Accept": "application/json"}, timeout=12)
    if st == 200:
        d = _json_or_none(raw)
        if not isinstance(d, dict):
            return None, "bad_body"
        return d, None
    if st == 404:
        return None, "not_found"
    if st == 401:
        return None, "secret"
    if st == 0:
        return None, "network"
    return None, "http_%d" % st


_health_cache = {"at": 0.0, "portone": None, "admin": None}


def portone_cancel(payment_id, reason):
    """전액 취소 요청 — (http_status, body_json, raw). 금액을 주지 않으면 전액 취소."""
    url = "%s/payments/%s/cancel" % (PORTONE_BASE, urllib.parse.quote(payment_id, safe=""))
    st, _, raw = http(url, method="POST",
                      headers={"Authorization": "PortOne " + PORTONE_SECRET,
                               "Accept": "application/json"},
                      body={"reason": (reason or "관리자 결제 취소")[:200]}, timeout=25)
    return st, _json_or_none(raw), raw


def portone_error_message(d, raw):
    if isinstance(d, dict):
        msg = d.get("message")
        if not msg and isinstance(d.get("error"), dict):
            msg = d["error"].get("message")
        if msg:
            return str(msg)[:200]
    try:
        return (raw or b"").decode("utf-8", "replace")[:200]
    except Exception:
        return ""


def payment_status(pay):
    return str((pay or {}).get("status") or "").upper()

def health_state(force=False):
    now = time.time()
    with _admin_lock:
        pass
    if not force and now - _health_cache["at"] < 25:
        return _health_cache
    ok_portone = False
    if PORTONE_SECRET:
        _, err = portone_get_payment("kjhealthprobe00000000")
        ok_portone = (err in ("not_found",))       # 404 = 도달·인증 성공
    ok_admin = False
    try:
        st, d = rpc_admin("is_admin", {})
        ok_admin = (st == 200 and d is True)
    except Exception:
        ok_admin = False
    _health_cache.update({"at": now, "portone": ok_portone, "admin": ok_admin})
    return _health_cache


# ────────────────────────────── 검증 도우미 ──────────────────────────────
PID_RE = re.compile(r"^[A-Za-z0-9_-]{6,64}$")
UUID_RE = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")


class ApiError(Exception):
    def __init__(self, status, code, message, extra=None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.extra = extra or {}


def clean_payment_id(raw):
    s = str(raw or "").strip()
    if not PID_RE.match(s):
        raise ApiError(400, "bad_payment_id", "결제번호가 올바르지 않습니다.")
    return s


def int_field(body, name, default=None):
    v = body.get(name, default)
    if isinstance(v, bool):
        raise ApiError(400, "bad_" + name, "요청 값이 올바르지 않습니다.")
    try:
        return int(v)
    except (TypeError, ValueError):
        raise ApiError(400, "bad_" + name, "요청 값이 올바르지 않습니다.")


def text_field(body, name, label, required=True, max_len=200):
    v = str(body.get(name) or "").strip()
    if required and not v:
        raise ApiError(400, "missing_" + name, "%s을(를) 입력해 주세요." % label)
    if len(v) > max_len:
        raise ApiError(400, "long_" + name, "%s이(가) 너무 깁니다." % label)
    return v


def board_row(board_id):
    st, _, raw = sb_get("/rest/v1/boards?select=id,title,status,price,ticket_count&id=eq." + q(board_id),
                        key=SUPA_ANON)
    rows = _json_or_none(raw)
    if st != 200 or not isinstance(rows, list) or not rows:
        return None
    return rows[0]


def sold_count(board_id):
    """판매 완료(tickets.status='sold') 개수 — Content-Range 로 센다."""
    st, hdrs, _ = http(SUPA_URL + "/rest/v1/tickets?select=id&board_id=eq." + q(board_id) + "&status=eq.sold",
                       headers=dict(sb_headers(SUPA_ANON), Range="0-0", **{"Prefer": "count=exact"}), timeout=12)
    if st not in (200, 206):
        return None
    cr = hdrs.get("Content-Range") or hdrs.get("content-range") or ""
    m = re.search(r"/(\d+)$", cr)
    return int(m.group(1)) if m else None


def existing_payment(payment_id):
    st, _, raw = sb_get("/rest/v1/kj_payments?select=*&payment_id=eq." + q(payment_id))
    rows = _json_or_none(raw)
    if st != 200 or not isinstance(rows, list):
        raise ApiError(502, "db_error", "결제 기록을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.")
    return rows[0] if rows else None


def claim_payment(row):
    """kj_payments 에 결제 1건을 선점(INSERT). 이미 있으면 (False, 기존행)."""
    st, _, raw = sb_post("/rest/v1/kj_payments", row)
    if st in (200, 201):
        d = _json_or_none(raw)
        return True, (d[0] if isinstance(d, list) and d else row)
    if st == 409:
        return False, existing_payment(row["payment_id"])
    log("kj_payments insert failed %s %s" % (st, (raw[:200] if raw else b"")))
    raise ApiError(502, "db_error", "결제 기록을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.")


def release_claim(payment_id):
    try:
        sb_delete("/rest/v1/kj_payments?payment_id=eq." + q(payment_id))
    except Exception:
        log("release_claim failed for %s" % payment_id)


def profiles_points(uid):
    st, d = sb_admin_get("/rest/v1/profiles?select=points&id=eq." + q(uid))
    if st == 200 and isinstance(d, list) and d:
        return int(d[0].get("points") or 0)
    return 0


# ────────────────────────────── 재고 경합 자동 취소 (v1.1.2) ──────────────
def buyer_phone(uid):
    """문자 안내용 구매자 휴대폰 번호 — profiles.phone (없으면 빈 값)."""
    try:
        st, rows = sb_admin_get("/rest/v1/profiles?select=phone&id=eq." + q(uid))
        if st == 200 and isinstance(rows, list) and rows:
            return re.sub(r"[^0-9]", "", str(rows[0].get("phone") or ""))
        log("구매자 연락처 조회 실패 uid=%s http=%s" % (uid, st))
    except Exception as e:
        log("구매자 연락처 조회 예외 uid=%s err=%r" % (uid, e))
    return ""


def auto_refund_sold_out(uid, pid, board_id, qty, amount, pay, left, board_title=""):
    """결제 승인 후 재고 부족(not_enough) — 포트원 전액 취소 → kj_payments='cancelled' → 구매자 문자.

    · 결제 검증(verify_portone)을 통과한 결제에만 호출한다(금액·상점·통화 대조 완료).
    · 반환 {"ok": True} = 취소 완료, {"ok": False, "reason": ...} = 취소 실패(수동 처리 필요).
    """
    lk = pid_lock(pid)
    with lk:
        try:
            row = existing_payment(pid)
        except ApiError as e:
            log("자동취소: 결제 기록 조회 실패 pid=%s %s" % (pid, e.message))
            row = None
        if row and str(row.get("status") or "") == "cancelled":
            return {"ok": True, "already": True, "payment_id": pid}

        reason = "재고 부족 자동 취소 (남은 %d장 / 주문 %d장)" % (int(left or 0), int(qty or 0))
        st, d, raw = portone_cancel(pid, reason)
        stt = ""
        if st in (200, 201, 202):
            pay2, err2 = portone_get_payment(pid)
            stt = payment_status(pay2) if err2 is None else ""
        if stt != "CANCELLED":
            msg = portone_error_message(d, raw)
            log("자동취소 실패 pid=%s http=%s status=%s %s" % (pid, st, stt, msg))
            return {"ok": False, "reason": msg or ("http_%s" % st)}

        pg = str(((pay or {}).get("channel") or {}).get("pgProvider") or "")
        try:
            if row:
                set_payment_status(pid, "cancelled")
                revoke_unused_coupons(row)
            else:
                claimed, cur = claim_payment({
                    "payment_id": pid, "kind": "coupon", "user_id": uid, "board_id": board_id,
                    "qty": int(qty or 0), "amount": int(amount or 0), "points_used": 0,
                    "coupons": 0, "pg_provider": pg, "status": "cancelled",
                })
                if not claimed and cur:
                    set_payment_status(pid, "cancelled")
        except Exception:
            log("자동취소 기록 실패 pid=%s\n%s" % (pid, traceback.format_exc()))

        phone = buyer_phone(uid)
        send_sms = globals().get("solapi_send_sms")
        if phone and send_sms:
            text = ("[쿠지킹] 재고가 모두 소진되어 결제를 전액 자동 취소했습니다. "
                    "결제금액 %s원은 카드사로 환불되며 반영까지 3~5영업일 걸립니다. "
                    "문의: 카카오톡 채널 '쿠지킹'") % format(int(amount or 0), ",")
            try:
                ok_sms, note = send_sms(phone, text)
            except Exception as e:
                ok_sms, note = False, repr(e)
            if not ok_sms:
                log("자동취소 문자 실패 pid=%s %s" % (pid, note))
        else:
            log("자동취소 문자 생략(연락처 없음 또는 문자 모듈 없음) uid=%s pid=%s" % (uid, pid))

        log("재고부족 자동취소 완료 pid=%s uid=%s board=%s qty=%d amount=%d 남은 %d장" %
            (pid, uid, board_id, int(qty or 0), int(amount or 0), int(left or 0)))
        return {"ok": True, "payment_id": pid, "refunded": True, "amount": int(amount or 0)}


def verify_portone(pid, expected_total, what):
    """포트원 실조회 — PAID·상점·통화·금액까지 모두 통과해야 한다."""
    pay, err = portone_get_payment(pid)
    if err == "not_found":
        raise ApiError(400, "payment_not_found", "결제 내역을 찾을 수 없습니다. 결제가 완료되지 않았을 수 있습니다.")
    if err == "secret":
        raise ApiError(500, "portone_secret", "결제 확인 서버 설정(포트원 시크릿)에 문제가 있습니다. 관리자에게 알려 주세요.")
    if err:
        raise ApiError(502, "portone_unreachable", "결제 확인 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.")
    if str(pay.get("status") or "") != "PAID":
        raise ApiError(400, "not_paid", "아직 결제가 완료되지 않았습니다(상태: %s)." % (pay.get("status") or "UNKNOWN"))
    if str(pay.get("storeId") or "") != STORE_ID:
        raise ApiError(400, "store_mismatch", "다른 상점의 결제입니다.")
    if str(pay.get("currency") or "KRW") != "KRW":
        raise ApiError(400, "currency_mismatch", "원화 결제가 아닙니다.")
    amount = (pay.get("amount") or {}).get("total")
    try:
        amount = int(amount)
    except (TypeError, ValueError):
        raise ApiError(400, "amount_missing", "결제 금액을 확인하지 못했습니다.")
    if amount != expected_total:
        raise ApiError(400, "amount_mismatch",
                       "결제 금액이 %s 금액과 다릅니다(결제 %s원 / %s %s원)." %
                       (what, format(amount, ","), what, format(expected_total, ",")))
    return pay


# ────────────────────────────── 결제 처리 ──────────────────────────────
def issue_coupons(uid, body):
    pid = clean_payment_id(body.get("paymentId") or body.get("payment_id"))
    board_id = str(body.get("boardId") or body.get("board_id") or "").strip()
    if not UUID_RE.match(board_id):
        raise ApiError(400, "bad_board_id", "판 정보가 올바르지 않습니다.")
    qty = int_field(body, "qty", 0)
    if qty < 1 or qty > MAX_QTY:
        raise ApiError(400, "bad_qty", "수량은 1장 이상 %d장 이하로 선택해 주세요." % MAX_QTY)

    # 이미 처리된 결제 → 같은 결과만 돌려준다 (재생 차단)
    prev = existing_payment(pid)
    if prev:
        if prev.get("user_id") != uid:
            raise ApiError(403, "other_user", "다른 계정의 결제입니다.")
        if prev.get("kind") != "coupon":
            raise ApiError(400, "kind_mismatch", "이미 다른 종류로 처리된 결제입니다.")
        # v1.1.2 — 재고 부족으로 자동 취소된 결제는 '지급 완료'로 답하지 않는다(재시도·새로고침 대비)
        if str(prev.get("status") or "") == "cancelled":
            raise ApiError(409, "sold_out_refunded",
                           "이 결제는 결제 직후 재고가 부족해 전액 자동 취소되었습니다. 카드사 반영까지 3~5영업일이 걸릴 수 있으며, 안내 문자를 보내드렸습니다.")
        return {
            "ok": True, "already": True, "payment_id": pid,
            "qty": int(prev.get("qty") or 0), "board_id": prev.get("board_id"),
            "amount": int(prev.get("amount") or 0), "points_balance": profiles_points(uid),
        }

    board = board_row(board_id)
    if not board:
        raise ApiError(400, "board_not_found", "판을 찾을 수 없습니다.")
    if str(board.get("status")) != "open":
        raise ApiError(400, "board_not_open", "지금은 판매하지 않는 판입니다.")
    sold = sold_count(board_id)
    if sold is None:
        raise ApiError(502, "db_error", "판매 현황을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.")
    left = max(0, int(board.get("ticket_count") or 0) - sold)

    amount = int(board.get("price") or 0) * qty
    if amount <= 0:
        raise ApiError(400, "bad_amount", "판 가격이 올바르지 않습니다.")

    pay = verify_portone(pid, amount, "주문")

    # v1.1.2 — 결제는 승인됐는데 그 사이 재고가 팔린 경우(동시 결제 경합):
    #   돈만 빠지고 뽑기권이 없는 사고(2026-12-03 55장)를 막기 위해 서버가 전액 자동 취소 + 문자 안내.
    if qty > left:
        out = auto_refund_sold_out(uid, pid, board_id, qty, amount, pay, left, str(board.get("title") or ""))
        if out.get("ok"):
            raise ApiError(409, "sold_out_refunded",
                           "결제 직후 남은 수량(%d장)이 부족해 %s원 결제를 전액 자동 취소했습니다. 카드사 반영까지 3~5영업일이 걸릴 수 있으며, 안내 문자를 보내드렸습니다." %
                           (left, format(amount, ",")))
        raise ApiError(502, "sold_out_cancel_failed",
                       "남은 수량이 부족해 결제를 취소해야 하는데 자동 취소가 되지 않았습니다. 결제번호(%s)를 카카오톡 채널로 알려 주시면 바로 환불해 드립니다." % pid)

    row = {
        "payment_id": pid, "kind": "coupon", "user_id": uid, "board_id": board_id,
        "qty": qty, "amount": amount, "points_used": 0, "coupons": qty,
        "pg_provider": str(((pay.get("channel") or {}).get("pgProvider")) or ""), "status": "paid",
    }
    claimed, cur = claim_payment(row)
    if not claimed:
        if cur and cur.get("user_id") != uid:
            raise ApiError(403, "other_user", "다른 계정의 결제입니다.")
        return {
            "ok": True, "already": True, "payment_id": pid,
            "qty": int((cur or {}).get("qty") or qty), "board_id": board_id,
            "amount": int((cur or {}).get("amount") or amount), "points_balance": profiles_points(uid),
        }

    # 관리자 지급 RPC (멱등: 같은 결제번호로 이미 지급된 쿠폰 수를 세어 남은 만큼만 지급)
    note = "카드결제 %s · %d장" % (pid, qty)
    granted = None
    last_err = None
    for attempt in range(3):
        try:
            st, rows = sb_admin_get("/rest/v1/coupons?select=id&user_id=eq.%s&board_id=eq.%s&note=eq.%s" %
                                    (q(uid), q(board_id), q(note)))
            have = len(rows) if (st == 200 and isinstance(rows, list)) else 0
            need = qty - have
            if need <= 0:
                granted = qty
                break
            st2, d2 = rpc_admin("admin_grant_coupons", {
                "p_user_id": uid, "p_board_id": board_id, "p_qty": need, "p_note": note,
            })
            if st2 == 200 and isinstance(d2, int) and d2 == need:
                granted = have + need
                break
            last_err = "grant %s %s" % (st2, str(d2)[:160])
        except Exception as e:
            last_err = repr(e)
        time.sleep(0.6 * (attempt + 1))

    if granted != qty:
        log("coupon grant failed pid=%s uid=%s err=%s" % (pid, uid, last_err))
        release_claim(pid)
        # v1.1.2 — 지급 실패가 '재고 소진 경합'이면 돈만 남지 않게 전액 자동 취소 + 문자.
        left2 = sold_count(board_id)
        left2 = None if left2 is None else max(0, int(board.get("ticket_count") or 0) - left2)
        if left2 is not None and qty > left2:
            out = auto_refund_sold_out(uid, pid, board_id, qty, amount, pay, left2, str(board.get("title") or ""))
            if out.get("ok"):
                raise ApiError(409, "sold_out_refunded",
                               "결제 직후 남은 수량(%d장)이 부족해 %s원 결제를 전액 자동 취소했습니다. 카드사 반영까지 3~5영업일이 걸릴 수 있으며, 안내 문자를 보내드렸습니다." %
                               (left2, format(amount, ",")))
            raise ApiError(502, "sold_out_cancel_failed",
                           "남은 수량이 부족해 결제를 취소해야 하는데 자동 취소가 되지 않았습니다. 결제번호(%s)를 카카오톡 채널로 알려 주시면 바로 환불해 드립니다." % pid)
        raise ApiError(502, "grant_failed",
                       "결제는 확인했지만 뽑기권 지급에 실패했습니다. 결제번호(%s)를 카카오톡 채널로 알려 주시면 바로 지급해 드립니다." % pid)

    log("coupons issued pid=%s uid=%s board=%s qty=%d amount=%d" % (pid, uid, board_id, qty, amount))
    return {
        "ok": True, "already": False, "payment_id": pid, "qty": qty, "board_id": board_id,
        "amount": amount, "points_balance": profiles_points(uid),
    }


def request_delivery(uid, body):
    pid_raw = body.get("paymentId") or body.get("payment_id") or ""
    used = int_field(body, "usedPoints", body.get("used_points", 0) or 0)
    if used < 0:
        raise ApiError(400, "bad_points", "사용 포인트가 올바르지 않습니다.")
    used = min(used, DELIVERY_FEE)
    card = DELIVERY_FEE - used
    if card <= 0:
        raise ApiError(400, "no_card_amount", "포인트 전액 사용은 카드결제 없이 신청해 주세요.")
    if card < MIN_CARD:
        raise ApiError(400, "card_too_small",
                       "포인트를 %sP 쓰면 카드 결제가 %s원이 됩니다. 카드 결제는 1,000원부터 가능해서 최대 3,000P까지만 사용할 수 있어요." %
                       (format(used, ","), format(card, ",")))

    recipient = text_field(body, "recipient", "받는 사람", max_len=40)
    phone = text_field(body, "phone", "연락처", max_len=30)
    address = text_field(body, "address", "주소", max_len=300)
    postcode = text_field(body, "postcode", "우편번호", required=False, max_len=20)
    memo = text_field(body, "memo", "배송 메모", required=False, max_len=200)

    ids = body.get("drawIds") or body.get("draw_ids") or []
    if not isinstance(ids, list):
        raise ApiError(400, "bad_draws", "배송 신청할 상품을 선택해 주세요.")
    ids = [str(x).strip() for x in ids if x]
    ids = list(dict.fromkeys(ids))
    if not ids:
        raise ApiError(400, "bad_draws", "배송 신청할 상품을 선택해 주세요.")
    if len(ids) > MAX_DRAW_ITEMS:
        raise ApiError(400, "too_many_draws", "한 번에 최대 %d건까지 신청할 수 있어요." % MAX_DRAW_ITEMS)
    for i in ids:
        if not UUID_RE.match(i):
            raise ApiError(400, "bad_draws", "상품 정보가 올바르지 않습니다.")

    pid = clean_payment_id(pid_raw)

    prev = existing_payment(pid)
    if prev:
        if prev.get("user_id") != uid:
            raise ApiError(403, "other_user", "다른 계정의 결제입니다.")
        if prev.get("kind") != "delivery":
            raise ApiError(400, "kind_mismatch", "이미 다른 종류로 처리된 결제입니다.")
        return {
            "ok": True, "already": True, "payment_id": pid, "id": prev.get("delivery_id"),
            "count": int(prev.get("qty") or 0), "points_used": int(prev.get("points_used") or 0),
            "amount_charged": int(prev.get("amount") or 0), "points_balance": profiles_points(uid),
        }

    pay = verify_portone(pid, card, "배송비")

    # 보관함 상품 확인 (본인 · '보관중')
    in_list = ",".join(ids)
    st, draws = sb_admin_get("/rest/v1/draws?select=id,item_status,board_id,grade,tier_label&id=in.(%s)&user_id=eq.%s" %
                             (q(in_list), q(uid)))
    if st != 200 or not isinstance(draws, list):
        raise ApiError(502, "db_error", "보관함을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.")
    if len(draws) != len(ids):
        raise ApiError(400, "draw_not_found", "보관함에서 상품을 찾을 수 없습니다.")
    for d in draws:
        if str(d.get("item_status")) != "보관중":
            raise ApiError(400, "draw_state",
                           "이미 배송 신청했거나 전환된 상품이 있어요(%s)." % (d.get("tier_label") or "상품"))

    balance = profiles_points(uid)
    if used > balance:
        raise ApiError(400, "points_short",
                       "보유 포인트가 부족합니다(%sP 필요, 현재 %sP)." % (format(used, ","), format(balance, ",")))

    n = len(draws)
    first = draws[0]
    if n > 1:
        label = "[합배송 %d건] %s 외 %d건" % (n, first.get("tier_label") or "당첨 상품", n - 1)
    else:
        label = first.get("tier_label") or "당첨 상품"

    delivery_id = str(uuid.uuid4())
    row = {
        "payment_id": pid, "kind": "delivery", "user_id": uid, "board_id": first.get("board_id"),
        "qty": n, "amount": card, "points_used": used, "draw_ids": ids, "delivery_id": delivery_id,
        "coupons": 0, "pg_provider": str(((pay.get("channel") or {}).get("pgProvider")) or ""), "status": "paid",
    }
    claimed, cur = claim_payment(row)
    if not claimed:
        if cur and cur.get("user_id") != uid:
            raise ApiError(403, "other_user", "다른 계정의 결제입니다.")
        return {
            "ok": True, "already": True, "payment_id": pid, "id": (cur or {}).get("delivery_id"),
            "count": int((cur or {}).get("qty") or n), "points_used": int((cur or {}).get("points_used") or used),
            "amount_charged": int((cur or {}).get("amount") or card), "points_balance": profiles_points(uid),
        }

    delivered = False
    try:
        st, _, raw_d = sb_post("/rest/v1/deliveries", {
            "id": delivery_id, "user_id": uid, "draw_id": first.get("id"),
            "board_id": first.get("board_id"), "item_label": label, "grade": first.get("grade"),
            "batch_draw_ids": (ids if n > 1 else None),
            "recipient": recipient, "phone": phone, "postcode": postcode,
            "address": address, "memo": (memo or None), "status": "요청",
        }, token=admin_token())
        if st not in (200, 201):
            raise ApiError(502, "delivery_failed", "배송 신청을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.")

        st, _, raw_m = sb_patch("/rest/v1/draws?id=in.(%s)&user_id=eq.%s&item_status=eq.%s" %
                             (q(in_list), q(uid), q("보관중")),
                             {"item_status": "배송신청"}, token=admin_token())
        moved = _json_or_none(raw_m)
        if st not in (200, 204) or not isinstance(moved, list) or len(moved) != n:
            raise ApiError(409, "draw_state", "이미 배송 신청된 상품이 있어요. 새로고침 후 다시 선택해 주세요.")
        delivered = True
    except ApiError:
        if delivered:
            sb_patch("/rest/v1/draws?id=in.(%s)&user_id=eq.%s&item_status=eq.%s" %
                     (q(in_list), q(uid), q("배송신청")), {"item_status": "보관중"}, token=admin_token())
        sb_delete("/rest/v1/deliveries?id=eq." + q(delivery_id), token=admin_token())
        release_claim(pid)
        raise
    except Exception as e:
        log("delivery step failed pid=%s err=%r" % (pid, e))
        if delivered:
            sb_patch("/rest/v1/draws?id=in.(%s)&user_id=eq.%s&item_status=eq.%s" %
                     (q(in_list), q(uid), q("배송신청")), {"item_status": "보관중"}, token=admin_token())
        sb_delete("/rest/v1/deliveries?id=eq." + q(delivery_id), token=admin_token())
        release_claim(pid)
        raise ApiError(502, "delivery_failed", "배송 신청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.")

    # 포인트 차감 (결제번호를 사유에 남겨 재시도 시 중복 차감을 막는다)
    if used > 0:
        reason = "배송 신청 배송비 (카드 %s원 · 포인트 %sP · 결제 %s)" % (format(card, ","), format(used, ","), pid)
        try:
            st, rows = sb_get("/rest/v1/point_logs?select=id&user_id=eq.%s&reason=eq.%s" % (q(uid), q(reason)))
            already = isinstance(rows, list) and len(rows) > 0
        except Exception:
            already = False
        if not already:
            st, r = rpc_admin("admin_adjust_points", {"p_user_id": uid, "p_delta": -used, "p_reason": reason})
            if st != 200:
                log("point deduct failed pid=%s %s %s" % (pid, st, str(r)[:160]))
            else:
                balance = int((r or {}).get("points") or max(0, balance - used))

    log("delivery created pid=%s uid=%s delivery=%s n=%d card=%d used=%d" % (pid, uid, delivery_id, n, card, used))
    return {
        "ok": True, "already": False, "id": delivery_id, "count": n, "payment_id": pid,
        "points_used": used, "amount_charged": card, "points_balance": profiles_points(uid),
    }


# ────────────────────────────── 결제 취소·쿠폰 회수 (v1.1.0) ──────────────────
CANCEL_EVENT_TYPES = ("Transaction.Cancelled", "Transaction.PartialCancelled")

_pid_locks = {}
_pid_locks_guard = threading.Lock()


def pid_lock(pid):
    """같은 결제 건을 웹훅·동기화·관리자 취소가 동시에 처리하지 않게 줄을 세운다."""
    with _pid_locks_guard:
        lk = _pid_locks.get(pid)
        if lk is None:
            if len(_pid_locks) > 800:
                for k in list(_pid_locks)[:300]:
                    _pid_locks.pop(k, None)
            lk = threading.Lock()
            _pid_locks[pid] = lk
        return lk


def is_admin_uid(uid):
    """관리자 확인 — profiles.is_admin (관리자 세션으로 읽는다)"""
    uid = str(uid or "")
    if not UUID_RE.match(uid):
        return False
    try:
        st, rows = sb_admin_get("/rest/v1/profiles?select=id,is_admin&id=eq." + q(uid))
        return st == 200 and isinstance(rows, list) and bool(rows) and rows[0].get("is_admin") is True
    except Exception as e:
        log("is_admin 확인 실패 uid=%s err=%r" % (uid, e))
        return False


def coupons_by_payment(row):
    """그 결제로 발급된 쿠폰 — note 에 paymentId 가 들어간 것만. (rows, error)"""
    uid = str(row.get("user_id") or "")
    pid = str(row.get("payment_id") or "")
    if not uid or not pid:
        return [], "bad_row"
    st, rows = sb_admin_get("/rest/v1/coupons?select=id,user_id,board_id,kind,label,note,used_at,used_draw_id"
                            "&user_id=eq." + q(uid) + "&limit=1000")
    if st != 200 or not isinstance(rows, list):
        return [], "db_%s" % st
    return [c for c in rows if pid in str(c.get("note") or "")], None


def revoke_unused_coupons(row):
    """미사용(used_at is null) 쿠폰만 삭제. 이미 뽑기에 쓴 쿠폰은 남기고 로그만 남긴다.
       (revoked, kept_used, error)"""
    pid = str(row.get("payment_id") or "")
    coups, err = coupons_by_payment(row)
    if err:
        return 0, 0, err
    unused = [str(c.get("id")) for c in coups if not c.get("used_at")]
    used = [str(c.get("id")) for c in coups if c.get("used_at")]
    if used:
        log("결제취소: 이미 사용된 쿠폰 %d장은 회수하지 않습니다 pid=%s ids=%s" % (len(used), pid, ",".join(used)))
    if not unused:
        return 0, len(used), None
    st, _, raw = sb_delete("/rest/v1/coupons?id=in.(%s)" % q(",".join(unused)),
                           token=admin_token(), prefer="return=representation")
    deleted = _json_or_none(raw)
    if st not in (200, 204) or not isinstance(deleted, list):
        return 0, len(used), "delete_%s" % st
    if len(deleted) != len(unused):
        return len(deleted), len(used), "deleted_%d_of_%d" % (len(deleted), len(unused))
    log("결제취소: 미사용 쿠폰 %d장 회수 pid=%s" % (len(deleted), pid))
    return len(deleted), len(used), None


def set_payment_status(pid, status):
    st, _, raw = sb_patch("/rest/v1/kj_payments?payment_id=eq." + q(pid), {"status": status})
    if st in (200, 204):
        return True, None
    log("kj_payments 상태 변경 실패 %s %s" % (st, (raw[:200] if raw else b"")))
    return False, "patch_%s" % st


def process_cancellation(pid, reason, source, portone_status, force=False):
    """kj_payments='cancelled' + 미사용 쿠폰 회수. 웹훅·동기화·관리자 취소가 모두 이 함수로 들어온다."""
    lk = pid_lock(pid)
    with lk:
        row = existing_payment(pid)
        if not row:
            log("취소 무시(%s): kj_payments 에 없는 결제 pid=%s" % (source, pid))
            return {"ok": True, "ignored": "unknown_payment", "payment_id": pid}
        cur = str(row.get("status") or "")
        if cur in ("cancelled", "partially_cancelled"):
            return {"ok": True, "already": True, "payment_id": pid, "status": cur,
                    "revoked": 0, "kept_used": 0, "portone_status": portone_status}

        partial = (portone_status == "PARTIAL_CANCELLED")
        revoked, kept_used = 0, 0
        if partial:
            coups, err = coupons_by_payment(row)
            if not err:
                kept_used = len([c for c in coups if c.get("used_at")])
                log("부분취소 pid=%s — 쿠폰 %d장은 그대로 둡니다(수동 확인 필요)" % (pid, len(coups)))
        else:
            revoked, kept_used, err = revoke_unused_coupons(row)
            if err:
                log("쿠폰 회수 실패 pid=%s err=%s" % (pid, err))
                raise ApiError(502, "revoke_failed",
                               "쿠폰을 회수하지 못했습니다(%s). 잠시 후 다시 시도해 주세요." % err)

        new_status = "partially_cancelled" if partial else "cancelled"
        ok, err = set_payment_status(pid, new_status)
        if not ok:
            raise ApiError(502, "db_error", "결제 상태를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.")
        log("결제취소 반영(%s) pid=%s %s→%s · 미사용 회수 %d장 · 사용중 유지 %d장 · force=%s · %s" %
            (source, pid, cur, new_status, revoked, kept_used, force, reason or "-"))
        return {"ok": True, "payment_id": pid, "status": new_status, "revoked": revoked,
                "kept_used": kept_used, "forced": bool(force), "portone_status": portone_status,
                "partial": partial}


def admin_cancel_payment(uid, body):
    """관리자 결제 취소 — 포트원 취소 → 상태 재확인 → cancelled + 미사용 쿠폰 회수.
       force_local=true 면 포트원 취소가 안 될 때(이니시스에서 직접 취소 등) 사이트 기록만 정리한다."""
    if not is_admin_uid(uid):
        raise ApiError(403, "forbidden", "관리자만 결제를 취소할 수 있습니다.")
    pid = clean_payment_id(body.get("paymentId") or body.get("payment_id"))
    reason = str(body.get("reason") or "").strip()[:200] or "관리자 결제 취소"
    force = bool(body.get("force_local") or body.get("forceLocal"))

    row = existing_payment(pid)
    if not row:
        raise ApiError(404, "payment_not_found", "결제 기록(kj_payments)이 없습니다.")
    if str(row.get("status")) == "cancelled":
        return {"ok": True, "already": True, "payment_id": pid, "status": "cancelled",
                "revoked": 0, "kept_used": 0}

    pay, err = portone_get_payment(pid)
    stt = ""
    if err is None:
        if str(pay.get("storeId") or "") not in ("", STORE_ID):
            raise ApiError(400, "store_mismatch", "다른 상점의 결제입니다.")
        stt = payment_status(pay)
    elif err == "secret":
        raise ApiError(500, "portone_secret", "포트원 시크릿 설정에 문제가 있습니다. 관리자에게 알려 주세요.")
    elif err == "not_found":
        if not force:
            raise ApiError(400, "portone_not_found",
                           "포트원에 이 결제가 없습니다. 이미 취소됐다면 '사이트만 취소 처리'로 정리할 수 있어요.",
                           {"can_force": True})
    else:
        if not force:
            raise ApiError(502, "portone_unreachable",
                           "포트원에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.", {"can_force": True})

    if stt in ("CANCELLED", "PARTIAL_CANCELLED"):
        return process_cancellation(pid, reason, "admin(api)", stt)

    if stt == "PAID" and not force:
        st, d, raw = portone_cancel(pid, reason)
        if st in (200, 201, 202):
            pay2, err2 = portone_get_payment(pid)
            stt2 = payment_status(pay2) if err2 is None else ""
            if stt2 in ("CANCELLED", "PARTIAL_CANCELLED"):
                return process_cancellation(pid, reason, "admin(api)", stt2)
            log("관리자 취소 요청 접수 — 포트원 상태 %s pid=%s" % (stt2 or "?", pid))
            raise ApiError(409, "cancel_pending",
                           "포트원에 취소를 요청했어요. 아직 처리 중이라 1~2분 뒤 자동으로 반영됩니다.",
                           {"pending": True, "portone_status": stt2})
        msg = portone_error_message(d, raw)
        log("포트원 취소 실패 pid=%s http=%s %s" % (pid, st, msg))
        raise ApiError(409, "cancel_failed",
                       "포트원 취소가 되지 않았습니다: %s" % (msg or "이유 미확인"),
                       {"can_force": True})

    if force:
        return process_cancellation(pid, reason, "admin(force)", stt, force=True)
    raise ApiError(409, "not_cancellable",
                   "지금 상태(%s)에서는 포트원 취소를 할 수 없습니다." % (stt or "확인 불가"),
                   {"can_force": True})


def webhook_signature_ok(headers, raw):
    """(ok, why) — Standard Webhooks 서명 검증. 시크릿이 없으면 건너뛴다(포트원 API 재확인으로 검증)."""
    if not WEBHOOK_SECRET:
        return True, "no_secret"
    wid = (headers.get("webhook-id") or "").strip()
    ts = (headers.get("webhook-timestamp") or "").strip()
    sig = (headers.get("webhook-signature") or "").strip()
    if not wid or not ts or not sig:
        return False, "missing_headers"
    try:
        if abs(time.time() - int(ts)) > 300:
            return False, "stale"
    except (TypeError, ValueError):
        return False, "bad_timestamp"
    secret = WEBHOOK_SECRET[6:] if WEBHOOK_SECRET.startswith("whsec_") else WEBHOOK_SECRET
    try:
        key = base64.b64decode(secret)
    except Exception:
        key = secret.encode("utf-8")
    signed = ("%s.%s." % (wid, ts)).encode("utf-8") + raw
    expected = base64.b64encode(hmac.new(key, signed, hashlib.sha256).digest()).decode("ascii")
    for part in sig.split():
        p = part.strip()
        if p.startswith("v1,"):
            p = p[3:]
        try:
            if hmac.compare_digest(p, expected):
                return True, "ok"
        except Exception:
            pass
    return False, "mismatch"


def handle_webhook(raw, body, headers):
    """포트원 V2 웹훅 — 본문은 믿지 않고 포트원 API 로 실제 상태를 다시 확인한 뒤 반영한다."""
    ok, why = webhook_signature_ok(headers, raw)
    if not ok:
        log("webhook 서명 검증 실패 (%s)" % why)
        raise ApiError(401, "bad_signature", "웹훅 서명이 올바르지 않습니다.")
    typ = str(body.get("type") or "")
    data = body.get("data") if isinstance(body.get("data"), dict) else {}
    store = str(data.get("storeId") or "")
    pid = str(data.get("paymentId") or "").strip()
    if store and store != STORE_ID:
        log("webhook 무시(다른 상점) %s store=%s" % (typ, store))
        return {"ok": True, "ignored": "other_store"}
    if typ not in CANCEL_EVENT_TYPES:
        return {"ok": True, "ignored": "type", "type": typ}
    if not PID_RE.match(pid):
        log("webhook 무시(결제번호 형식) %s pid=%s" % (typ, pid[:80]))
        return {"ok": True, "ignored": "bad_payment_id"}

    pay, err = portone_get_payment(pid)
    if err == "not_found":
        log("webhook %s 이지만 포트원에 결제 없음 pid=%s" % (typ, pid))
        return {"ok": True, "ignored": "portone_not_found", "payment_id": pid}
    if err:
        log("webhook %s 포트원 조회 실패 (%s) pid=%s" % (typ, err, pid))
        raise ApiError(502, "portone_unreachable", "포트원 상태를 확인하지 못했습니다.")
    stt = payment_status(pay)
    if stt not in ("CANCELLED", "PARTIAL_CANCELLED"):
        log("webhook %s 인데 포트원 상태는 %s — 동기화에서 다시 확인 pid=%s" % (typ, stt, pid))
        return {"ok": True, "pending": True, "payment_id": pid, "portone_status": stt}
    out = process_cancellation(pid, "포트원 웹훅 %s" % typ, "webhook", stt)
    out["webhook"] = typ
    return out


def sync_recent_payments():
    """최근 SYNC_HOURS 시간 내 paid 결제를 포트원과 대조 — 취소된 건을 자동 반영. (반영 건수)"""
    since = (datetime.now(timezone.utc) - timedelta(hours=SYNC_HOURS)).strftime("%Y-%m-%dT%H:%M:%S+00:00")
    st, _, raw = sb_get("/rest/v1/kj_payments?select=payment_id,status,kind,user_id,board_id,qty,amount,created_at"
                        "&status=eq.paid&created_at=gte." + q(since) + "&order=created_at.desc&limit=500")
    rows = _json_or_none(raw)
    if st != 200 or not isinstance(rows, list):
        log("자동 동기화: kj_payments 조회 실패 %s" % st)
        return 0
    changed = 0
    for r in rows:
        pid = str(r.get("payment_id") or "")
        if not PID_RE.match(pid):
            continue
        pay, err = portone_get_payment(pid)
        if err:
            if err != "not_found":
                log("자동 동기화: %s 포트원 조회 실패 (%s)" % (pid, err))
            continue
        stt = payment_status(pay)
        if stt not in ("CANCELLED", "PARTIAL_CANCELLED"):
            continue
        try:
            out = process_cancellation(pid, "포트원 자동 동기화", "sync", stt)
            if not out.get("already"):
                changed += 1
        except Exception:
            log("자동 동기화 처리 실패 pid=%s\n%s" % (pid, traceback.format_exc()))
        time.sleep(0.2)
    return changed


def sync_loop():
    time.sleep(20)
    last_note = 0.0
    while True:
        try:
            t0 = time.time()
            n = sync_recent_payments()
            if n:
                log("자동 동기화: 결제취소 %d건 반영" % n)
            elif t0 - last_note > 600:
                last_note = t0
                log("자동 동기화 정상: 최근 %d시간 paid 결제 대조 완료 (%.1fs)" % (SYNC_HOURS, time.time() - t0))
        except Exception:
            log("자동 동기화 예외\n%s" % traceback.format_exc())
        time.sleep(SYNC_SECONDS)


# ────────────────────────────── HTTP 핸들러 ──────────────────────────────
_rate = {}
_rate_lock = threading.Lock()


def rate_ok(ip, limit=40):
    now = int(time.time())
    with _rate_lock:
        win = _rate.setdefault(ip, {})
        c = win.get(now, 0)
        if c >= limit:
            return False
        win[now] = c + 1
        if len(win) > 240:
            for k in list(win)[:-60]:
                win.pop(k, None)
    return True


class Handler(BaseHTTPRequestHandler):
    server_version = "kujiking-pay/" + VERSION
    protocol_version = "HTTP/1.1"

    # ── 공통 ──
    def log_message(self, fmt, *args):
        log("%s %s" % (self.address_string(), fmt % args))

    def cors(self):
        origin = self.headers.get("Origin") or ""
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Credentials", "false")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "authorization, content-type")
            self.send_header("Access-Control-Max-Age", "600")
        self.send_header("Vary", "Origin")
        self.send_header("X-Content-Type-Options", "nosniff")

    def reply(self, status, payload):
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.cors()
        self.end_headers()
        try:
            self.wfile.write(raw)
        except BrokenPipeError:
            pass

    def err(self, status, code, message, extra=None):
        payload = {"ok": False, "error": code, "message": message}
        if extra:
            payload.update(extra)
        self.reply(status, payload)

    def read_body_json(self):
        """(raw, body) — 실패하면 오류 응답을 이미 보내고 None."""
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_BODY:
            self.err(400, "bad_body", "요청 내용이 없거나 너무 큽니다.")
            return None
        raw = self.rfile.read(length)
        body = _json_or_none(raw)
        if not isinstance(body, dict):
            self.err(400, "bad_json", "요청 형식이 올바르지 않습니다.")
            return None
        return raw, body

    def do_OPTIONS(self):
        origin = self.headers.get("Origin") or ""
        if origin and origin not in ALLOWED_ORIGINS:
            return self.err(403, "cors", "허용되지 않은 출처입니다.")
        self.send_response(204)
        self.cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path in ("/health", "/api/health"):
            st = health_state()
            return self.reply(200, {
                "ok": True,
                "portone": bool(st["portone"]),
                "db": bool(st["admin"]),
                "store": STORE_ID,
                "version": VERSION,
                "time": datetime.now(timezone.utc).isoformat(),
            })
        if path == "/":
            return self.reply(200, {"ok": True, "service": "kujiking-pay", "version": VERSION,
                                    "endpoints": ["/health", "/api/pay/issue-coupons", "/api/pay/delivery",
                                                  "/api/pay/cancel", "/api/pay/webhook"]})
        return self.err(404, "not_found", "없는 주소입니다.")

    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path
        if path == "/api/pay/webhook":
            return self.post_webhook()
        if path not in ("/api/pay/issue-coupons", "/api/pay/delivery", "/api/pay/cancel"):
            return self.err(404, "not_found", "없는 주소입니다.")

        origin = self.headers.get("Origin") or ""
        if origin and origin not in ALLOWED_ORIGINS:
            return self.err(403, "cors", "허용되지 않은 출처입니다.")
        if not rate_ok(self.headers.get("X-Forwarded-For", "").split(",")[0].strip() or self.client_address[0]):
            return self.err(429, "rate_limited", "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.")

        got = self.read_body_json()
        if not got:
            return
        _, body = got

        uid, why = self.auth_uid()
        if not uid:
            return self.err(401, "unauthorized",
                            "로그인이 필요합니다." if why == "no_token" else "로그인 정보가 만료되었습니다. 다시 로그인해 주세요.")

        try:
            if path == "/api/pay/issue-coupons":
                out = issue_coupons(uid, body)
            elif path == "/api/pay/cancel":
                out = admin_cancel_payment(uid, body)
            else:
                out = request_delivery(uid, body)
            return self.reply(200, out)
        except ApiError as e:
            log("api error %s uid=%s %s %s" % (path, uid, e.code, e.message))
            return self.err(e.status, e.code, e.message, e.extra)
        except Exception:
            log("api exception %s\n%s" % (path, traceback.format_exc()))
            return self.err(500, "server_error", "결제 확인 중 오류가 났습니다. 잠시 후 다시 시도해 주세요.")

    def post_webhook(self):
        """포트원 V2 웹훅 — 인증 토큰 없이 받는다(본문은 포트원 API 재확인으로 검증)."""
        ip = self.headers.get("X-Forwarded-For", "").split(",")[0].strip() or self.client_address[0]
        if not rate_ok(ip, limit=240):
            return self.err(429, "rate_limited", "요청이 너무 많습니다.")
        got = self.read_body_json()
        if not got:
            return
        raw, body = got
        try:
            out = handle_webhook(raw, body, self.headers)
            return self.reply(200, out)
        except ApiError as e:
            log("webhook error %s %s" % (e.code, e.message))
            return self.err(e.status, e.code, e.message, e.extra)
        except Exception:
            log("webhook exception\n%s" % traceback.format_exc())
            return self.err(500, "server_error", "웹훅 처리 중 오류가 났습니다.")

    def auth_uid(self):
        h = self.headers.get("Authorization") or ""
        if not h.lower().startswith("bearer "):
            return None, "no_token"
        tok = h[7:].strip()
        if not tok or len(tok) > 4096:
            return None, "bad_token"
        st, _, raw = http(SUPA_URL + "/auth/v1/user",
                          headers={"apikey": SUPA_SVC, "Authorization": "Bearer " + tok}, timeout=10)
        if st != 200:
            return None, "invalid_token"
        d = _json_or_none(raw) or {}
        uid = d.get("id")
        if not uid or not UUID_RE.match(str(uid)):
            return None, "invalid_token"
        return str(uid), None


def main():
    if not PORTONE_SECRET:
        log("경고: PORTONE_V2_SECRET 없음 — /health 의 portone 이 false 로 표시됩니다")
    if not SUPA_ANON:
        log("경고: SUPABASE_ANON_KEY 없음 — 판 정보를 읽지 못합니다")
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    ctx.load_cert_chain(TLS_CERT, TLS_KEY)
    servers = []
    class SafeHTTPServer(ThreadingHTTPServer):
        request_queue_size = 64
        def get_request(self):
            conn, addr = self.socket.accept()
            conn.settimeout(15)
            return conn, addr
        def process_request_thread(self, request, client_address):
            try:
                request.do_handshake()
            except Exception:
                self.shutdown_request(request)
                return
            super().process_request_thread(request, client_address)

    for port in LISTEN_PORTS:
        srv = SafeHTTPServer(("0.0.0.0", port), Handler)
        srv.daemon_threads = True
        srv.socket = ctx.wrap_socket(srv.socket, server_side=True, do_handshake_on_connect=False)
        servers.append(srv)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
    log("kujiking-pay %s listening on %s (cors: %s)" %
        (VERSION, ",".join(":%d" % p for p in LISTEN_PORTS), ",".join(ALLOWED_ORIGINS)))
    threading.Thread(target=sync_loop, daemon=True).start()
    log("결제취소 자동 동기화: %d초마다 최근 %d시간 paid 결제 대조 · 웹훅 서명 %s" %
        (SYNC_SECONDS, SYNC_HOURS, "검증 켬" if WEBHOOK_SECRET else "미설정(포트원 API 재확인으로 검증)"))
    try:
        while True:
            time.sleep(3600)
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
