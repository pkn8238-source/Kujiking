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

보안
  · Authorization: Bearer <supabase access token> 필수 → /auth/v1/user 로 실제 user.id 확인
  · 금액은 클라이언트 값을 쓰지 않고 DB(boards.price)로 다시 계산
  · kj_payments(payment_id PK) 로 재생(replay) 차단
  · CORS 는 kujiking.co.kr 만 허용
"""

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
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

VERSION = "1.0.0"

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

DELIVERY_FEE = 4000          # 택배비(원)
MIN_CARD = 1000              # KG이니시스 최소 카드결제액(원)
MAX_QTY = 50                 # 1회 최대 구매 장수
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
    def __init__(self, status, code, message):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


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
    if qty > left:
        raise ApiError(400, "not_enough", "남은 %d장보다 많이 살 수 없습니다." % left)

    amount = int(board.get("price") or 0) * qty
    if amount <= 0:
        raise ApiError(400, "bad_amount", "판 가격이 올바르지 않습니다.")

    pay = verify_portone(pid, amount, "주문")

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

    def err(self, status, code, message):
        self.reply(status, {"ok": False, "error": code, "message": message})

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
                                    "endpoints": ["/health", "/api/pay/issue-coupons", "/api/pay/delivery"]})
        return self.err(404, "not_found", "없는 주소입니다.")

    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path
        if path not in ("/api/pay/issue-coupons", "/api/pay/delivery"):
            return self.err(404, "not_found", "없는 주소입니다.")

        origin = self.headers.get("Origin") or ""
        if origin and origin not in ALLOWED_ORIGINS:
            return self.err(403, "cors", "허용되지 않은 출처입니다.")
        if not rate_ok(self.headers.get("X-Forwarded-For", "").split(",")[0].strip() or self.client_address[0]):
            return self.err(429, "rate_limited", "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.")

        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_BODY:
            return self.err(400, "bad_body", "요청 내용이 없거나 너무 큽니다.")
        raw = self.rfile.read(length)
        body = _json_or_none(raw)
        if not isinstance(body, dict):
            return self.err(400, "bad_json", "요청 형식이 올바르지 않습니다.")

        uid, why = self.auth_uid()
        if not uid:
            return self.err(401, "unauthorized",
                            "로그인이 필요합니다." if why == "no_token" else "로그인 정보가 만료되었습니다. 다시 로그인해 주세요.")

        try:
            if path == "/api/pay/issue-coupons":
                out = issue_coupons(uid, body)
            else:
                out = request_delivery(uid, body)
            return self.reply(200, out)
        except ApiError as e:
            log("api error %s uid=%s %s %s" % (path, uid, e.code, e.message))
            return self.err(e.status, e.code, e.message)
        except Exception:
            log("api exception %s\n%s" % (path, traceback.format_exc()))
            return self.err(500, "server_error", "결제 확인 중 오류가 났습니다. 잠시 후 다시 시도해 주세요.")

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
    for port in LISTEN_PORTS:
        srv = ThreadingHTTPServer(("0.0.0.0", port), Handler)
        srv.daemon_threads = True
        srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
        servers.append(srv)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
    log("kujiking-pay %s listening on %s (cors: %s)" %
        (VERSION, ",".join(":%d" % p for p in LISTEN_PORTS), ",".join(ALLOWED_ORIGINS)))
    try:
        while True:
            time.sleep(3600)
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
