/* =========================================================
   쿠지킹 KUJIKING — 관리자 화면 마크업 (v4.5.71)
   ---------------------------------------------------------
   · 관리자 계정(state.me.isAdmin === true)으로 확인된 뒤에만
     app.js 가 이 파일을 불러와 #adminView 안에 그립니다.
   · index.html · assets/app.js 에는 관리자 메뉴·관리자 화면 문구를
     두지 않습니다. (공개 소스만 보고 관리자 화면을 긁을 수 없게)
   ========================================================= */
window.KJ_ADMIN_HTML = `
    <div class="container page">
      <div class="page-head">
        <span class="eyebrow">OWNER ONLY</span>
        <h1>관리자</h1>
        <p class="page-desc">회원 쿠폰 지급, 판 구성, 배송/출고, 교환 코드 발급을 관리합니다.</p>
      </div>

      <div class="admin-panel" id="adminPanel" hidden>
        <div class="admin-topbar card">
          <div class="admin-tabs" role="tablist">
            <button class="admin-tab" data-admin-tab="members" role="tab">회원 · 쿠폰</button>
            <button class="admin-tab" data-admin-tab="cardpay" role="tab">💳 카드결제·쿠폰</button>
            <button class="admin-tab" data-admin-tab="codes" role="tab">코드 발급</button>
            <button class="admin-tab" data-admin-tab="shipping" role="tab">배송 · 출고</button>
            <!-- v4.6.19 — 🎁 굿즈 교환 배송 · 📦 미신청 보관중 실물을 배송·출고에서 꺼내 각자 탭으로 -->
            <button class="admin-tab" data-admin-tab="goodsShipping" role="tab">🎁 굿즈 배송 <span class="tab-count" id="goodsShippingTabCount" hidden>0</span></button>
            <button class="admin-tab" data-admin-tab="holding" role="tab">📦 보관중 실물 <span class="tab-count" id="holdingTabCount" hidden>0</span></button>
            <!-- v4.9.88 — 🔁 트레이드(실물 1:1·N:M 맞교환) 내역 -->
            <button class="admin-tab" data-admin-tab="exchange" role="tab">🔁 트레이드 내역</button>
            <button class="admin-tab" data-admin-tab="converts" role="tab">포인트 전환</button>
            <button class="admin-tab" data-admin-tab="notes" role="tab">✉️ 쪽지</button>
            <button class="admin-tab" data-admin-tab="goods" role="tab">굿즈 관리</button>
            <button class="admin-tab" data-admin-tab="boards" role="tab">판 관리</button>
            <button class="admin-tab" data-admin-tab="settings" role="tab">설정 · 연결</button>
          </div>
          <button class="btn btn-ghost btn-sm" data-action="admin-logout">로그아웃</button>
        </div>

        <!-- v4.6.47 — 실시간 접속자 (Supabase Presence) -->
        <div class="card admin-card presence-card" id="adminPresenceCard">
          <div class="presence-head">
            <h3><span class="presence-live-dot"></span> 실시간 접속자</h3>
            <span class="presence-meta" id="adminPresenceMeta">실시간 연결 중…</span>
          </div>
          <p class="presence-summary" id="adminPresenceSummary">현재 0명 접속 중 · 회원 0명 / 비회원 0명</p>
          <ul class="presence-list" id="adminPresenceList"><li class="presence-empty">접속자를 찾고 있어요.</li></ul>
          <p class="presence-note">손님 화면에는 보이지 않는 운영자 전용 정보입니다.</p>
        </div>

        <!-- 회원 · 쿠폰 -->
        <div class="admin-tab-panel" data-admin-panel="members">
          <div class="admin-stats" id="adminStats"></div>

          <div class="card admin-card">
            <div class="admin-card-head">
              <h2>회원 · 쿠폰 관리</h2>
              <div class="table-tools">
                <input id="memberSearch" class="input input-sm" type="search" placeholder="닉네임 · 이메일 · 전화 검색">
              </div>
            </div>
            <p class="muted small" style="margin:-6px 0 12px">지급은 <b>쿠폰 지급</b>, 미사용 쿠폰 정리는 <b>쿠폰 회수</b>, 굿즈 포인트는 <b>포인트 지급/차감</b>입니다. 회수한 쿠폰은 되돌릴 수 없습니다.</p>
            <div class="table-scroll">
              <table class="data-table" id="membersTable">
                <thead><tr><th>회원</th><th>연락처</th><th>쿠폰</th><th>포인트</th><th>뽑기</th><th>가입</th><th></th></tr></thead>
                <tbody></tbody>
              </table>
            </div>
            <div class="empty" id="membersEmpty" hidden><p>조건에 맞는 회원이 없어요.</p></div>
            <!-- v4.6.0 — 30명씩 끊어 보기 -->
            <div class="cp-more-wrap" id="membersMoreWrap" hidden>
              <button class="btn btn-outline btn-block" type="button" data-action="members-more" id="membersMore">더 보기</button>
            </div>
          </div>
        </div>

        <!-- v4.5.67 — 회원에게 1:1 쪽지 보내기 -->
        <div class="admin-tab-panel" data-admin-panel="notes">
          <div class="card admin-card">
            <div class="admin-card-head">
              <h2>회원에게 쪽지 보내기</h2>
              <span class="muted">보낸 쪽지는 회원의 쪽지함에 바로 들어갑니다.</span>
            </div>
            <form class="note-form" data-form="send-note" novalidate>
              <div class="field note-pick-field">
                <span>받는 회원</span>
                <input id="noteMemberSearch" class="input input-sm" type="search" placeholder="닉네임 · 이메일 · 전화 검색" autocomplete="off" spellcheck="false">
                <div class="note-pick-tools">
                  <label class="note-check"><input type="checkbox" id="notePickFiltered" data-action="note-pick-filtered"> 검색 결과 전체</label>
                  <button type="button" class="btn btn-ghost btn-sm" data-action="note-pick-clear">선택 비우기</button>
                  <label class="note-check note-check-all"><input type="checkbox" id="noteAllMembers" data-action="note-all"> 전체 회원에게 보내기</label>
                </div>
                <div class="note-pick-list" id="notePickList"></div>
                <p class="note-pick-sum" id="notePickSum">받는 회원 0명</p>
              </div>
              <label class="field"><span>제목</span><input name="title" type="text" maxlength="120" placeholder="예: 갸루 3탄 오픈 안내" autocomplete="off"></label>
              <label class="field"><span>내용</span><textarea name="body" rows="6" maxlength="4000" placeholder="회원에게 전할 내용을 적어 주세요."></textarea></label>
              <p class="form-error" data-role="note-error" role="alert"></p>
              <div class="note-send-row">
                <button class="btn btn-primary" type="submit" id="noteSendBtn">쪽지 발송</button>
                <span class="muted small" id="noteSendHint">제목·내용을 넣고 받는 회원을 고르면 바로 발송됩니다.</span>
              </div>
            </form>
          </div>

          <div class="card admin-card">
            <div class="admin-card-head">
              <h2>보낸 쪽지</h2>
              <button class="btn btn-outline btn-sm" type="button" data-action="admin-note-refresh">새로고침</button>
            </div>
            <div class="table-scroll">
              <table class="data-table" id="adminNotesTable">
                <thead><tr><th>받는 회원</th><th>제목</th><th>발송</th><th>읽음</th><th></th></tr></thead>
                <tbody></tbody>
              </table>
            </div>
            <div class="empty" id="adminNotesEmpty" hidden><p>보낸 쪽지가 없어요.</p></div>
            <p class="note-setup-hint" id="adminNotesHint" hidden>쪽지 표가 아직 없어요. Supabase SQL Editor에서 <b>kujiking_messages_sql.txt</b>를 실행한 뒤 <b>새로고침</b>을 눌러 주세요.</p>
            <div class="pager" id="adminNotesPager" hidden></div>
          </div>
        </div>

        <!-- 판 관리 -->
        <div class="admin-tab-panel" data-admin-panel="boards">
          <div class="card admin-card">
            <div class="admin-card-head">
              <h2>쿠지판</h2>
              <button class="btn btn-primary btn-sm" data-action="new-board">+ 새 판 만들기</button>
            </div>
            <!-- v4.9.91 — 판별 줄서기 장수 입력칸 상태 안내 (RPC 미생성 시 'SQL 1회 실행 후 사용 가능') -->
            <p class="admin-queue-hint" id="adminQueueHint" hidden></p>
            <div class="admin-board-list" id="adminBoardList"></div>
            <div class="pager" id="boardsPager" hidden></div>
          </div>

          <div class="card admin-card admin-danger-card">
            <div class="admin-card-head">
              <h2>전체 비우기</h2>
              <span class="muted">테스트로 만든 판과 뽑기 기록을 한 번에 지우고 새로 시작합니다.</span>
            </div>
            <p class="admin-danger-note">모든 판과 판매 기록(티켓·보관함·배송 요청)이 삭제됩니다. 회원 계정과 굿즈 포인트는 그대로 남습니다.</p>
            <button class="btn btn-danger btn-sm" type="button" data-action="clear-all-boards">🗑️ 모든 판 전체 비우기</button>
          </div>
        </div>

        <!-- 굿즈 관리 -->
        <div class="admin-tab-panel" data-admin-panel="goods">
          <div class="card admin-card">
            <div class="admin-card-head">
              <h2 id="goodsFormTitle">굿즈 등록</h2>
              <span class="muted">사진 · 상품명 · 필요 포인트 · 재고만 넣으면 바로 올라갑니다.</span>
            </div>
            <form class="goods-form" data-form="goods-form" novalidate>
              <input type="hidden" name="id" value="">
              <div class="goods-form-grid">
                <div class="field goods-photo-field">
                  <span>사진</span>
                  <div class="goods-photo">
                    <div class="goods-photo-prev is-empty" id="goodsPhotoPrev"><span aria-hidden="true">📷</span></div>
                    <div class="goods-photo-side">
                      <button type="button" class="btn btn-outline btn-sm upload-btn" data-action="pick-image" data-upload="goods">📷 사진 올리기</button>
                      <input type="file" accept="image/*" class="upload-file" data-upload="goods" hidden>
                      <input name="image" class="input input-sm" type="text" autocomplete="off" spellcheck="false" placeholder="사진 주소(자동 입력) 또는 이미지 경로">
                    </div>
                  </div>
                </div>
                <label class="field">
                  <span>상품명</span>
                  <input name="name" type="text" maxlength="60" required placeholder="예: 시바마루야 아크릴 스탠드">
                </label>
                <label class="field">
                  <span>필요 포인트 (P)</span>
                  <input name="points" type="number" min="1" max="1000000" step="1" inputmode="numeric" required placeholder="1200">
                </label>
                <label class="field">
                  <span>재고 수량</span>
                  <input name="stock" type="number" min="0" max="9999" step="1" inputmode="numeric" required value="1">
                </label>
                <label class="field field-wide">
                  <span>간단 설명 (선택)</span>
                  <input name="description" type="text" maxlength="100" placeholder="예: 높이 10cm · 아크릴 스탠드">
                </label>
              </div>
              <div class="form-actions">
                <button class="btn btn-primary" type="submit">등록하기</button>
                <button class="btn btn-outline" type="button" data-action="goods-form-reset" hidden>수정 취소</button>
              </div>
              <p class="form-error" data-role="goods-error" role="alert"></p>
            </form>
          </div>

          <div class="card admin-card">
            <div class="admin-card-head">
              <h2>등록된 굿즈</h2>
              <span class="muted" id="goodsAdminCount">0개</span>
            </div>
            <div class="goods-admin-list" id="goodsAdminList"></div>
            <div class="pager" id="goodsPager" hidden></div>
          </div>
        </div>

        <!-- 배송 · 출고 (v4.6.19 — 굿즈 교환 배송·보관중 실물은 아래 각자 탭으로 분리 · 여기엔 배송 요청만) -->
        <div class="admin-tab-panel" data-admin-panel="shipping">
          <div class="card admin-card">
            <div class="admin-card-head">
              <h2>배송 요청</h2>
              <span class="muted">받는 사람·주소 확인 후 운송장을 넣고 출고 완료로 바꿔 주세요.</span>
            </div>
            <div class="delivery-list" id="deliveryList"></div>
            <div class="pager" id="deliveryPager" hidden></div>
          </div>
        </div>

        <!-- v4.6.19 — 🎁 굿즈 교환 배송 (배송·출고에서 꺼낸 독립 탭) -->
        <div class="admin-tab-panel" data-admin-panel="goodsShipping">
          <div class="card admin-card" id="goodsOrderCard">
            <div class="admin-card-head">
              <h2>🎁 굿즈 교환 배송 <span class="badge" id="goodsOrderCount">0건 대기</span></h2>
              <span class="muted">포인트로 교환된 굿즈입니다. 경품 배송과 같은 방식으로 송장을 넣어 주세요.</span>
            </div>
            <div class="delivery-list" id="goodsOrderList"></div>
            <div class="pager" id="goodsOrderPager" hidden></div>
          </div>
        </div>

        <!-- v4.6.19 — 📦 미신청 보관중 실물 (아직 배송 신청 안 한 당첨 실물 · 관리자 확인용 독립 탭)
             v4.6.84 — 당첨일 + 30일 자동 포인트 전환: 20일 경과(🟡)·만료(🔴) 배지 + 필터 -->
        <div class="admin-tab-panel" data-admin-panel="holding">
          <div class="card admin-card" id="adminHoldingCard">
            <div class="admin-card-head">
              <h2>📦 미신청 보관중 실물 <span class="badge" id="adminHoldingCount">0건</span></h2>
              <span class="muted">당첨일로부터 30일이 지나면 자동으로 등급별 포인트로 전환됩니다. 만료 전에 회원에게 안내해 주세요.</span>
            </div>
            <div class="admin-keep-bar">
              <div class="admin-keep-filters" role="tablist" aria-label="보관 기간 필터">
                <button type="button" class="keep-filter is-on" data-action="holding-filter" data-keep="all" role="tab" aria-selected="true">전체 <em id="holdingFilterAll">0</em></button>
                <button type="button" class="keep-filter" data-action="holding-filter" data-keep="due20" role="tab" aria-selected="false">🟡 20일 경과 <em id="holdingFilterDue">0</em></button>
                <button type="button" class="keep-filter" data-action="holding-filter" data-keep="expired" role="tab" aria-selected="false">🔴 만료 <em id="holdingFilterExpired">0</em></button>
              </div>
              <button type="button" class="btn btn-outline btn-sm" data-action="admin-run-expiry" id="adminExpiryRun">지금 만료 처리</button>
            </div>
            <div class="admin-keep-alert" id="adminHoldingAlert" hidden></div>
            <div class="delivery-list" id="adminHoldingList"></div>
            <div class="pager" id="adminHoldingPager" hidden></div>
          </div>
        </div>

        <!-- v4.4.53 — 💎 포인트 전환 내역 (상품 → 포인트, 누가 바꿨는지) -->
        <div class="admin-tab-panel" data-admin-panel="converts">
          <div class="card admin-card" id="pointConvertCard">
            <div class="admin-card-head">
              <h2>💎 포인트 전환 내역
                <span class="badge" id="pointConvertCount">0건</span>
                <span class="badge pc-sum-badge" id="pointConvertSum">0P</span>
              </h2>
              <div class="table-tools">
                <input id="pcSearch" class="input input-sm" type="search" placeholder="회원 · 상품 검색">
                <button class="btn btn-outline btn-sm" type="button" data-action="download-point-converts">CSV(시트) 다운로드</button>
              </div>
            </div>
            <p class="muted small pc-intro">보관함에서 <b>실물 상품을 포인트로 바꾼</b> 내역입니다 — 누가, 어떤 판·등급·상품을, 몇 P로, 언제 바꿨는지 보입니다. 인형은 출고되지 않으니 재고에서 빼 두세요. P상 카드 전환은 목록에 표시하지 않습니다.</p>
            <div class="pc-views" role="tablist" aria-label="포인트 전환 보기 방식">
              <button type="button" class="pc-view is-on" data-action="pc-view" data-view="member" role="tab">회원별</button>
              <button type="button" class="pc-view" data-action="pc-view" data-view="recent" role="tab">최근순</button>
            </div>
            <div class="pc-members" id="pcMemberList"></div>
            <div class="delivery-list" id="pointConvertList"></div>
            <div class="pager" id="pointConvertPager" hidden></div>
          </div>
        </div>

        <!-- v4.5.24 — 💳 카드결제·쿠폰 (포트원 카드결제 1건 = 카드 1장 · 발급된 뽑기권까지)
             v4.5.33 — 스마트스토어 교환코드 발급분(건수·장수·금액)을 합계·내역에 함께 -->
        <div class="admin-tab-panel" data-admin-panel="cardpay">
          <div class="card admin-card cp-wrap">
            <div class="admin-card-head">
              <h2>💳 카드결제·쿠폰 <span class="badge" id="cpCountBadge">0건</span></h2>
              <button class="btn btn-outline btn-sm" type="button" data-action="cardpay-refresh">새로고침</button>
            </div>
            <p class="cp-intro">카드로 결제된 건과 그 결제로 발급된 뽑기권, 스마트스토어로 나간 교환코드 발급분을 한 건씩 맞춰 봅니다. 교환코드 금액은 <b>스마트스토어 실결제액</b>(상품 결제 + 배송비)이고, 실결제 정보가 없는 코드만 장수 × 판 가격으로 추정합니다.</p>
            <div class="cp-ranges" role="tablist" aria-label="기간 선택">
              <button type="button" class="cp-range is-on" data-action="cardpay-range" data-range="today" role="tab" aria-selected="true">오늘</button>
              <button type="button" class="cp-range" data-action="cardpay-range" data-range="7d" role="tab" aria-selected="false">최근 7일</button>
              <button type="button" class="cp-range" data-action="cardpay-range" data-range="all" role="tab" aria-selected="false">전체</button>
            </div>
            <div class="cp-sum" id="cpStats"></div>
            <p class="cp-allnote" id="cpAllNote"></p>
            <div class="cp-filters" role="tablist" aria-label="내역 종류">
              <button type="button" class="cp-filter is-on" data-action="cardpay-filter" data-filter="all" role="tab" aria-selected="true">전체</button>
              <button type="button" class="cp-filter" data-action="cardpay-filter" data-filter="pay" role="tab" aria-selected="false">카드결제</button>
              <button type="button" class="cp-filter" data-action="cardpay-filter" data-filter="code" role="tab" aria-selected="false">교환코드</button>
            </div>
            <div class="cp-list" id="cpList"></div>
            <!-- v4.5.98 — 30건씩 끊어 보기 -->
            <div class="cp-more-wrap" id="cpMoreWrap" hidden>
              <button class="btn btn-outline btn-block" type="button" data-action="cardpay-more" id="cpMore">더 보기</button>
            </div>
            <div class="empty" id="cpEmpty" hidden><p></p></div>
            <p class="cp-error" id="cpError" hidden role="alert"></p>
            <p class="cp-foot-note" id="cpFootNote"></p>
          </div>
        </div>

        <!-- 코드 발급 -->
        <div class="admin-tab-panel" data-admin-panel="codes">
          <div class="card admin-card">
            <div class="admin-card-head">
              <h2>교환 코드 발급</h2>
              <span class="muted">1회용 · 발급 즉시 사용 가능 · 코드당 장수 설정</span>
            </div>
            <div class="code-gen">
              <label class="field">
                <span>대상 판</span>
                <select id="genBoard" class="input"></select>
              </label>
              <div class="field">
                <span>코드 1개당 뽑기권</span>
                <div class="qty-row">
                  <button type="button" class="btn btn-outline btn-sm qty-btn" data-action="gen-qty" data-qty="1">1장</button>
                  <button type="button" class="btn btn-outline btn-sm qty-btn" data-action="gen-qty" data-qty="5">5장</button>
                  <button type="button" class="btn btn-outline btn-sm qty-btn" data-action="gen-qty" data-qty="10">10장</button>
                  <span class="gen-qty-manual">
                    <input id="genQty" class="input input-sm gen-qty-input" type="number" min="1" max="100" step="1" inputmode="numeric" value="1" aria-label="코드 1개당 뽑기권 장수 직접 입력">
                    <em>장 직접 입력</em>
                  </span>
                </div>
                <em class="field-hint">예) 5장으로 발급한 코드 1개 → 손님이 코드를 한 번 넣으면(로그인 후) 뽑기권 5장이 한꺼번에 들어옵니다. 1장 코드는 지금처럼 그 자리에서 바로 개봉됩니다. (1~100장)</em>
              </div>
              <div class="field">
                <span>발급 수량</span>
                <div class="qty-row">
                  <button type="button" class="btn btn-outline btn-sm" data-action="gen-codes" data-count="1">1개</button>
                  <button type="button" class="btn btn-outline btn-sm" data-action="gen-codes" data-count="5">5개</button>
                  <button type="button" class="btn btn-outline btn-sm" data-action="gen-codes" data-count="10">10개</button>
                </div>
              </div>
            </div>
            <div class="gen-result" id="genResult" hidden></div>
          </div>

          <div class="card admin-card">
            <div class="admin-card-head">
              <h2>발급된 코드</h2>
              <div class="table-tools">
                <select id="codeFilter" class="input input-sm" aria-label="상태 필터">
                  <option value="all">전체</option>
                  <option value="unused">미사용</option>
                  <option value="used">사용</option>
                  <option value="revoked">환불 회수</option>
                </select>
                <input id="codeSearch" class="input input-sm" type="search" placeholder="코드 · 사용자 검색">
                <button class="btn btn-outline btn-sm" data-action="download-codes">CSV</button>
              </div>
            </div>
            <div class="table-scroll">
              <table class="data-table" id="codesTable">
                <thead><tr><th>코드</th><th>상태</th><th>사용자</th><th>장수</th><th>대상 판</th><th>발급</th><th>사용</th><th></th></tr></thead>
                <tbody></tbody>
              </table>
            </div>
            <div class="empty" id="codesEmpty" hidden><p>발급된 코드가 없어요. 위에서 바로 발급해 보세요.</p></div>
            <div class="pager" id="codesPager" hidden></div>
          </div>
        </div>

        <!-- 설정 · 연결 -->
        <div class="admin-tab-panel" data-admin-panel="settings">
          <div class="card admin-card" id="backendCard"></div>

          <div class="card admin-card" id="ytLiveCard">
            <div class="admin-card-head">
              <h2>유튜브 라이브 연결</h2>
              <span class="badge badge-live" id="ytLiveStateBadge" hidden>상단 버튼 표시 중</span>
            </div>
            <p class="muted">유튜브 채널 주소나 <code>@핸들</code>을 넣으면 상단의 <b>라이브</b> 버튼이 그 채널의 라이브 화면(<code>/live</code>)으로 연결됩니다. 저장하면 앱을 다시 올리지 않아도 모든 방문자에게 바로 적용돼요.</p>
            <form class="yt-live-form" data-form="save-youtube" novalidate>
              <label class="field">
                <span>유튜브 채널 · 라이브 주소</span>
                <input name="url" type="text" inputmode="url" autocomplete="off" spellcheck="false" placeholder="@kujiking 또는 https://www.youtube.com/@kujiking/live">
                <em class="field-hint">@핸들만 넣어도 <code>https://www.youtube.com/@핸들/live</code> 로 자동 변환됩니다. 영상 주소(watch?v=)는 그대로 열립니다.</em>
              </label>
              <label class="switch-row">
                <input type="checkbox" name="enabled" value="1">
                <span class="switch-track" aria-hidden="true"></span>
                <span class="switch-text">상단에 <b>라이브</b> 버튼 표시</span>
              </label>
              <div class="yt-live-preview" id="ytLivePreview"></div>
              <div class="form-actions">
                <button class="btn btn-primary" type="submit">저장</button>
                <button class="btn btn-outline" type="button" data-action="test-youtube-live">새 창에서 열어보기</button>
              </div>
              <p class="form-error" id="ytLiveError" role="alert"></p>
            </form>
            <details class="yt-live-sql" id="ytLiveSql">
              <summary>SQL로 직접 저장하기 (서버 권한 오류가 날 때)</summary>
              <p class="muted small">관리자 로그인이 아닌 상태에서는 저장이 막힐 수 있어요. 그때는 Supabase SQL Editor 에 아래를 붙여넣고 Run 하면 됩니다.</p>
              <pre id="ytLiveSqlCode"></pre>
              <button class="btn btn-outline btn-sm" type="button" data-action="copy-youtube-sql">SQL 복사</button>
            </details>
          </div>

          <div class="card admin-card" id="csCard">
            <div class="admin-card-head">
              <h2>고객센터 · 홈 공지 · 배송비 설정</h2>
              <span class="badge" id="csStateBadge" hidden>카카오톡 상담 연결됨</span>
            </div>
            <p class="muted">홈 화면 맨 위 공지 문구와 카카오톡 채널 1:1 상담 주소, 배송비·포인트 안내 문구를 정합니다. 저장하면 앱을 다시 올리지 않아도 홈·푸터·이용 안내·내 보관함·배송 신청 창에 바로 적용돼요.</p>
            <form class="cs-form" data-form="save-cs" novalidate>
              <label class="field">
                <span>📣 홈 상단 공지 문구</span>
                <input name="homeNotice" type="text" maxlength="120" autocomplete="off" placeholder="🎁 공식 오픈톡방 입장 시 3,000P 지급!">
                <em class="field-hint">홈 화면 맨 위 띠에 나갑니다(최대 120자). 주소(https://...)를 넣으면 누르면 열리는 링크가 돼요(오픈톡 주소는 '톡방 입장하기'로 표시). 비워 두면 기본 공지로 돌아가요.</em>
              </label>
              <label class="field">
                <span>카카오톡 채널 1:1 상담 주소</span>
                <input name="kakao" type="text" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://pf.kakao.com/_xnxhmvX/chat">
                <em class="field-hint">지금은 쿠지킹 카카오톡 채널(https://pf.kakao.com/_xnxhmvX/chat)이 연결돼 있어요. 비워 두면 다시 “연결 중” 안내가 나갑니다.</em>
              </label>
              <label class="field">
                <span>배송비 · 포인트 안내 문구</span>
                <textarea name="shipping" rows="2" maxlength="160" placeholder="보관함 배송 신청 1건당 4,000P가 차감됩니다 (택배비 4,000원 상당) · 포인트가 부족하면 신청할 수 없어요"></textarea>
                <em class="field-hint">비워 두면 기본 문구가 나가요. 줄바꿈 없이 한 줄로 보입니다.</em>
              </label>
              <div class="cs-live-preview" id="csPreview"></div>
              <div class="form-actions">
                <button class="btn btn-primary" type="submit">저장</button>
                <button class="btn btn-outline" type="button" data-action="test-kakao">카카오톡 상담 열어보기</button>
              </div>
              <p class="form-error" id="csError" role="alert"></p>
            </form>
            <details class="cs-sql" id="csSql">
              <summary>SQL로 직접 저장하기 (서버 권한 오류가 날 때)</summary>
              <p class="muted small">관리자 로그인이 아닌 상태에서는 저장이 막힐 수 있어요. 그때는 Supabase SQL Editor 에 아래를 붙여넣고 Run 하면 됩니다.</p>
              <pre id="csSqlCode"></pre>
              <button class="btn btn-outline btn-sm" type="button" data-action="copy-cs-sql">SQL 복사</button>
            </details>
          </div>


          <div class="card admin-card">
            <div class="admin-card-head"><h2>데이터 백업</h2></div>
            <p class="muted" id="backupNote">모든 판·회원·쿠폰·뽑기 내역을 JSON으로 백업하거나 복원할 수 있습니다.</p>
            <div class="btn-row">
              <button class="btn btn-primary" data-action="export-data">JSON 내보내기</button>
              <label class="btn btn-outline file-btn">
                JSON 가져오기
                <input type="file" accept="application/json,.json" id="importFile" hidden>
              </label>
              <button class="btn btn-danger-ghost" data-action="wipe-data">전체 초기화</button>
            </div>
            <p class="storage-info" id="storageInfo"></p>
          </div>
        </div>

        <!-- v4.9.88 — 🔁 트레이드(실물 1:1·N:M 맞교환) 내역. 내용은 assets/exchange.js 가 그린다 -->
        <div class="admin-tab-panel" data-admin-panel="exchange">
          <div class="card admin-card">
            <div id="adminExchangeRoot"></div>
          </div>
        </div>
      </div>
    </div>
`;
