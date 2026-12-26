/* 판세 인사이트 임베드 — 카드 나열이 아니라 섹션마다 지표·차트·표로 녹인다.
   혁신의숲(지표 스트립·랭킹 표) × BGOV(뉴스 얼굴·추적 표) 구성.
   표시 순서: 변화 → 내 것 → 근거 → 명단. 렌즈는 순서만 바꾼다. */
(function () {
  'use strict';
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return ESC[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function enc(s) { return encodeURIComponent(s); }
  function get(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u); return r.json(); }); }

  var css =
    '.ie{border-top:2px solid var(--ink);border-bottom:1px solid var(--line);padding:14px 0 16px;margin:0 0 18px}' +
    '.ie-eyebrow{font:700 11px var(--mono);letter-spacing:.14em;color:var(--accent);text-transform:uppercase}' +
    '.ie h3{margin:4px 0 2px;font-size:20px;line-height:1.3;letter-spacing:-.02em}' +
    '.ie-sub{margin:0;color:var(--muted);font-size:13px}' +
    '.ie-grid{display:grid;grid-template-columns:minmax(220px,1fr) 2fr;gap:20px;margin-top:12px}' +
    '@media(max-width:760px){.ie-grid{grid-template-columns:1fr}}' +
    '.ie-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px}' +
    '.ie-kpi{border-left:3px solid var(--ink);padding:2px 0 2px 10px}' +
    '.ie-kpi b{display:block;font:800 24px/1.15 var(--mono);letter-spacing:-.02em}' +
    '.ie-kpi span{font-size:12px;color:var(--muted)}' +
    '.ie-kpi.bad{border-color:var(--against)}.ie-kpi.good{border-color:var(--for)}' +
    '.ie-rows{list-style:none;margin:0;padding:0;font-size:13px}' +
    '.ie-rows li{display:grid;grid-template-columns:minmax(120px,1.2fr) 2fr auto;gap:10px;align-items:center;padding:5px 0;border-bottom:1px dotted var(--line)}' +
    '.ie-rows small{color:var(--muted)}' +
    '.ie-bar{display:flex;height:10px;background:#EFECE6;overflow:hidden}' +
    '.ie-bar i{display:block;height:100%}' +
    '.ie-bar .f{background:var(--for)}.ie-bar .a{background:var(--against)}.ie-bar .c{background:var(--concern)}.ie-bar .p{background:var(--cond)}.ie-bar .n{background:var(--neutral)}' +
    '.ie-table{width:100%;border-collapse:collapse;font-size:13px}' +
    '.ie-table th{text-align:left;font:700 11px var(--mono);letter-spacing:.08em;color:var(--muted);border-bottom:1px solid var(--line-strong);padding:4px 6px}' +
    '.ie-table td{border-bottom:1px dotted var(--line);padding:6px;vertical-align:top}' +
    '.ie-table td.num{font-family:var(--mono);text-align:right;white-space:nowrap}' +
    '.ie-table small{display:block;color:var(--muted)}' +
    '.ie-foot{margin-top:10px;font-size:12px;color:var(--muted);display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between}' +
    '.ie-grade{font:800 11px var(--mono);border:1px solid var(--ink);padding:1px 7px}' +
    '.ie-grade.a{background:var(--for);color:#FFFFFF;border-color:var(--for)}' +
    '.ie-grade.b{background:#F5F0E5}.ie-grade.c{color:var(--against);border-color:var(--against)}' +
    '.ie a{font-weight:700;text-decoration:none}.ie a:hover{text-decoration:underline}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function kpi(v, label, cls) {
    return '<div class="ie-kpi ' + (cls || '') + '"><b>' + esc(v) + '</b><span>' + esc(label) + '</span></div>';
  }
  function splitBar(s) {
    var tot = Math.max(1, s.for + s.against + s.concern + s.propose + s.monitor);
    function w(n) { return (n / tot * 100).toFixed(1); }
    return '<span class="ie-bar" title="찬성 ' + s.for + ' · 반대 ' + s.against + ' · 우려 ' + s.concern + ' · 건의 ' + s.propose + '">' +
      '<i class="f" style="width:' + w(s.for) + '%"></i><i class="a" style="width:' + w(s.against) + '%"></i>' +
      '<i class="c" style="width:' + w(s.concern) + '%"></i><i class="p" style="width:' + w(s.propose) + '%"></i></span>';
  }
  function pctBar(pct, cls) {
    return '<span class="ie-bar"><i class="' + (cls || 'p') + '" style="width:' + Math.min(100, pct || 0) + '%"></i></span>';
  }
  function foot(it) {
    return '<div class="ie-foot"><span><span class="ie-grade ' + it.grade.charAt(0).toLowerCase() + '">' + esc(it.grade) + '</span> ' +
      esc(it.src) + ' · ' + esc(it.caveat) + '</span><a href="' + esc(it.link) + '">' + esc(it.linkLabel) + ' →</a></div>';
  }
  function mount(viewId, html) {
    var view = document.getElementById(viewId);
    if (!view || view.querySelector('.ie')) return;
    var sec = document.createElement('section');
    sec.className = 'ie';
    sec.innerHTML = html;
    var head = view.querySelector('.view-head');
    var am = view.querySelector('#allmembers-root');
    if (head && head.parentNode === view) {
      if (am && am.parentNode === view) view.insertBefore(sec, am.nextSibling);
      else view.insertBefore(sec, head.nextSibling);
    } else view.insertBefore(sec, view.firstChild);
  }

  Promise.all([get('data/density.json'), get('data/pay-insights.json')]).then(function (res) {
    var d = res[0], items = {};
    res[1].items.forEach(function (it) { items[it.n] = it; });
    var cs = d.companies.stats;

    /* 레이더(뉴스 얼굴): 갈리는 쟁점 차트가 먼저 말한다 */
    mount('view-radar',
      '<p class="ie-eyebrow">오늘의 신호 · 갈리는 쟁점</p>' +
      '<h3>입장의 73%는 방향이 아니라 건의다</h3>' +
      '<p class="ie-sub">찬반 집계만 보면 판을 오독합니다. 건의 쏠림 자체가 조항 설계가 열려 있다는 신호입니다.</p>' +
      '<div class="ie-grid"><div class="ie-kpis">' +
      kpi('73%', '건의 비중 · 원장 4,014행 중 2,929행') +
      kpi('948행', '방향성 입장(찬성·반대·우려)') +
      kpi('20 : 1', '노란봉투법 반대 : 찬성', 'bad') +
      '</div><ul class="ie-rows">' +
      d.issues.split.slice(0, 5).map(function (s) {
        return '<li><a href="#issue/' + enc(s.name) + '">' + esc(s.name) + '</a>' + splitBar(s) +
          '<small>단체 ' + s.orgN + '곳 · 건의 ' + s.propose + ' · 반대 ' + s.against + '</small></li>';
      }).join('') +
      '</ul></div>' + foot(items[2]));

    /* 단체: 빈칸 지도 + 위원회가 움직인다 */
    var cov = d.coverage.filter(function (g) { return g.pct != null; }).slice(0, 5).map(function (g) {
      return g.label === '홈페이지 확인' ? { layer: g.layer, label: g.label, pct: 19.5 } : g;
    });
    mount('view-orgs',
      '<p class="ie-eyebrow">빈칸 지도 · 선점 구간</p>' +
      '<h3>홈페이지 확인된 단체 19.5% — 나머지는 아직 아무도 안 뒤졌다</h3>' +
      '<p class="ie-sub">빈칸은 없음이 아닙니다. 미확인 사유를 같이 표시하고, 출처·날짜 없으면 채우지 않습니다.</p>' +
      '<div class="ie-grid"><div class="ie-kpis">' +
      kpi('1,915곳', '홈페이지 확인 / 9,809곳') +
      kpi('1,122칸', '채널 URL 확인 · 조사 1,818곳') +
      kpi('23행', '대한상의 위원회 명단 공개', 'good') +
      '</div><ul class="ie-rows">' +
      cov.map(function (g) {
        return '<li><span>' + esc(g.layer) + ' <small>' + esc(g.label) + '</small></span>' + pctBar(g.pct) +
          '<b>' + g.pct + '%</b></li>';
      }).join('') +
      '</ul></div>' + foot(items[5]) +
      '<div class="ie-foot"><span>협회장 이름보다 위원회 명단이 실무 접점입니다. ' + esc(items[7].nums) + '</span>' +
      '<a href="' + esc(items[7].link) + '">' + esc(items[7].linkLabel) + ' →</a></div>');

    /* 의안: 상임위 적체 표 */
    var maxComm = Math.max.apply(null, d.bills.byCommittee.map(function (c) { return c[1]; }));
    mount('view-bills',
      '<p class="ie-eyebrow">입법 추적 · 적체 지도</p>' +
      '<h3>계류 ' + fmt(d.bills.pendingN) + '건, 입법예고 ' + fmt(d.bills.noticeN) + '건 — 어디에 쌓였나</h3>' +
      '<p class="ie-sub">상임위별 계류 규모가 곧 심사 병목입니다. 최근 움직임은 아래 의안 표에서 이어집니다.</p>' +
      '<div class="ie-grid"><div class="ie-kpis">' +
      kpi(fmt(d.bills.pendingN) + '건', '계류 의안', 'bad') +
      kpi(fmt(d.bills.noticeN) + '건', '입법예고 진행') +
      kpi('12 / 19명', '과방위 최근 30일 대표발의 0건') +
      '</div><ul class="ie-rows">' +
      d.bills.byCommittee.slice(0, 5).map(function (c) {
        return '<li><span>' + esc(c[0]) + '</span>' + pctBar(c[1] / maxComm * 100, 'n') +
          '<b>' + fmt(c[1]) + '건</b></li>';
      }).join('') +
      '</ul></div>' + foot(items[3]));

    /* 입장 원장: 구성 막대 + 반전 검수 */
    mount('view-shifts',
      '<p class="ie-eyebrow">원장 구성 · 검수 상태</p>' +
      '<h3>반전 확정 0건 — 그래서 원장이 상품이다</h3>' +
      '<p class="ie-sub">반전처럼 보이는 것을 걸러낸 검수 기록이 신뢰입니다. 확정 0을 0이라 말합니다.</p>' +
      '<div class="ie-grid"><div class="ie-kpis">' +
      kpi('0건', '확정 반전 · 후보 2 · 오탐 7') +
      kpi('73%', '건의 비중', 'bad') +
      kpi('351행', '모니터링(입장 아님)') +
      '</div><ul class="ie-rows">' +
      [['건의', 2929, 'p'], ['방향성 입장', 948, 'a'], ['모니터링', 351, 'n']].map(function (r) {
        return '<li><span>' + r[0] + '</span>' + pctBar(r[1] / 4365 * 100, r[2]) +
          '<b>' + fmt(r[1]) + '행</b></li>';
      }).join('') +
      '</ul></div>' + foot(items[9]));

    /* 기업: 충돌 경보 표가 본체 */
    mount('view-companies',
      '<p class="ie-eyebrow">충돌 경보 · 내 회사부터</p>' +
      '<h3>기업의 68%는 반대 입장 단체에 속해 있다</h3>' +
      '<p class="ie-sub">내 회사가 돈 내는 협회가 내 사업에 반대 성명을 냈는지, 명단으로 확인합니다.</p>' +
      '<div class="ie-grid"><div class="ie-kpis">' +
      kpi(fmt(cs.withAgainstOrg) + '곳', '반대 입장 단체 소속 기업 / ' + fmt(cs.companies) + '곳', 'bad') +
      kpi(fmt(cs.multi2) + '곳', '2개 이상 단체 소속') +
      kpi('34건', '카카오 소속 단체 반대 입장') +
      '</div><table class="ie-table"><thead><tr><th>기업</th><th>반대</th><th>대표 반대 입장</th></tr></thead><tbody>' +
      d.companies.conflict.slice(0, 6).map(function (x) {
        var top = (x.topStances && x.topStances[0]) || {};
        return '<tr><td><a href="#company/' + enc(x.name) + '">' + esc(x.name) + '</a><small>' + x.orgN + '개 단체 소속</small></td>' +
          '<td class="num">' + x.againstN + '건</td><td>' + esc(top.org || '—') +
          '<small>' + esc(top.issue || '') + (top.date ? ' · ' + esc(top.date) : '') + '</small></td></tr>';
      }).join('') +
      '</tbody></table></div>' + foot(items[1]));

    /* 관계망: 공동 성명 코어(표본 솔직 표시) */
    mount('view-graph',
      '<p class="ie-eyebrow">연대 구조 · 표본 단계</p>' +
      '<h3>공동 성명의 코어는 늘 같은 얼굴이다</h3>' +
      '<p class="ie-sub">' + esc(items[6].nums) + ' 성명 본문이 아니라 서명자 조합이 연대 구조입니다.</p>' +
      '<div class="ie-kpis">' +
      kpi('46개', '한경협 성명 표본 30건 간선') +
      kpi('23개 단체', '서비스산업발전기본법 공동건의 전수') +
      kpi('각 4회', '대한상의·중견련 반복 등장') +
      '</div>' + foot(items[6]));

    /* 국회: 세미나 주최 반복 */
    mount('view-assembly',
      '<p class="ie-eyebrow">국회 접점 · 주최 반복</p>' +
      '<h3>세미나를 여는 의원실이 곧 문 두드릴 곳이다</h3>' +
      '<p class="ie-sub">발의가 아니라 주최 반복이 업권 접점의 흔적입니다.</p>' +
      '<div class="ie-kpis">' +
      kpi('23,483건', '정책세미나 전수(14~22대)') +
      kpi('79,930', '주최 간선') +
      kpi('567건', '최다 주최 남인순 의원실', 'good') +
      '</div>' + foot(items[4]));

    /* 사람: 증인석 단골 */
    mount('view-people',
      '<p class="ie-eyebrow">감시 지형 · 증인 쌍</p>' +
      '<h3>증인석 단골이 보인다</h3>' +
      '<p class="ie-sub">회의록 턴 1,511만 건을 의원×증인 쌍으로 접었습니다. 질의 상대 반복이 감시 지형입니다.</p>' +
      '<div class="ie-kpis">' +
      kpi('29,173건', '의원×증인·진술인·참고인 쌍(20~22대)') +
      kpi('96.9%', '소속 채움 · 출석 명단 조인', 'good') +
      kpi('31회', '김현 의원×조성은 처장 · 회의 8회') +
      '</div>' + foot(items[8]));

    /* 조사 층: 표본 층 솔직 표시 */
    mount('view-research',
      '<p class="ie-eyebrow">조사 층 · 표본과 전수 구분</p>' +
      '<h3>뒷배 돈은 아직 표본이다 — 금액 공개 5건</h3>' +
      '<p class="ie-sub">' + esc(items[10].nums) + '</p>' +
      '<div class="ie-kpis">' +
      kpi('9건', '간호협회 표본 후원 간선') +
      kpi('5건', '금액 공개', 'bad') +
      kpi('전수조사 중', '상위 단체 후원·MOU 채널') +
      '</div>' + foot(items[10]));

    /* 교차표: 과방위 */
    mount('view-cross',
      '<p class="ie-eyebrow">의원×업권 · 과방위 1호</p>' +
      '<h3>과방위 19명 중 12명은 최근 30일 대표발의 0건</h3>' +
      '<p class="ie-sub">' + esc(items[3].nums) + '</p>' +
      '<div class="ie-kpis">' +
      kpi('12 / 19명', '대표발의 0건(최근 30일)') +
      kpi('41건', 'AI 기본법 개정안 전수') +
      kpi('106건', '공동발의 최다 김우영×황정아') +
      '</div>' + foot(items[3]));

    /* 횡단 분석: 인사이트 원장 표(섹션으로 가는 인덱스) */
    mount('view-insights',
      '<p class="ie-eyebrow">인사이트 원장 · 근거 등급</p>' +
      '<h3>열 개 판단은 각 섹션에 녹아 있다</h3>' +
      '<p class="ie-sub">여기는 인덱스입니다. 판단은 해당 섹션의 지표·차트·표에서 확인합니다. 등급 A 지금 팔 수 있음, B 표본·부분, C 약함.</p>' +
      '<table class="ie-table"><thead><tr><th>판단</th><th>등급</th><th>어디서 보나</th></tr></thead><tbody>' +
      res[1].items.map(function (it) {
        return '<tr><td>' + esc(it.title) + '<small>' + esc(it.payer) + ' · ' + esc(it.src) + '</small></td>' +
          '<td><span class="ie-grade ' + it.grade.charAt(0).toLowerCase() + '">' + esc(it.grade) + '</span></td>' +
          '<td><a href="' + esc(it.link) + '">' + esc(it.linkLabel) + ' →</a></td></tr>';
      }).join('') +
      '</tbody></table>');
  }).catch(function () { /* 임베드 실패 시 기존 섹션은 그대로 */ });
})();
