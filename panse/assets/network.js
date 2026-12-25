/* 판세 의원 연결망 v3 (2026-12-26) — 세미나 공동주최·로비 관계 우선
   지시: "핵심은 세미나 주최가 우선 파악되는 것. 세미나로 엮인 로비 관계를 드러내는 거야"
   - 의원 표의 어떤 숫자를 눌러도(대표발의·공동발의·세미나·증인) 기본 탭 = 세미나 로비.
   - SVG 맵 1순위(굵게·선명): 공동주최 단체·기업·기관 + 공동주최 동료 의원(횟수 비례 선 굵기·라벨).
     2순위(연한 점선·토글): 의안·쟁점·증인·위원회·공동발의.
   - 데이터: seminar-lobby.json(공개 상세 278건 + 의원-단체 접점 158건, 출처 URL·날짜) +
     seminars.json 전수 23,483건 집계. 마스터 미대조 주최명은 원문 그대로 + (미대조) 배지. */
(function () {
  'use strict';
  var V = window.PANSE_V || '';
  var CACHE = {};
  function get(name) {
    if (!CACHE[name]) CACHE[name] = fetch('data/' + name + '.json' + (V ? '?v=' + V : ''), { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error(name + ' HTTP ' + r.status); return r.json(); });
    return CACHE[name];
  }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function num(n) { return Number(n || 0).toLocaleString('en-US'); }
  function enc(s) { return encodeURIComponent(s); }
  function day(d) { return String(d || '').slice(0, 10).replace(/-/g, '.'); }
  function safeUrl(u) { u = String(u || ''); return /^https?:\/\//i.test(u) ? u : ''; }
  function trunc(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) + '…' : s; }

  var DRW = null;
  function drawer() {
    if (!DRW && window.PANSE_DRAWER) DRW = window.PANSE_DRAWER('netw');
    return DRW;
  }

  /* 2순위 보조 연결(의안·쟁점·증인·위원회·공동발의) */
  var KIND = {
    bill: { color: '#6F7C4F', label: '의안 (대표발의)' },
    issue: { color: '#111315', label: '쟁점' },
    witness: { color: '#1E4E8C', label: '증인·참고인' },
    committee: { color: '#766F62', label: '위원회' },
    co: { color: '#0E7A5F', label: '공동발의 의원' }
  };

  var BADGE = {
    '의원': ['동료 의원', 'slb-law'],
    '단체': ['단체', 'slb-org'],
    '기업': ['기업', 'slb-com'],
    '정부기관': ['기관', 'slb-gov'],
    '위원회': ['위원회', 'slb-cmt'],
    '정당': ['정당', 'slb-party'],
    '국회·포럼': ['국회·포럼', 'slb-ass'],
    '미대조': ['미대조', 'slb-un']
  };
  function kindBadge(k) { var b = BADGE[k] || [k, 'slb-org']; return '<span class="slb ' + b[1] + '">' + esc(b[0]) + '</span>'; }
  function lobbyColor(nd) {
    if (nd.kind === '의원') return '#0E7A5F';
    if (nd.kind === '미대조') return '#8A8172';
    return '#C43D22';
  }

  function svgMap(name, lobbyNodes, secondNodes, showSecond) {
    var W = 680, H = 420, cx = 340, cy = 210;
    var n = lobbyNodes.length;
    var ring = n <= 4 ? 126 : (n <= 8 ? 146 : 164);
    var placed = lobbyNodes.map(function (nd, i) {
      var ang = (-90 + (360 / Math.max(n, 1)) * i) * Math.PI / 180;
      return { nd: nd, x: cx + Math.cos(ang) * ring, y: cy + Math.sin(ang) * ring };
    });
    var parts = [];
    parts.push('<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(name) + ' 의원 세미나 로비 연결망">');
    if (showSecond && secondNodes.length) {
      var sn = secondNodes.length;
      secondNodes.forEach(function (nd, i) {
        var ang = (-90 + (360 / Math.max(sn, 1)) * i + 24) * Math.PI / 180;
        var x = cx + Math.cos(ang) * 68, y = cy + Math.sin(ang) * 68;
        var c = KIND[nd.kind] ? KIND[nd.kind].color : '#8a8578';
        parts.push('<line x1="' + cx + '" y1="' + cy + '" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="rgba(17,19,21,.22)" stroke-width="1" stroke-dasharray="3 3"/>');
        parts.push('<g><title>' + esc(nd.kindLabel || nd.kind) + ' · ' + esc(nd.full || nd.label) + (nd.count != null ? ' · ' + num(nd.count) : '') + '</title>' +
          '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4" fill="' + c + '" opacity=".85"/>' +
          '<text x="' + (x + (x >= cx ? 7 : -7)).toFixed(1) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="' + (x >= cx ? 'start' : 'end') + '" class="n-sec">' + esc(trunc(nd.label, 9)) + '</text></g>');
      });
    }
    /* 1순위: 세미나 공동주최 엣지 — 횟수 비례 굵기 */
    placed.forEach(function (p) {
      var c = lobbyColor(p.nd);
      var w = Math.min(1.4 + Number(p.nd.count || 1) * 1.0, 5.6);
      var un = p.nd.kind === '미대조';
      parts.push('<line x1="' + cx + '" y1="' + cy + '" x2="' + p.x.toFixed(1) + '" y2="' + p.y.toFixed(1) + '" stroke="' + c + '" stroke-width="' + w.toFixed(1) + '" stroke-opacity="' + (un ? '.6' : '.88') + '"' + (un ? ' stroke-dasharray="7 4"' : '') + '/>');
    });
    parts.push('<circle cx="' + cx + '" cy="' + cy + '" r="14" fill="#111315"/>');
    parts.push('<text x="' + cx + '" y="' + (cy + 30) + '" text-anchor="middle" class="n-center">' + esc(name) + '</text>');
    if (!n) parts.push('<text x="' + cx + '" y="' + (cy - 26) + '" text-anchor="middle" class="n-sec">공개 세미나 공동주최 상세 기록 없음</text>');
    placed.forEach(function (p) {
      var c = lobbyColor(p.nd);
      var r = 5 + Math.min(Number(p.nd.count || 1), 5) * 1.6;
      var right = p.x >= cx;
      var lab = p.nd.label + (Number(p.nd.count) > 1 ? ' ' + p.nd.count : '');
      parts.push('<g><title>' + esc(p.nd.kindLabel || p.nd.kind) + ' · ' + esc(p.nd.full || p.nd.label) + ' · ' + num(p.nd.count) + '회</title>' +
        '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + r.toFixed(1) + '" fill="' + c + '" stroke="#fff" stroke-width="1.4"/>' +
        '<text x="' + (p.x + (right ? r + 5 : -(r + 5))).toFixed(1) + '" y="' + (p.y + 4).toFixed(1) + '" text-anchor="' + (right ? 'start' : 'end') + '" class="n-lobby">' + esc(trunc(lab, 13)) + '</text></g>');
    });
    parts.push('</svg>');
    var legend = '<div class="netw-legend">' +
      '<span><i style="background:#C43D22"></i>1순위 · 공동주최 단체·기업·기관</span>' +
      '<span><i style="background:#0E7A5F"></i>1순위 · 공동주최 동료 의원</span>' +
      '<span><i style="background:#8A8172"></i>(미대조)</span>' +
      '<span><i class="ln" style="background:rgba(17,19,21,.35)"></i>2순위 보조 연결</span>' +
      '</div>';
    return parts.join('') + legend;
  }

  function open(name) {
    var drw = drawer();
    if (!drw) return;
    drw.open('의원 연결망 · SEMINAR LOBBY', name, '세미나 공동주최·로비 관계를 불러오는 중…', '<div class="dq-empty">불러오는 중입니다…</div>');
    Promise.all([get('bills'), get('lawmakers'), get('internal'), get('graph2'), get('witness-pairs'), get('seminars'), get('cross'), get('seminar-lobby')]).then(function (res) {
      var bills = res[0].bills || [], law = res[1], internal = res[2], g = res[3], wp = res[4], sm = res[5], cross = res[6], sl = res[7] || {};
      var person = (law.persons || []).filter(function (p) { return p.name === name; })[0] || null;
      var cur = (internal.lawmakers || []).filter(function (m) { return m.name === name; })[0] || null;
      var myBills = bills.filter(function (b) { return b.proposer === name; }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
      var issueCount = {};
      myBills.forEach(function (b) { (b.issues || []).forEach(function (i) { issueCount[i] = (issueCount[i] || 0) + 1; }); });
      var issues = Object.keys(issueCount).sort(function (a, b) { return issueCount[b] - issueCount[a]; });
      var wit = (wp.topAggregate || []).filter(function (w) { return w['의원'] === name; }).sort(function (a, b) { return Number(b['질의횟수'] || 0) - Number(a['질의횟수'] || 0); });
      var nodeId = 'lawmaker:' + name;
      var gNodes = {};
      (g.nodes || []).forEach(function (n) { gNodes[n.id] = n; });
      var gLinks = (g.links || []).filter(function (l) { return l.s === nodeId; });
      var committees = gLinks.filter(function (l) { return l.k === 'committee-member' && gNodes[l.t] && gNodes[l.t].t === 'committee'; }).map(function (l) { return gNodes[l.t].l; });
      var clusters = (cross.clusters || []).filter(function (c) { return c.a === name || c.b === name; }).sort(function (a, b) { return b.n - a.n; });
      var member = (cross.members || []).filter(function (m) { return m.name === name; })[0] || null;
      var matrixMember = (cross.matrix && cross.matrix.members || []).indexOf(name) >= 0;
      var matrixOrgs = matrixMember ? (cross.matrix.orgs || []) : [];
      var companies = [];
      matrixOrgs.slice(0, 3).forEach(function (o) {
        var mk = (cross.market || {})[o];
        if (mk && mk.companies) mk.companies.slice(0, 2).forEach(function (c) { companies.push({ org: o, name: c.name, rel: c.rel, date: c.date, url: c.url }); });
      });

      /* 세미나 공동주최·로비 관계 (1순위) */
      var lobby = (sl.lawmakers || {})[name] || null;
      var allSem = sl.seminars || [], allCon = sl.contacts || [];
      var detIds = lobby ? (lobby.detail_ids || []) : [];
      var semRows = detIds.map(function (id) { return allSem[id]; }).filter(Boolean).sort(function (a, b) { return String(b.d).localeCompare(String(a.d)); });
      var contacts = lobby ? (lobby.contact_ids || []).map(function (id) { return allCon[id]; }).filter(Boolean) : [];
      var partners = lobby ? (lobby.partners || []) : [];
      var hostTotal = Number((lobby && lobby.host_total) || (person && person.seminar_host_edges) || 0);
      var topRank = lobby && lobby.top_rank ? lobby.top_rank : null;
      var nLaw = partners.filter(function (p) { return p.k === '의원'; }).length;
      var nOrg = partners.length - nLaw;
      var nMatchedOrg = partners.filter(function (p) { return p.k !== '의원' && p.m; }).length;
      var hasHostPartners = partners.some(function (p) { return (p.v || []).indexOf('세미나 공동주최') >= 0; });

      var stats = person
        ? [['대표발의', person.bills_lead], ['공동발의', person.bills_co], ['세미나 주최', person.seminar_host_edges], ['증인 질의', person.witness_questions]]
        : (cur ? [['대표발의', cur.repBillCount], ['공동발의', cur.coBillCount], ['세미나 주최', null], ['증인 질의', null]] : []);
      var metaLine = cur ? (cur.party + ' · ' + cur.committee + ' · ' + cur.district + ' · ' + (cur.terms || '')) : (person ? (person.parties + ' · ' + person.districts + ' · ' + person.terms_15_22 + '대') : '현직 22대 명부에 없음');
      var sub = metaLine + (person ? ' · 확인일 ' + esc(person.checked_date || '') : '');
      drw.el.querySelector('.drw-eyebrow').textContent = '의원 연결망 · SEMINAR LOBBY';
      drw.el.querySelector('h3').textContent = name;
      drw.el.querySelector('p').textContent = sub;

      /* ---- 상단 요약: 세미나로 엮인 로비 관계 ---- */
      var hero = '<div class="sl-hero">' +
        '<div class="sl-hero-t">세미나로 엮인 로비 관계 <span>세미나 주최가 먼저 보입니다 — 공동주최 상대(단체·기업·기관·동료 의원)와 단체 접점</span></div>' +
        '<div class="sl-hero-grid">' +
        '<div><b>' + num(partners.length) + '</b><span>공동주최·접점 상대</span></div>' +
        '<div><b>' + num(nLaw) + '</b><span>동료 의원</span></div>' +
        '<div><b>' + num(nOrg) + '</b><span>외부 단체·기관 <small>(마스터 대조 ' + num(nMatchedOrg) + ')</small></span></div>' +
        '<div><b>' + num(semRows.length) + '</b><span>공개 상세 세미나</span></div>' +
        '<div><b>' + num(hostTotal) + '</b><span>전수 주최' + (topRank ? ' · 상위 ' + num(topRank) + '위' : '') + '</span></div>' +
        '</div></div>';

      /* ---- 1순위 / 2순위 노드 ---- */
      var lawP = partners.filter(function (p) { return p.k === '의원'; }).slice(0, 6);
      var orgP = partners.filter(function (p) { return p.k !== '의원'; }).slice(0, 6);
      var lobbyNodes = lawP.concat(orgP).sort(function (a, b) { return b.c - a.c; }).map(function (p) {
        return { label: trunc(p.n, 12), full: p.n, kind: p.k, kindLabel: (p.k === '의원' ? '동료 의원' : (p.k === '미대조' ? '주최명 · 마스터 미대조' : p.k)), count: p.c };
      });
      var secondNodes = [];
      myBills.slice(0, 2).forEach(function (b) { secondNodes.push({ kind: 'bill', kindLabel: '의안', label: trunc(b.title, 12), full: b.title, count: 1 }); });
      issues.slice(0, 2).forEach(function (i) { secondNodes.push({ kind: 'issue', kindLabel: '쟁점', label: i, full: i, count: issueCount[i] }); });
      wit.slice(0, 2).forEach(function (w) { secondNodes.push({ kind: 'witness', kindLabel: '증인·참고인', label: w['상대이름'], full: w['상대이름'] + ' ' + (w['상대구분'] || ''), count: Number(w['질의횟수'] || 0) }); });
      committees.slice(0, 1).forEach(function (c) { secondNodes.push({ kind: 'committee', kindLabel: '위원회', label: trunc(c, 11), full: c }); });
      clusters.slice(0, 2).forEach(function (c) { var o = c.a === name ? c.b : c.a; secondNodes.push({ kind: 'co', kindLabel: '공동발의 의원', label: trunc(o, 9), full: name + ' × ' + o + ' 공동발의 ' + c.n + '건', count: c.n }); });

      /* ---- 필터 칩 ---- */
      var chips = '<div class="sl-chips" role="tablist" aria-label="연결 근거 필터 — 기본 세미나 로비">' +
        '<button type="button" class="sl-chip active" data-slchip="seminar" role="tab" aria-selected="true">세미나 로비 <i>' + num(partners.length) + '</i></button>' +
        '<button type="button" class="sl-chip" data-slchip="cobill" role="tab" aria-selected="false">공동발의 <i>' + num(clusters.length) + '</i></button>' +
        '<button type="button" class="sl-chip" data-slchip="bills" role="tab" aria-selected="false">의안/쟁점 <i>' + num(myBills.length + issues.length) + '</i></button>' +
        '<button type="button" class="sl-chip" data-slchip="witness" role="tab" aria-selected="false">증인 <i>' + num(wit.length) + '</i></button>' +
        '<button type="button" class="sl-chip" data-slchip="all" role="tab" aria-selected="false">전체</button>' +
        '</div>';

      /* ---- 세미나 로비 섹션 ---- */
      function partnerRowsOf(list) {
        return list.map(function (p) {
          var isLaw = p.k === '의원';
          var nm;
          if (isLaw) nm = '<a href="#" data-net="' + esc(p.n) + '">' + esc(p.n) + '</a>' + (p.p ? ' <span class="nm">' + esc(p.p) + '</span>' : '');
          else if (p.m && p.k === '단체') nm = '<a href="#org/' + enc(p.n) + '">' + esc(p.n) + '</a>';
          else nm = esc(p.n);
          var via = [];
          if ((p.v || []).indexOf('세미나 공동주최') >= 0) via.push('세미나 공동주최');
          if ((p.v || []).indexOf('단체 접점') >= 0) via.push('단체 접점' + (p.ct ? ' · ' + p.ct : ''));
          var role = p.role ? ' <span class="nm">(' + esc(p.role) + ')</span>' : '';
          return '<tr><td>' + nm + '</td><td>' + kindBadge(p.k) + '</td><td class="sl-n">' + num(p.c) + '</td><td class="sl-via">' + esc(via.join(' / ')) + role + '</td></tr>';
        }).join('');
      }
      function partnerTable(list) {
        return '<table class="sl-rank"><thead><tr><th>상대</th><th>구분</th><th>횟수</th><th>근거</th></tr></thead><tbody>' + partnerRowsOf(list) + '</tbody></table>';
      }
      var orgPartners = partners.filter(function (p) { return p.k !== '의원'; });
      var lawPartners = partners.filter(function (p) { return p.k === '의원'; });
      var rankBlock = '';
      if (partners.length) {
        rankBlock = '<h4>' + (hasHostPartners ? '세미나 공동주최 상대 랭킹' : '단체 접점 상대 랭킹') + ' <span class="sl-cnt">' + num(partners.length) + '곳</span></h4>' +
          (orgPartners.length ? '<div class="sl-sub">외부 단체·기업·기관 <b>' + num(orgPartners.length) + '</b>곳</div>' + partnerTable(orgPartners) : '') +
          (lawPartners.length ? '<div class="sl-sub">동료 의원 <b>' + num(lawPartners.length) + '</b>명</div>' + partnerTable(lawPartners) : '');
      }
      var semHtml = semRows.map(function (s) {
        var hostTxt = (s.h || []).map(function (x) { return esc(x); }).join(' · ') + (s.ho ? ' 등' : '');
        var orgTxt = (s.orgs || []).map(function (o) {
          var inner = (o.m && o.k === '단체') ? '<a href="#org/' + enc(o.n) + '">' + esc(o.n) + '</a>' : esc(o.n);
          return inner + ' ' + kindBadge(o.k) + (o.r ? ' <span class="nm">' + esc(o.r) + '</span>' : '');
        }).join(' ');
        var su = safeUrl(s.u);
        return '<li class="sl-sem"><div class="sl-sem-t">' +
          (su ? '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">' + esc(s.t) + ' ↗</a>' : esc(s.t)) +
          ' <span class="nm">' + esc(day(s.d)) + (s.pl ? ' · ' + esc(s.pl) : '') + (s.st ? ' · ' + esc(s.st) : '') + '</span></div>' +
          '<div class="sl-sem-m">공동주최 <b>' + hostTxt + '</b>' + (orgTxt ? '<br>외부 기관·단체 ' + orgTxt : '') + '</div></li>';
      }).join('');
      var conHtml = contacts.map(function (c) {
        var cu = safeUrl(c.u);
        return '<li class="sl-sem"><div class="sl-sem-t">' +
          (cu ? '<a href="' + esc(cu) + '" target="_blank" rel="noopener noreferrer">' + esc(c.ev) + ' ↗</a>' : esc(c.ev)) +
          ' <span class="nm">' + esc(day(c.d)) + ' · ' + esc(c.ty) + ' · ' + esc(c.org) + '</span></div>' +
          (c.iss ? '<div class="sl-sem-m">' + esc(c.iss) + '</div>' : '') + '</li>';
      }).join('');
      var cov = sl.coverage || {};
      var agg = cov.aggregate || {};
      var emptyLobby = '<div class="sl-empty"><b>공개 세미나 공동주최 기록 없음</b><br>' +
        (hostTotal
          ? '국회 정책세미나 전수 23,483건 집계에는 주최 ' + num(hostTotal) + '건으로 잡히지만, 개별 세미나 제목·일자·공동주최 상대가 붙는 공개 상세 표본(2026년 수집 278건)에는 이 의원 주최 세미나가 없습니다.'
          : '국회 정책세미나 전수 23,483건 집계에도 이 의원 주최 기록이 없습니다.') +
        '</div>';
      var seminarSection =
        rankBlock +
        (semRows.length
          ? '<h4>실제 세미나 — 제목·일자·출처 <span class="sl-cnt">' + num(semRows.length) + '건</span></h4><ul class="sl-sems">' + semHtml + '</ul>'
          : emptyLobby) +
        (contacts.length
          ? '<h4>단체 접점 — 간담회·행사·정책협의회 <span class="sl-cnt">' + num(contacts.length) + '건</span></h4><ul class="sl-sems">' + conHtml + '</ul>'
          : '') +
        '<p class="sl-foot">전수 집계: 국회 정책세미나 ' + num(agg.seminars || 23483) + '건 · 주최 간선 ' + num(agg.host_edges || 79930) +
        ' (의원실 ' + num(agg.lawmaker_office_edges || 57345) + ' · 단체·기타 ' + num(agg.org_other_edges || 22585) + '). ' +
        '단체·기타 중 단체 2,772 · 기업 822 · 정부 292 · 충돌 557 · 미대조 18,142(80.3%) — 안뮤 4C2 재집계(2026-12-25). ' +
        '상세 표본은 ' + num(cov.detail_seminars || 278) + '건(의원 ' + num(cov.detail_lawmakers || 194) + '명 · 외부 기관·단체가 붙은 행 ' + num(cov.detail_with_external_org || 71) + '건 · 공동주최 2인 이상 ' + num(cov.detail_multi_host || 47) + '건 · 마스터 대조 ' + num(cov.detail_orgs_matched_rows || 0) + '행 / 미대조 ' + num(cov.detail_orgs_unmatched_rows || 0) + '행). ' +
        '공동주최·접촉은 입장·동의 아님. 이름 기준 집계(동명이인 미분리).</p>';

      /* ---- 공동발의 (2순위) ---- */
      var cobillSection = '<h4>공동발의 의원 (과방위 1호 공동발의 클러스터)</h4>' +
        (clusters.length ? '<ul>' + clusters.slice(0, 12).map(function (c) {
          var o = c.a === name ? c.b : c.a;
          return '<li><a href="#" data-net="' + esc(o) + '">' + esc(o) + '</a> <span class="nm">공동발의 ' + num(c.n) + '건 · ' + esc(c.aParty || '') + ' / ' + esc(c.bParty || '') + '</span></li>';
        }).join('') + '</ul>' : '<div class="dq-empty">보유 공개 데이터 없음 — 공동발의 의원 동시발의 목록은 과방위 1호(19명) 클러스터 표본만 공개되어 있습니다.</div>');

      /* ---- 의안 / 쟁점 (2순위) ---- */
      var billsSection = '<h4>대표발의 의안 ' + num(myBills.length) + '건 (공개 의안 스냅샷 기준)</h4>' +
        (myBills.length ? '<ul>' + myBills.slice(0, 12).map(function (b) {
          return '<li><a href="#bill/' + enc(b.id) + '">' + esc(b.title) + '</a> ' + (safeUrl(b.url) ? '<a class="nm" href="' + esc(safeUrl(b.url)) + '" target="_blank" rel="noopener">원문 ↗</a>' : '') +
            ' <span class="nm">' + esc(b.stage || '') + ' · ' + esc(b.committee || '') + ' · ' + esc(day(b.date)) + '</span></li>';
        }).join('') + '</ul>' + (myBills.length > 12 ? '<div class="nm">외 ' + num(myBills.length - 12) + '건</div>' : '') : '<div class="dq-empty">공개 의안 스냅샷(22대 3,558건)에 이 의원의 대표발의가 없습니다.' + (person ? ' 누적 대표발의 ' + num(person.bills_lead) + '건은 요약 수치만 공개됩니다(15~22대 전수 간선은 비공개).' : '') + '</div>') +
        '<h4>쟁점 ' + num(issues.length) + '개</h4>' +
        (issues.length ? '<ul>' + issues.slice(0, 12).map(function (i) { return '<li><a href="#issue/' + enc(i) + '">' + esc(i) + '</a> <span class="nm">' + num(issueCount[i]) + '건</span></li>'; }).join('') + '</ul>' : '<div class="dq-empty">태그된 쟁점 없음</div>');

      /* ---- 증인 (2순위) ---- */
      var witnessSection = '<h4>증인·참고인 질의 ' + num(wit.length) + '건 (상위 500행 기준)</h4>' +
        (wit.length ? '<ul>' + wit.slice(0, 12).map(function (w) {
          return '<li>' + esc(w['상대이름']) + ' <span class="nm">' + esc(w['상대구분'] || '') + (w['상대직위'] ? ' · ' + esc(w['상대직위']) : '') + ' · ' + esc(w['위원회'] || '') + ' · 질의 ' + num(w['질의횟수']) + '회 · 최근 ' + esc(w['최근일시'] || '') + '</span></li>';
        }).join('') + '</ul>' : '<div class="dq-empty">상위 500행에 이 의원의 증인 질의 쌍이 없습니다.</div>');

      /* ---- 전체: 나머지 연결 ---- */
      var allSection = '<h4>위원회</h4>' + (committees.length ? '<ul>' + committees.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' : '<div class="dq-empty">그래프 위원회 간선 없음</div>') +
        '<h4>단체 · 기업 (' + (matrixMember ? '과방위 × 협회 매트릭스 대상' : '보유 공개 데이터 없음') + ')</h4>' +
        (matrixMember ? '<ul>' + matrixOrgs.map(function (o) { return '<li><a href="#org/' + enc(o) + '">' + esc(o) + '</a> <span class="nm">AI 기본법 쟁점 대조 창구</span></li>'; }).join('') + '</ul>' +
          (companies.length ? '<div class="nm" style="margin-top:4px">기업 — 단체 경유(간접). 의원-기업 직접 간선 아님:</div><ul>' + companies.map(function (c) {
            return '<li><a href="#company/' + enc(c.name) + '">' + esc(c.name) + '</a> <span class="nm">' + esc(c.org) + ' · ' + esc(c.rel || '') + (c.date ? ' · ' + esc(c.date) : '') + '</span></li>';
          }).join('') + '</ul>' : '') : '<div class="dq-empty">의원-단체·의원-기업 직접 간선(내부 236·19)은 행 단위 목록이 공개 번들에 없습니다.</div>') +
        (member ? '<h4>과방위 1호 의원 프로파일</h4><ul><li>' + esc(member.party) + ' · ' + esc(member.district) + ' · ' + esc(member.terms) + ' · 상임위 ' + esc((member.committees || []).join(', ')) + ' · 최근 30일 대표발의 ' + num((member.stats || {}).repRecent30) + ' · 공동발의 ' + num((member.stats || {}).coRecent30) + '</li></ul>' : '') +
        '<h4>출처</h4><p class="nm">seminar-lobby.json(seminars.csv 공개 상세 278건 · lawmaker-org-contacts.csv 158건) · seminars.json(전수 23,483 집계) · bills.json(대표발의 의안 3,558) · lawmakers.json(열린국회정보 ALLNAMEMBER, 15~22대 1,500명) · graph2.json · witness-pairs.json(상위 500행) · cross.json(과방위 1호) · internal.json.</p>';

      var html = hero +
        '<div class="drw-stats">' + stats.map(function (s) {
          return '<div class="drw-stat"><b>' + (s[1] == null ? '—' : num(s[1])) + '</b><span>' + esc(s[0]) + (person ? '' : ' (현직 기준)') + '</span></div>';
        }).join('') + '</div>' +
        '<p class="drw-note">숫자·원문 기준: ' + (person ? 'lawmakers.json (열린국회정보 ALLNAMEMBER · 확인 ' + esc(person.checked_date || '') + ')' : 'internal.json') + ' · 아래 지도는 1순위로 <b>세미나 공동주최(단체·기업·기관·동료 의원)</b>만 굵게 그리고, 의안·쟁점·증인·위원회·공동발의는 2순위 보조 연결로 둡니다. 없는 연결은 빈칸으로 둡니다.</p>' +
        chips +
        '<div class="netw-svg-wrap" id="sl-map-wrap"></div>' +
        '<label class="sl-toggle"><input type="checkbox" id="sl-second" checked> 2순위 보조 연결 표시 — 의안·쟁점·증인·위원회·공동발의 (연한 점선)</label>' +
        '<div class="netw-list" id="sl-list">' +
        '<section class="sl-sec" data-slg="seminar">' + seminarSection + '</section>' +
        '<section class="sl-sec" data-slg="cobill">' + cobillSection + '</section>' +
        '<section class="sl-sec" data-slg="bills">' + billsSection + '</section>' +
        '<section class="sl-sec" data-slg="witness">' + witnessSection + '</section>' +
        '<section class="sl-sec" data-slg="all">' + allSection + '</section>' +
        '</div>';

      drw.setBody(html);

      var mapWrap = drw.body.querySelector('#sl-map-wrap');
      function renderMap(showSecond) { mapWrap.innerHTML = svgMap(name, lobbyNodes, secondNodes, showSecond); }
      renderMap(true);
      var chk = drw.body.querySelector('#sl-second');
      if (chk) chk.addEventListener('change', function () { renderMap(chk.checked); });

      var chipEls = drw.body.querySelectorAll('[data-slchip]');
      function applyChip(chip) {
        chipEls.forEach(function (c) {
          var on = c.getAttribute('data-slchip') === chip;
          c.classList.toggle('active', on);
          c.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        drw.body.querySelectorAll('[data-slg]').forEach(function (sec) {
          var g = sec.getAttribute('data-slg');
          sec.style.display = (chip === 'all' || g === chip) ? '' : 'none';
        });
      }
      chipEls.forEach(function (c) { c.addEventListener('click', function () { applyChip(c.getAttribute('data-slchip')); }); });
      applyChip('seminar');
    }).catch(function (e) {
      drw.setBody('<div class="dq-empty">불러오기 실패: ' + esc(e.message || e) + '</div>');
    });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-net]');
    if (!b) return;
    e.preventDefault();
    open(b.getAttribute('data-net'));
  });

  window.PANSE_NETWORK = { open: open };
})();
