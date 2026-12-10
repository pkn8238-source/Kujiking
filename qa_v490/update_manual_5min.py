#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""테스트 판(fc6745a3) 설명서(manual)의 '3분' 3곳을 '5분'으로 교체한다. (2026-12-10 기남 님 승인)

- 대상: boards.id = fc6745a3-8a41-4d23-8649-4d55df35633e, manual.summary / manual.notes[2] / manual.specs(결과 공개)
- 변경 전 manual 전체를 qa_v490/backup_manual_before_5min.json 으로 남긴 뒤 PATCH 한다.
- '3분'을 정확히 3곳에서 찾지 못하면 아무것도 바꾸지 않고 실패한다.
"""
import json
import os
import sys

import requests

HERE = os.path.dirname(os.path.abspath(__file__))
KEY_JSON = "/workspace/work/kujiking-auto-code/.supabase_service_key.json"
BOARD = "fc6745a3-8a41-4d23-8649-4d55df35633e"

d = json.load(open(KEY_JSON))
URL, KEY = d["url"].rstrip("/"), d["service_role_key"]
H = {"apikey": KEY, "Authorization": f"Bearer {KEY}", "Content-Type": "application/json",
     "Prefer": "return=representation"}


def find_hits(node, path=""):
    hits = []
    if isinstance(node, dict):
        for k, v in node.items():
            hits += find_hits(v, f"{path}.{k}" if path else k)
    elif isinstance(node, list):
        for i, v in enumerate(node):
            hits += find_hits(v, f"{path}[{i}]")
    elif isinstance(node, str) and "3분" in node:
        hits.append((path, node))
    return hits


r = requests.get(f"{URL}/rest/v1/boards", headers=H,
                 params={"id": f"eq.{BOARD}", "select": "id,title,manual"}, timeout=30)
r.raise_for_status()
row = r.json()[0]
manual = row["manual"]

before = find_hits(manual)
print("변경 전 '3분' 위치:", [p for p, _ in before])
for p, s in before:
    print("  -", p, "→", s)
if len(before) != 3:
    print(f"FAIL: '3분'이 {len(before)}곳 — 예상 3곳이 아니므로 중단합니다.")
    sys.exit(1)

bak = os.path.join(HERE, "backup_manual_before_5min.json")
with open(bak, "w", encoding="utf-8") as f:
    json.dump({"id": BOARD, "title": row.get("title"), "manual": manual}, f, ensure_ascii=False, indent=2)
print("백업:", bak)

# 문자열만 재귀적으로 '3분' → '5분'
def swap(node):
    if isinstance(node, dict):
        return {k: swap(v) for k, v in node.items()}
    if isinstance(node, list):
        return [swap(v) for v in node]
    if isinstance(node, str):
        return node.replace("3분", "5분")
    return node


new_manual = swap(manual)
left = find_hits(new_manual)
print("변경 후 남은 '3분':", [p for p, _ in left])
assert not left

up = requests.patch(f"{URL}/rest/v1/boards", headers=H,
                    params={"id": f"eq.{BOARD}"}, json={"manual": new_manual}, timeout=30)
print("PATCH", up.status_code)
if up.status_code not in (200, 201, 204):
    print(up.text[:800])
    sys.exit(1)

# 재조회 검증
chk = requests.get(f"{URL}/rest/v1/boards", headers=H,
                   params={"id": f"eq.{BOARD}", "select": "manual"}, timeout=30).json()[0]["manual"]
print("재조회 '3분' 남음:", [p for p, _ in find_hits(chk)])
print("summary:", chk["summary"])
print("notes[2]:", chk["notes"][2])
print("specs(결과 공개):", [s for s in chk["specs"] if s["k"] == "결과 공개"])
print("다른 키 보존:", sorted(chk.keys()) == sorted(manual.keys()), sorted(chk.keys()))
