# memory/topics/kuji-business/docs/site.md 반영용 패치 (2026-12-07 v4.6.85)

이 파일은 서브에이전트가 `memory/` 쓰기 권한이 없어 직접 반영하지 못한 내용이다. 메인 에이전트가 `memory/topics/kuji-business/docs/site.md` 최상단 상태 문단에 아래를 반영한다.

## 1) 배포 버전 문단 갱신

```markdown
2026-12-07 09:50 확인 라이브는 **`v4.6.85`**(커밋 `04148d9`), 결제 서버는 **`kjpay-api v1.1.3`**(`/health` ok·portone·db true)이다.
v4.6.84 = 보관 30일 자동 전환, v4.6.85 = **iOS Safari '자동 로그아웃' 수정**(세션 유지).
```

## 2) 알려진 함정에 추가

```markdown
- **iOS Safari 자동 로그아웃(v4.6.85에서 수정)** — 원인은 세션 만료가 아니라 `Backend.init()` 의 연결 프로브 실패 시 `mode='local'` 로 강등되어 **로그인 세션이 없는 데모 화면**을 그리던 것이었다. 수정 후에는 ① 데모 강등은 Supabase 설정이 없을 때만, ② 연결 실패는 상단 '연결 지연 · 다시 시도' 배너로만 표시, ③ 앱 시작·`visibilitychange`·`pageshow(bfcache)`·`online` 마다 `resolveSession()` 으로 조용히 세션 복원(만료 시 `refreshSession()`), ④ 일시적 네트워크 오류는 '세션 없음'으로 단정하지 않고 `state.me` 를 유지, ⑤ `_signedOutByUser` 로 사용자가 누른 로그아웃·탈퇴에서만 세션 삭제. supabase-js 클라이언트는 앱당 1개만 생성(refresh token 회전 충돌 방지). **Supabase 대시보드 설정은 건드리지 않았다.**
- **로그아웃 확인 지점** — 로그아웃 후 새로고침해도 다시 로그인되지 않아야 한다(자동 복원이 되살리면 안 됨). 2026-12-07 실계정으로 확인 완료.
- **볼트 `kujiking.co.kr` 비밀번호** — 2026-12-07 08:40 문서에 '낡아서 로그인 실패'로 적혀 있었으나, 09:50 현재 볼트 값으로 정상 로그인됐다(계정 `나야나야나`/`nowon7607@naver.com`, 관리자). 낡은 값이 아니다.
```

## 3) 검증 도구

```markdown
- `qa_session_1207/qa_session.py` — iOS Safari 세션 유지 회귀(26개 체크, 읽기 전용). `python3 qa_session_1207/qa_session.py --base https://kujiking.co.kr` 로 라이브 확인, `--local` 은 로컬 빌드. Supabase 호스트 차단으로 '네트워크 끊김'을 재현한다(데모 강등·비로그인 깜빡임·토큰 보존·bfcache 복귀 검사). v4.6.84 라이브에서는 11 FAIL(버그 재현), v4.6.85에서는 26 PASS.
```
