# assets/raid — 토벌전 공개 연출 자산 (v4.7.2)

## 카드 뒷면 `cardback.jpg` / `cardback_sm.webp`
- 생성: `images` CLI (Image gen) · 프롬프트
  > Premium collectible trading card BACK design, vertical portrait orientation, black obsidian surface with ultra-fine brushed metal texture, elegant thin gold foil art-deco ornamental border, symmetrical geometric radiant emblem in the center with a subtle diamond shape, faint iridescent holographic sheen along the edges, dark luxury Japanese TCG card sleeve style, crisp sharp gold lines, flat front view, centered composition, no text, no letters, no words, no logos, no cartoon characters, no mascots, cinematic studio lighting, extremely high detail
- 후처리(Pillow): 5:7 크롭 → 바깥 3.4% 컷(무지갯빛 테두리 제거) → 가장자리 비네트(어둡게) → 대비/채도 보정 → 언샤프 → 벡터 금빛 헤어라인 프레임.
- 글자/로고는 이미지에 넣지 않았다(뭉개짐 방지). `KUJIKING` 워드마크와 카드 번호는 CSS 텍스트로 얹는다.

## 효과음 `assets/sfx/*.mp3`
출처: **Mixkit** (https://mixkit.co) — *Mixkit Sound Effects Free License* (상업적 이용 무료, 출처 표기 불필요, 단독 재판매·재배포 금지).
원본 프리뷰 ID와 가공 내용:

| 파일 | Mixkit ID · 원제 | 가공 |
|---|---|---|
| shuffle.mp3 | 3175 · Thin metal card deck shuffle | 2.0s, 하이패스 90Hz, 페이드 |
| deal.mp3 | 2001 · Poker card placement | 0.19s로 잘라 페이드 |
| flick.mp3 | 2002 · Poker card flick | 0.22s로 잘라 페이드 |
| charge.mp3 | 790 · Cinematic trailer riser | 2.55s, 페이드 |
| subdrop.mp3 | 2299 · Short bass hit + 788 · Big cinematic impact | 서브 + 저역 붐 레이어 |
| crack.mp3 | 677 · Cinematic glass hit suspense + 871 · Fairy magic sparkle | 1.7s, 균열 + 글리터 |
| open.mp3 | 1485 · Metal hit woosh | 0.48s |
| sparkle.mp3 | 871 · Fairy magic sparkle | 1.3s |
| glitter.mp3 | 867 · Fairy glitter | 2.2s |
| holo.mp3 | 2350 · Magic sparkle whoosh | 2.2s |
| swoosh.mp3 | 1491 · Arrow whoosh | 1.05s |
| finale.mp3 | 2067 · Casino bling achievement + 600 · Achievement bell | 4.0s 레이어 |
| ambience.mp3 | 3081 · Dark cinematic room tone | 20s, 저역만 남겨 15dB 낮춤 |

### 직접 합성한 소리 (v4.7.2 · `demo/make_sfx_v3.py`)
외부 라이선스 없이 numpy 로 합성했다. 다시 만들려면 `python3 demo/make_sfx_v3.py`.

| 파일 | 소리 | 쓰는 곳 |
|---|---|---|
| heart.mp3 | 0.46s 심장 박동(lub-dub, 96→42Hz) | 승격 전 뜸 들이기 — 단계마다 간격이 짧아진다 |
| click.mp3 | 0.17s 금속 슬리브 '찰칵' | 블루/레드/골드 승격 순간 |
| glitch.mp3 | 0.19s 디지털 지직(게이트 노이즈) | 승격 순간의 화면 글리치 |
| shock.mp3 | 1.3s 서브 드롭 + 공기 충격파 | 0.4초 정적 뒤 '쾅!' |

브라우저 재생: `assets/app.js` 의 `rdAudio*` / `rdPlay()` 가 Web Audio 로 미리 디코딩해 0ms 재생한다.
데모 영상의 오디오는 같은 파일·같은 게인으로 `demo/run_reveal_v2.py` 가 오프라인 믹싱한다.

## v4.7.2 — 쪼기 연출 v3 (2026-12-08)

유저 피드백으로 연출을 갈아엎었다. 지그재그 번개 균열(`rd-cracks`)은 코드·CSS 모두 제거.

1. **밀당** — 카드는 실버(무채색)로 올라와 0.5초간 아무 일도 없다. 이후 [찰칵] 블루 → [찰칵] 레드 → [찰칵] 골드로 단계가 훅 뛴다(글리치 + 섬광). 상태 문구도 같이 바뀐다: `음… 실버?` → `어? 뭐지…` → `레드?!` → `골드—!`
2. **심박 가속 + 엿보기** — 승격할수록 떨림·박동 간격이 짧아지고(0.86s → 0.30s), 박동마다 카드가 1~10px 들썩이며 뒤에서 등급 색 빛이 새어나온다(`.rd-peekglow`, `::before` 빛줄).
3. **푸춘 → 쾅** — 히트 카드는 박동이 최고조일 때 0.4초 완전 정적(빛·소리 모두 차단, `__silence` 큐) → 충격파 링 2겹 + 3D 턴 오픈 + 홀로그램 스윕 + 파티클. 하위상은 블루에서 툭 열려 대비가 크다.
4. **2번째 카드 버그** — 복귀(flyback) 애니메이션이 끝난 뒤 `getAnimations().cancel()` 이 `oncancel` 을 다시 불러 무대를 숨기던 문제. 콜백을 단일 실행(`rdOnce`)으로 감쌌다.

검증: `python3 demo/run_reveal_v3.py` → `demo/out/raid_reveal_v3_hq.mp4`(1080×1920, 30fps, 14.2s, Mixkit+합성음 믹싱), `demo/shots_v3/scene_*.png`.
(이 컨테이너에서는 브라우저 라이브러리 경로가 필요하다: `LD_LIBRARY_PATH=/workspace/.browser-libs/root/usr/lib/x86_64-linux-gnu python3 demo/run_reveal_v3.py`)
프레임 시각은 화면 왼쪽 검정 띠의 흰 막대로 읽는다(CDP 타임스탬프가 실제 페인트와 어긋나서). 막대는 인코딩 때 잘라낸다.
