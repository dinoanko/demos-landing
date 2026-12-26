/* 판세 의원 동향 × 업권 충돌 1호 — 과방위 × 플랫폼·AI (2026-12-25)
   밀실(발의·소위·공청회) + 광장(성명·뉴스) + 시장(기업·채용·회전문).
   원칙: 공동발의는 동의 아님, 참석은 입장 아님, 단체 입장은 기업 입장 아님,
   합산 점수 없음, 출처·날짜 없는 값은 빈칸. */
(function () {
'use strict';
var CACHE = null;
function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
function safeUrl(u) { u = String(u || ''); return /^https?:\/\//i.test(u) ? u : '#'; }
function enc(s) { return encodeURIComponent(s); }
function lawLink(name) { return '<a href="#lawmaker/' + enc(name) + '">' + esc(name) + '</a>'; }
function orgLink(name) { return '<a href="#org/' + enc(name) + '">' + esc(name) + '</a>'; }
function compLink(name) { return '<a href="#company/' + enc(name) + '">' + esc(name) + '</a>'; }
function src(url, label) {
  if (!url || url === '#') return '<span class="mg-chip">출처 미확인</span>';
  return '<a href="' + esc(safeUrl(url)) + '" target="_blank" rel="noopener">' + esc(label || '원문') + '</a>';
}
var css = '.cx-panel{border:1px solid #111111;background:#FFFFFF;margin:18px 0;padding:18px}' +
  '.cx-panel h3{margin:0 0 4px;font-size:19px}.cx-q{font-size:14px;color:#33332F;margin:0 0 12px;line-height:1.6}' +
  '.cx-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px}' +
  '.cx-card{border:1px solid #E3E3DE;padding:12px;background:#FFFFFF}.cx-card h4{margin:0 0 8px;font-size:13px}' +
  '.cx-row{display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-top:1px dotted #E3E3DE;font-size:13px;line-height:1.5}' +
  '.cx-row a{color:#111111;font-weight:600}.cx-num{white-space:nowrap;color:#111111;font-weight:700}' +
  '.cx-sub{font-size:12px;color:#787872;margin-top:8px;line-height:1.6}' +
  '.cx-kpis{display:flex;flex-wrap:wrap;gap:18px;margin:10px 0}.cx-kpi b{font-size:22px;display:block}.cx-kpi span{font-size:12px;color:#787872}' +
  '.cx-table{width:100%;border-collapse:collapse;font-size:13px}.cx-table th,.cx-table td{border-top:1px solid #E3E3DE;padding:6px 8px;text-align:left;vertical-align:top;line-height:1.5}' +
  '.cx-table th{font-size:12px;color:#787872}.cx-scroll{overflow-x:auto}' +
  '.cx-chip{display:inline-block;border:1px solid #E3E3DE;border-radius:999px;padding:1px 8px;font-size:11px;margin:1px 2px;background:#FFFFFF}' +
  '.cx-against{color:#111111;font-weight:700}.cx-concern{color:#575752;font-weight:700}.cx-for{color:#057A39;font-weight:700}' +
  '.cx-empty{color:#D8D8D2}';
var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

function kpis(items) {
  return '<div class="cx-kpis">' + items.map(function (i) {
    return '<div class="cx-kpi"><b>' + esc(i[0]) + '</b><span>' + esc(i[1]) + '</span></div>';
  }).join('') + '</div>';
}
function panel(title, q, inner) {
  return '<section class="cx-panel"><h3>' + esc(title) + '</h3><p class="cx-q">' + q + '</p>' + inner + '</section>';
}
function labelClass(l) {
  if (l === '반대' || l === 'against') return 'cx-against';
  if (l === '수정요구' || l === '우려' || l === 'concern') return 'cx-concern';
  if (l === '찬성' || l === 'for' || l === 'conditional_for') return 'cx-for';
  return '';
}
var LABEL_KO = { for: '찬성', conditional_for: '조건부 찬성', concern: '우려', against: '반대', neutral: '중립' };

function render(el) {
  if (!el) return;
  el.innerHTML = '<p class="cx-sub">과방위 × 플랫폼·AI 교차 데이터를 불러오는 중…</p>';
  if (!CACHE) CACHE = fetch('data/cross.json' + (window.PANSE_V ? '?v=' + window.PANSE_V : ''), { cache: 'no-cache' }).then(function (r) {
    if (!r.ok) throw new Error('cross ' + r.status); return r.json();
  });
  CACHE.then(function (d) { el.innerHTML = html(d); }).catch(function (e) {
    el.innerHTML = '<p class="cx-sub">교차 데이터를 불러오지 못했습니다: ' + esc(e.message) + '</p>';
  });
}

function html(d) {
  var c = d.meta.counts;
  var silent = d.members.filter(function (m) { return m.stats.repRecent30 === 0; }).length;
  var aiRep = d.members.filter(function (m) { return m.stats.repAI > 0; });
  var out = '';

  /* 타겟 첫 질문 */
  out += panel('먼저 볼 것 — 네 쪽이 저장 누르는 한 장',
    '업권만 보면 반쪽입니다. 의원 동향 × 업권 충돌을 한 장에 붙였습니다. 1호 상임위는 과학기술정보방송통신위원회(과방위), 쟁점은 AI 기본법 계도기간·고영향 AI입니다. 정무위는 2호 대기입니다.',
    kpis([[fmt(c.cmtMembers) + '명', '과방위 의원 전원'], [fmt(c.cmtBills) + '건', '과방위 소관 의안 (22대)'],
          [fmt(c.aiBasicBills) + '건', 'AI 기본법 개정안'], [fmt(c.recent30) + '건', '최근 30일 전체 발의'],
          [fmt(c.conferences2026) + '회', '2026 과방위 회의'], [fmt(c.aiAgenda) + '건', '2026 AI 안건']]) +
    '<div class="cx-grid">' +
    '<div class="cx-card"><h4>보좌진 — 우리 상임위에서 누가 움직이나</h4>' +
      '<p class="cx-sub">최근 30일 대표발의 0건인 과방위 의원이 ' + silent + '명입니다. 침묵도 사실로 병치합니다. AI 기본법 개정안을 대표발의한 과방위 의원은 ' +
      aiRep.map(function (m) { return lawLink(m.name); }).join(' · ') + '입니다.</p></div>' +
    '<div class="cx-card"><h4>기업 대외협력 — 내 협회가 반대하는데 누가 발의했나</h4>' +
      '<p class="cx-sub">경총은 제재 유예 추가 연장을, 인기협은 시행 3년 유예를 요구했고, 과방위에서는 김선민·조경태 의원이 2026-12월에 AI 기본법 개정안을 새로 대표발의했습니다. 아래 교차표에서 의안별 제안이유 키워드와 협회 입장을 병치합니다.</p></div>' +
    '<div class="cx-card"><h4>로펌 — 조항이 지금 어디 걸려 있나</h4>' +
      '<p class="cx-sub">AI 기본법 개정안 ' + c.aiBasicBills + '건 중 대안반영폐기 10건, 수정가결 1건, 나머지는 처리결과 없음(계류)입니다. 2026 과방위 회의 ' + c.conferences2026 + '회, AI 안건 ' + c.aiAgenda + '건이 밀실 층에 있습니다.</p></div>' +
    '<div class="cx-card"><h4>기자 — 광장에서 누가 뭐라 했나</h4>' +
      '<p class="cx-sub">AI 기본법 단체 입장 행 ' + c.aiOrgRows + '건, 중립 제외 입장 ' + c.aiStances + '건, AI 기본법 뉴스 ' + c.aiNews + '건을 날짜·원문과 함께 둡니다. 공동발의는 동의가 아니고, 참석은 입장이 아닙니다.</p></div>' +
    '</div>');

  /* 밀실 1: 온도차 */
  var rows = d.members.slice().sort(function (a, b) { return b.stats.repCmt - a.stats.repCmt; }).map(function (m) {
    var s = m.stats;
    return '<tr><td>' + lawLink(m.name) + ' <span class="cx-chip">' + esc(m.job || '') + '</span><br><small>' +
      esc(m.party) + ' · ' + esc(m.district) + ' · ' + esc(m.terms) + '</small></td>' +
      '<td>' + s.repRecent30 + '</td><td>' + s.coRecent30 + '</td><td>' + s.repCmt + '</td><td>' + s.coCmt + '</td>' +
      '<td>' + s.repAI + '</td><td>' + s.coAI + '</td><td>' + s.repAll + '</td>' +
      '<td>' + (s.recentRepBills.length ? s.recentRepBills.slice(0, 3).map(function (b) {
        return esc(b.dt) + ' ' + src(b.url, b.name); }).join('<br>') : '<span class="cx-empty">최근 30일 대표발의 없음</span>') + '</td></tr>';
  }).join('');
  out += panel('밀실 1 — 입법 활동 온도차 (과방위 19명 전원)',
    '같은 상임위 안에서 누가 밀어붙이고 누가 침묵하는지 공개 데이터만 병치합니다. 인과 단정은 하지 않고, 합산 점수도 만들지 않습니다. 공동발의는 동의가 아닙니다.',
    '<div class="cx-scroll"><table class="cx-table"><thead><tr><th>의원</th><th>최근30 대표</th><th>최근30 공동</th>' +
    '<th>과방위 소관 대표</th><th>과방위 소관 공동</th><th>AI기본법 대표</th><th>AI기본법 공동</th><th>22대 전체 대표</th><th>최근 30일 대표발의</th></tr></thead>' +
    '<tbody>' + rows + '</tbody></table></div>' +
    '<p class="cx-sub">기준일 ' + esc(d.meta.snapshot) + ' · 최근 30일 ' + esc(d.meta.recentFrom) + '~' + esc(d.meta.snapshot) +
    ' · 의안 ' + fmt(c.billsMerged) + '건 병합(열린국회정보 전체 ' + fmt(c.billsApiTotal) + '건). 의원명을 누르면 프로파일로 갑니다.</p>');

  /* 밀실 2: 클러스터 + 최근 소관 의안 + 회의 */
  out += panel('밀실 2 — 공동발의 클러스터 · 최근 소관 의안 · 회의',
    '과방위 의원 쌍이 같은 소관 의안에 함께 이름을 올린 횟수입니다. 함께 올린 사실일 뿐 동의·연대는 아닙니다.',
    '<div class="cx-grid"><div class="cx-card"><h4>함께 이름 올린 쌍 상위</h4>' +
    d.clusters.slice(0, 12).map(function (p) {
      return '<div class="cx-row"><span>' + lawLink(p.a) + ' × ' + lawLink(p.b) + ' <small>' + esc(p.aParty) + '·' + esc(p.bParty) + '</small></span><span class="cx-num">' + p.n + '건</span></div>';
    }).join('') + '<p class="cx-sub">과방위 소관 의안 ' + fmt(c.cmtBills) + '건 기준, 쌍 ' + fmt(c.clusterPairs) + '개.</p></div>' +
    '<div class="cx-card"><h4>최근 30일 과방위 소관 의안 ' + d.recentCmtBills.length + '건</h4>' +
    d.recentCmtBills.slice(0, 12).map(function (b) {
      return '<div class="cx-row"><span>' + esc(b.dt) + ' ' + src(b.url, b.name) + '</span><span>' + esc(b.rep) + (b.repInCmt ? ' (과방위)' : '') + '</span></div>';
    }).join('') + '</div>' +
    '<div class="cx-card"><h4>회의·소위·공청회</h4>' +
    d.conferences.slice(0, 8).map(function (cf) {
      return '<div class="cx-row"><span>' + esc(cf.date) + ' ' + src(cf.url, cf.title) + '</span><span class="cx-num">안건 ' + cf.agendaN + '</span></div>';
    }).join('') +
    '<p class="cx-sub">공청회 과방위 ' + c.hearingsCmt + '회, 소위 회의록 과방위 ' + c.subCmt + '건(열린국회정보 회의록 목록 기준). ' +
    d.hearings.slice(0, 3).map(function (h) { return esc(h.dt) + ' 공청회 ' + src(h.url, '회의록'); }).join(' · ') + '</p></div>' +
    '<div class="cx-card"><h4>2026 AI 안건이 오른 회의</h4>' +
    d.aiAgenda.slice(0, 10).map(function (a) {
      return '<div class="cx-row"><span>' + esc(a.date) + ' ' + src(a.url, a.sub) + '</span></div>';
    }).join('') + '<p class="cx-sub">안건 상정은 입장 표명이 아닙니다.</p></div></div>');

  /* 광장 */
  var focusOrgs = Object.keys(d.orgFocus);
  out += panel('광장 — 성명·입장·뉴스',
    'AI 기본법 시행·하위법령 쟁점(P-0001, 단체 ' + d.aiParent.orgN + '곳, 근거 ' + d.aiParent.evN + '건)에서 계도·유예·고영향·표시·제재 초점 행만 추렸습니다. 단체 입장은 소속 기업 입장이 아닙니다.',
    '<div class="cx-grid">' + focusOrgs.map(function (org) {
      return '<div class="cx-card"><h4>' + orgLink(org) + '</h4>' + d.orgFocus[org].slice(0, 4).map(function (r) {
        return '<div class="cx-row"><span><span class="' + labelClass(r.label) + '">' + esc(r.label) + '</span> ' + src(r.url, r.issue) + '</span><span>' + esc(r.date) + '</span></div>';
      }).join('') + '</div>';
    }).join('') + '</div>' +
    '<div class="cx-card" style="margin-top:14px"><h4>입장 원장 인용 (중립 제외 ' + d.aiStances.length + '건)</h4>' +
    d.aiStances.slice(0, 10).map(function (s) {
      return '<div class="cx-row"><span>' + orgLink(s.org) + ' <span class="' + labelClass(s.label) + '">' + esc(LABEL_KO[s.label] || s.label) + '</span> “' + esc(s.quote) + '” ' + src(s.url, '원문') + '</span><span>' + esc(s.date) + '</span></div>';
    }).join('') + '</div>' +
    '<div class="cx-card" style="margin-top:14px"><h4>AI 기본법 뉴스 최근</h4>' +
    d.aiNews.slice(0, 10).map(function (a) {
      return '<div class="cx-row"><span>' + src(a.url, a.t) + ' <small>' + esc(a.o) + '</small></span><span>' + esc(String(a.ts).slice(0, 10)) + '</span></div>';
    }).join('') + '<p class="cx-sub">뉴스 제목은 입장 근거가 아닙니다. 입장 행과 분리해 둡니다.</p></div>');

  /* 시장 */
  out += panel('시장 — 기업 포트폴리오 · 채용 · 회전문 공개 이력',
    '협회 뒤에 어떤 기업이 있는지, 사람은 어디로 움직였는지입니다. 후원·회원 관계는 입장 동일이 아닙니다.',
    '<div class="cx-grid">' + Object.keys(d.market).map(function (org) {
      var mk = d.market[org];
      if (!mk.companies.length) return '<div class="cx-card"><h4>' + orgLink(org) + '</h4><p class="cx-sub">' + esc(mk.note || '빈칸') + '</p></div>';
      return '<div class="cx-card"><h4>' + orgLink(org) + ' 연결 기업 ' + fmt(mk.companyN) + '곳</h4>' +
        mk.companies.slice(0, 8).map(function (cp) {
          return '<div class="cx-row"><span>' + compLink(cp.name) + ' <small>' + esc(cp.rel) + ' · ' + esc(cp.detail) + '</small></span><span>' + esc(cp.date || '') + '</span></div>';
        }).join('') + '<p class="cx-sub">상위 100곳 단체 전수조사 층 기준입니다.</p></div>';
    }).join('') + '</div>' +
    '<div class="cx-grid" style="margin-top:14px"><div class="cx-card"><h4>회전문 공개 이력 (관련 표본)</h4>' +
    d.moves.map(function (m) {
      return '<div class="cx-row"><span>' + esc(m[0]) + ' <small>' + esc(m[1]) + ' → ' + esc(m[2]) + '</small></span><span>' + esc(m[3]) + '</span></div>';
    }).join('') + '<p class="cx-sub">공개 보도 기준 표본입니다. 전수 아님을 명시합니다.</p></div>' +
    '<div class="cx-card"><h4>채용</h4>' + d.jobs.map(function (j) {
      return '<div class="cx-row"><span>' + esc(j[0]) + ' ' + src(j[3], j[1]) + '</span><span>마감 ' + esc(j[2]) + '</span></div>';
    }).join('') + '<p class="cx-sub">진행 중 채용 표본 ' + d.jobs.length + '건 중 플랫폼·AI 협회 채용은 확인되지 않아 빈칸입니다. 채용이 없다는 뜻이 아닙니다.</p></div></div>');

  /* 교차표 */
  var crossRows = d.crossRows.map(function (r) {
    return '<tr><td>' + esc(r.dt) + '</td><td>' + lawLink(r.rep) + '<br><small>' + esc(r.repParty || '') + (r.repInCmt ? ' · 과방위' : '') + '</small></td>' +
      '<td>' + src(r.url, r.billNo) + '<br><small>공동 ' + r.coN + '인</small></td>' +
      '<td>' + (r.kw.length ? r.kw.map(function (h) { return '<span class="cx-chip">' + esc(h.kw) + '</span>'; }).join('') +
        '<br><small>' + esc(r.kw[0].quote) + '</small>' : '<span class="cx-empty">키워드 근거 없음 — 빈칸</span>') + '</td>' +
      '<td>' + esc(r.proc || '처리결과 없음') + '</td></tr>';
  }).join('');
  out += panel('업권 교차표 — AI 기본법 개정안 ' + d.crossRows.length + '건 전수',
    '의원 ↔ 대표발의 ↔ 제안이유 키워드(계도기간·유예·고영향·표시·제재) ↔ 처리결과입니다. 키워드는 제안이유 원문에서 찾은 사실이며, 발의 방향 단정은 원문 인용으로 대신합니다. 제안이유 확보 ' + c.summaryOk + '/' + c.aiBasicBills + '건.',
    '<div class="cx-scroll"><table class="cx-table"><thead><tr><th>발의일</th><th>대표발의</th><th>의안</th><th>제안이유 키워드·인용</th><th>처리결과</th></tr></thead><tbody>' +
    crossRows + '</tbody></table></div>');

  /* 매트릭스 */
  var mx = d.matrix;
  var mxHead = '<tr><th>의원 \\ 협회</th>' + mx.orgs.map(function (o) { return '<th>' + orgLink(o) + '</th>'; }).join('') + '</tr>';
  var mxRows = mx.members.map(function (name) {
    var bills = mx.memberBills[name] || [];
    var kw = [];
    bills.forEach(function (b) { (b.kw || []).forEach(function (h) { if (kw.indexOf(h.kw) < 0) kw.push(h.kw); }); });
    return '<tr><td>' + lawLink(name) + '<br><small>AI기본법 대표 ' + bills.length + '건' +
      (kw.length ? ' · ' + kw.join('·') : ' · 키워드 빈칸') + '</small></td>' +
      mx.orgs.map(function (o) {
        var f = (mx.orgFocus[o] || [])[0];
        if (!f) return '<td><span class="cx-empty">—</span></td>';
        return '<td><span class="' + labelClass(f.label) + '">' + esc(f.label) + '</span><br><small>' + esc(f.date) + ' ' + src(f.url, f.issue) + '</small></td>';
      }).join('') + '</tr>';
  }).join('');
  out += panel('의원 × 협회 대립 매트릭스 (병치표)',
    esc(mx.note) + ' 행은 AI 기본법 개정안을 대표발의한 과방위 의원 ' + mx.members.length + '명, 열은 초점 입장이 확인된 협회 ' + mx.orgs.length + '곳입니다. 1장 카드 PNG는 보고서 폴더에 있습니다.',
    '<div class="cx-scroll"><table class="cx-table"><thead>' + mxHead + '</thead><tbody>' + mxRows + '</tbody></table></div>');

  /* 출처·빈칸 */
  out += panel('출처 · 규칙 · 빈칸',
    '숫자는 전부 아래 원천에서 셌습니다. 빈칸은 없다는 뜻이 아니라 아직 근거를 못 붙였다는 뜻입니다.',
    '<div class="cx-grid"><div class="cx-card"><h4>원천</h4>' + d.meta.sources.map(function (s) {
      return '<div class="cx-row"><span>' + esc(s.name) + (s.note ? '<br><small>' + esc(s.note) + '</small>' : '') + '</span><span>' + esc(s.date) + '</span></div>';
    }).join('') + '</div><div class="cx-card"><h4>표기 규칙</h4>' + d.meta.rules.map(function (r) {
      return '<div class="cx-row"><span>' + esc(r) + '</span></div>';
    }).join('') + '</div><div class="cx-card"><h4>빈칸·한계</h4>' +
    '<div class="cx-row"><span>의원 연락처·보좌진 명단</span><span>공개 층 제외</span></div>' +
    '<div class="cx-row"><span>플랫폼·AI 협회 채용</span><span>표본에서 미확인</span></div>' +
    '<div class="cx-row"><span>회전문 이력</span><span>공개 보도 표본</span></div>' +
    '<div class="cx-row"><span>발의 방향</span><span>제안이유 인용으로만</span></div>' +
    '<div class="cx-row"><span>정무위 (금융·디지털자산)</span><span>2호 대기</span></div>' +
    '</div></div>');
  return out;
}

window.PANSE_CROSS = { render: render };
})();
