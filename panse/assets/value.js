/* 판세 타겟 가치 패널 — 각 탭 첫 화면에 "들어오자마자 알고 싶은 것"을 먼저 */
(function () {
  'use strict';
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function enc(s) { return encodeURIComponent(s); }
  var css = '.va-panel{border:1px solid #111111;background:#FFFFFF;margin:18px 0;padding:18px}' +
    '.va-panel h3{margin:0 0 4px;font-size:19px}.va-q{font-size:14px;color:#33332F;margin:0 0 12px}' +
    '.va-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px}' +
    '.va-card{border:1px solid #E3E3DE;padding:12px;background:#FFFFFF}.va-card h4{margin:0 0 8px;font-size:13px;letter-spacing:.02em}' +
    '.va-row{display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-top:1px dotted #E3E3DE;font-size:13px}' +
    '.va-row a{color:#111111;text-decoration:none;font-weight:600}.va-row a:hover{text-decoration:underline}' +
    '.va-num{white-space:nowrap;color:#111111;font-weight:700}.va-sub{font-size:12px;color:#787872;margin-top:8px;line-height:1.5}' +
    '.va-kpis{display:flex;flex-wrap:wrap;gap:18px;margin:10px 0}.va-kpi b{font-size:22px;display:block}.va-kpi span{font-size:12px;color:#787872}' +
    '.va-bar{height:8px;background:#F3F3EF;margin:4px 0 8px}.va-bar i{display:block;height:100%;background:#057A39}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function rows(items) {
    return items.map(function (it) {
      return '<div class="va-row"><span>' + it[0] + '</span><span class="va-num">' + esc(it[1]) + '</span></div>';
    }).join('');
  }
  function orgLink(name) { return '<a href="#org/' + enc(name) + '">' + esc(name) + '</a>'; }
  function compLink(name) { return '<a href="#company/' + enc(name) + '">' + esc(name) + '</a>'; }
  function panel(id, title, q, inner) {
    var sec = document.getElementById('view-' + id); if (!sec || sec.querySelector('.va-panel')) return;
    var head = sec.querySelector('.view-head');
    var div = document.createElement('div'); div.className = 'va-panel';
    div.innerHTML = '<h3>' + esc(title) + '</h3><p class="va-q">' + esc(q) + '</p>' + inner;
    if (head && head.nextSibling) sec.insertBefore(div, head.nextSibling); else sec.insertBefore(div, sec.firstChild);
  }
  function kpis(items) {
    return '<div class="va-kpis">' + items.map(function (i) {
      return '<div class="va-kpi"><b>' + esc(i[0]) + '</b><span>' + esc(i[1]) + '</span></div>';
    }).join('') + '</div>';
  }

  fetch('data/density.json' + (window.PANSE_V ? '?v=' + window.PANSE_V : ''), { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (d) {
    var cs = d.companies.stats;
    /* 기업 포트폴리오 — 타겟 첫 질문: 내 회사가 돈 내는 협회가 우리한테 불리한 입장 냈나 */
    panel('companies', '먼저 볼 것 — 내 회사 충돌 경보',
      '기업 대외협력이 들어오자마자 묻는 것: 우리 회사가 속한 협회가 어느 쟁점에 반대·수정요구 입장을 냈나. 단체 입장은 기업 입장이 아닙니다.',
      kpis([[fmt(cs.companies) + '곳', '연결 기업'], [fmt(cs.withAgainstOrg) + '곳', '소속 단체 반대 입장 보유'], [fmt(cs.multi2) + '곳', '2개 이상 단체'], [fmt(cs.listed) + '곳', '상장·주가 연결']]) +
      '<div class="va-grid">' +
      '<div class="va-card"><h4>소속 단체 반대 입장 많은 기업</h4>' + rows(d.companies.conflict.slice(0, 8).map(function (c) {
        return [compLink(c.name) + ' <small>' + esc(c.orgs.slice(0, 2).join(' · ')) + '</small>', '반대 ' + c.againstN + '건'];
      })) + '<p class="va-sub">기업명을 누르면 프로파일에서 단체별 입장 원문을 확인합니다.</p></div>' +
      '<div class="va-card"><h4>협회 포트폴리오 넓은 기업</h4>' + rows(d.companies.multi.slice(0, 8).map(function (c) {
        return [compLink(c.name), c.orgN + '개 단체'];
      })) + '<p class="va-sub">상위 100곳 단체 전수조사 기준입니다. 단체가 늘면 간선도 늘어납니다.</p></div>' +
      '<div class="va-card"><h4>회장사·임원 관계 많은 기업</h4>' + rows(d.companies.execTop.slice(0, 8).map(function (c) {
        return [compLink(c.name), '임원 관계 ' + c.execN + '건'];
      })) + '<p class="va-sub">회비보다 의결·임원 파견이 실제 영향력입니다.</p></div>' +
      '<div class="va-card"><h4>회비 추정 상위 (부분합계)</h4>' + rows(d.companies.feeTop.slice(0, 8).map(function (c) {
        return [compLink(c.n), (c.hi / 10000).toLocaleString() + '만원'];
      })) + '<p class="va-sub">추정입니다. 추정 불가 단체는 제외한 부분합계라 실제보다 작습니다.</p></div>' +
      '</div>');

    /* 단체 DB — 협회 실무자 첫 질문: 우리 단체랑 비슷한 곳, 경쟁 단체는 뭘 했나 */
    panel('orgs', '먼저 볼 것 — 밀도 높은 단체부터',
      '협회 실무자가 묻는 것: 어느 단체가 기업·입장·사람 데이터가 실제로 차 있나. 이름만 있는 등록부 층과 구분해서 봅니다.',
      '<div class="va-grid"><div class="va-card"><h4>기업·입장·사람 연결 많은 단체</h4>' + rows(d.orgs.top.slice(0, 10).map(function (o) {
        return [orgLink(o.name), '기업 ' + o.companies + ' · 입장 ' + o.stances + ' · 사람 ' + o.people];
      })) + '</div>' +
      '<div class="va-card"><h4>채움률 — 얄상한 곳을 숨기지 않습니다</h4>' + d.coverage.slice(0, 4).map(function (c) {
        return '<div class="va-row"><span>' + esc(c.layer) + ' ' + esc(c.label) + '</span><span class="va-num">' + (c.pct == null ? fmt(c.filled) + '건' : c.pct + '%') + '</span></div>' +
          (c.pct == null ? '' : '<div class="va-bar"><i style="width:' + Math.max(1, c.pct) + '%"></i></div>');
      }).join('') + '<p class="va-sub">등록부 층 8,439곳은 이름·분야 중심입니다. 검증 층부터 보는 게 맞습니다.</p></div></div>');

    /* 의안 — 로펌·의원실 첫 질문: 지금 의견 낼 수 있는 창구가 열렸나 */
    panel('bills', '먼저 볼 것 — 의견 낼 창구',
      '로펌과 의원실이 묻는 것: 입법예고가 진행 중인가, 어느 상임위에 계류가 쌓였나.',
      kpis([[fmt(d.bills.noticeN) + '건', '입법예고'], [fmt(d.bills.pendingN) + '건', '계류']]) +
      '<div class="va-grid"><div class="va-card"><h4>계류 많은 상임위</h4>' + rows(d.bills.byCommittee.slice(0, 8).map(function (x) {
        return [esc(x[0]), fmt(x[1]) + '건'];
      })) + '</div><div class="va-card"><h4>최근 의안</h4>' + rows(d.bills.recent.slice(0, 8).map(function (b) {
        return ['<a href="' + esc(b.url) + '" target="_blank" rel="noopener">' + esc(b.title.slice(0, 34)) + '</a>', esc(b.date)];
      })) + '<p class="va-sub">쟁점 태그는 37.8%만 붙어 있습니다. 조항 단위 코딩이 다음 채우기입니다.</p></div></div>');

    /* 입장 원장 — 첫 질문: 어디서 갈리나, 최근에 누가 움직였나 */
    panel('shifts', '먼저 볼 것 — 갈리는 쟁점과 최근 움직임',
      '모든 타겟이 묻는 것: 같은 쟁점에서 누가 찬성하고 누가 반대하나. 최근에 입장을 낸 단체는 어디인가.',
      '<div class="va-grid"><div class="va-card"><h4>단체 많이 붙은 쟁점</h4>' + rows(d.issues.hot.slice(0, 8).map(function (p) {
        return [esc(p.name.slice(0, 30)), p.orgN + '곳 · 반대 ' + p.against];
      })) + '</div><div class="va-card"><h4>최근 입장 (반대·수정요구·찬성)</h4>' + rows(d.issues.recentStances.slice(0, 8).map(function (s) {
        return [orgLink(s.org) + ' <small>' + esc(s.label) + ' · ' + esc(s.issue.slice(0, 22)) + '</small>', esc(s.date)];
      })) + '<p class="va-sub">입장 반전 확정은 아직 0건입니다. 후보 2건만 검수 중이라 단정하지 않습니다.</p></div></div>');

    /* 레이더 */
    panel('radar', '먼저 볼 것 — 오늘 돈 걸린 신호',
      '들어오자마자 묻는 것: 오늘 우리 회사·단체에 닿는 규제 신호가 있나. High 신호부터, 단체·기업 칩으로 바로 좁히세요.',
      '<p class="va-sub">뉴스 단체 매칭 31.4%, 기업 매칭 7.0%입니다. 매칭 안 된 뉴스는 제목 검색으로 찾으세요. 채우기 우선순위는 기업 엔티티 조인입니다.</p>');

    /* 관계망 */
    panel('graph', '먼저 볼 것 — 내 조직에서 시작하기',
      '그래프 전체를 보는 사람은 없습니다. 내 단체·기업을 검색해 중심 노드로 놓고 이웃부터 확장하세요.',
      '<p class="va-sub">노드 2,654개·간선 5,130개, 11개 차원입니다. 전체 관계망(노드 24,699·간선 21,137)의 공개 부분집합입니다.</p>');

    /* 횡단 분석 */
    panel('insights', '먼저 볼 것 — 돈 낼 이유',
      '횡단 분석은 무료 맛보기입니다. 유료 가치는 내 회사·단체 기준으로 좁힌 경보와 원장입니다.',
      '<div class="va-card"><h4>데이터 채움률 전체</h4>' + d.coverage.map(function (c) {
        return '<div class="va-row"><span>' + esc(c.layer) + ' — ' + esc(c.gap) + '</span><span class="va-num">' + (c.pct == null ? fmt(c.filled) + '건' : c.pct + '%') + '</span></div>';
      }).join('') + '</div>');

    /* 국회·사람·조사·작업실·BGOV */
    panel('assembly', '먼저 볼 것 — 조항 단위',
      '법률 이름으로 퉁치지 않습니다. 어느 조항이 어떻게 바뀌는지가 쟁점입니다. 조항 묶음 340개는 3개 법률 표본이라 전 법률 확장이 필요합니다.', '');
    panel('people', '먼저 볼 것 — 누구한테 닿나',
      '의원 301명 프로파일과 단체 사람 1,666행입니다. 개인 연락처는 담지 않습니다. 재산공개 보유 종목은 표본 9명만 수록됐고 전수 수집이 필요합니다.', '');
    panel('research', '먼저 볼 것 — 근거 층',
      '정책세미나 23,483건, 증인 쌍 29,173건, 위계 간선 616행입니다. 참석은 입장이 아니고, 질의 태도는 정책 입장이 아닙니다.', '');
    panel('workspace', '먼저 볼 것 — 내 경보 목록',
      '관심 단체·기업을 담아두면 스냅샷이 바뀔 때 대조합니다. 서버 저장은 아직 없고 이 브라우저에만 남습니다.', '');
    panel('bgov', '먼저 볼 것 — 추적과 디렉토리',
      '입법 추적 알림과 의원·단체 사람 통합 검색입니다. 지출 층은 나라장터 활용신청이 끝나야 채워집니다.', '');
  }).catch(function (e) { console.error('[panse] density load failed', e); });
})();
