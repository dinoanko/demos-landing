/* 판세 의원 연결망 (2026-12-26 SaaS v2)
   ⑥ 의원 표의 대표발의 · 공동발의 · 세미나 주최 · 증인 질의 숫자를 누르면
   그 의원의 연결(의안·쟁점·증인·세미나·위원회·공동발의·단체·기업 경유)을 SVG 노드-엣지 + 근거 리스트로 띄운다. */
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

  var DRW = null;
  function drawer() {
    if (!DRW && window.PANSE_DRAWER) DRW = window.PANSE_DRAWER('netw');
    return DRW;
  }

  var KIND = {
    bill: { color: '#6F7C4F', label: '의안 (대표발의)' },
    issue: { color: '#111315', label: '쟁점' },
    witness: { color: '#1E4E8C', label: '증인·참고인' },
    seminar: { color: '#A86B0E', label: '정책세미나 주최' },
    committee: { color: '#766F62', label: '위원회' },
    co: { color: '#0E7A5F', label: '공동발의 의원' },
    org: { color: '#C43D22', label: '단체 (과방위 매트릭스)' },
    company: { color: '#1E4E8C', label: '기업 (단체 경유)' }
  };

  function svgMap(name, nodes) {
    var W = 560, H = 340, cx = 280, cy = 170;
    var n = nodes.length;
    var parts = [];
    var placed = nodes.map(function (nd, i) {
      var ang = (-90 + (360 / Math.max(n, 1)) * i) * Math.PI / 180;
      var ring = n <= 12 ? 120 : (i % 2 === 0 ? 110 : 152);
      var x = cx + Math.cos(ang) * ring;
      var y = cy + Math.sin(ang) * ring;
      return { nd: nd, x: x, y: y };
    });
    parts.push('<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(name) + ' 의원 연결망">');
    placed.forEach(function (p) {
      parts.push('<line x1="' + cx + '" y1="' + cy + '" x2="' + p.x.toFixed(1) + '" y2="' + p.y.toFixed(1) + '" stroke="rgba(17,19,21,.22)" stroke-width="1"/>');
    });
    parts.push('<circle cx="' + cx + '" cy="' + cy + '" r="10" fill="#C43D22"/>');
    parts.push('<text x="' + cx + '" y="' + (cy + 24) + '" text-anchor="middle" class="n-center">' + esc(name) + '</text>');
    placed.forEach(function (p) {
      var c = KIND[p.nd.kind] ? KIND[p.nd.kind].color : '#666';
      var right = p.x >= cx;
      parts.push('<g><title>' + esc(p.nd.kindLabel || p.nd.kind) + ' · ' + esc(p.nd.full || p.nd.label) + (p.nd.count != null ? ' · ' + num(p.nd.count) : '') + '</title>' +
        '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="6" fill="' + c + '"/>' +
        '<text x="' + (p.x + (right ? 9 : -9)).toFixed(1) + '" y="' + (p.y + 3.5).toFixed(1) + '" text-anchor="' + (right ? 'start' : 'end') + '">' + esc(p.nd.label) + '</text></g>');
    });
    parts.push('</svg>');
    var legend = Object.keys(KIND).map(function (k) {
      return '<span><i style="background:' + KIND[k].color + '"></i>' + esc(KIND[k].label) + '</span>';
    }).join('');
    return '<div class="netw-svg-wrap">' + parts.join('') + '<div class="netw-legend">' + legend + '</div></div>';
  }

  function open(name) {
    var drw = drawer();
    if (!drw) return;
    drw.open('의원 연결망 · LAWMAKER NETWORK', name, '연결 데이터를 불러오는 중…', '<div class="dq-empty">불러오는 중입니다…</div>');
    Promise.all([get('bills'), get('lawmakers'), get('internal'), get('graph2'), get('witness-pairs'), get('seminars'), get('cross')]).then(function (res) {
      var bills = res[0].bills || [], law = res[1], internal = res[2], g = res[3], wp = res[4], sm = res[5], cross = res[6];
      var person = (law.persons || []).filter(function (p) { return p.name === name; })[0] || null;
      var cur = (internal.lawmakers || []).filter(function (m) { return m.name === name; })[0] || null;
      var myBills = bills.filter(function (b) { return b.proposer === name; }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
      var issueCount = {};
      myBills.forEach(function (b) { (b.issues || []).forEach(function (i) { issueCount[i] = (issueCount[i] || 0) + 1; }); });
      var issues = Object.keys(issueCount).sort(function (a, b) { return issueCount[b] - issueCount[a]; });
      var wit = (wp.topAggregate || []).filter(function (w) { return w['의원'] === name; }).sort(function (a, b) { return Number(b['질의횟수'] || 0) - Number(a['질의횟수'] || 0); });
      var semRows = (sm.topHosts || []).filter(function (h) { return h.name && (h.name === name + ' 의원실' || h.name.indexOf(name) >= 0); });
      var semCount = semRows.reduce(function (s, h) { return s + Number(h.count || 0); }, 0);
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

      var stats = person
        ? [['대표발의', person.bills_lead], ['공동발의', person.bills_co], ['세미나 주최', person.seminar_host_edges], ['증인 질의', person.witness_questions]]
        : (cur ? [['대표발의', cur.repBillCount], ['공동발의', cur.coBillCount], ['세미나 주최', null], ['증인 질의', null]] : []);
      var metaLine = cur ? (cur.party + ' · ' + cur.committee + ' · ' + cur.district + ' · ' + (cur.terms || '')) : (person ? (person.parties + ' · ' + person.districts + ' · ' + person.terms_15_22 + '대') : '현직 22대 명부에 없음');
      var sub = metaLine + (person ? ' · 확인일 ' + esc(person.checked_date || '') : '');
      drw.el.querySelector('.drw-eyebrow').textContent = '의원 연결망 · LAWMAKER NETWORK';
      drw.el.querySelector('h3').textContent = name;
      drw.el.querySelector('p').textContent = sub;

      /* 노드 구성 */
      var nodes = [];
      myBills.slice(0, 4).forEach(function (b) {
        nodes.push({ kind: 'bill', kindLabel: '의안', label: b.title.length > 11 ? b.title.slice(0, 11) + '…' : b.title, full: b.title, count: 1 });
      });
      issues.slice(0, 3).forEach(function (i) { nodes.push({ kind: 'issue', kindLabel: '쟁점', label: i, full: i, count: issueCount[i] }); });
      wit.slice(0, 3).forEach(function (w) { nodes.push({ kind: 'witness', kindLabel: '증인·참고인', label: w['상대이름'], full: w['상대이름'] + ' ' + (w['상대구분'] || ''), count: Number(w['질의횟수'] || 0) }); });
      if (semCount) nodes.push({ kind: 'seminar', kindLabel: '세미나 주최', label: '세미나 ' + num(semCount) + '건', full: name + ' 의원실 주최 집계', count: semCount });
      committees.slice(0, 2).forEach(function (c) { nodes.push({ kind: 'committee', kindLabel: '위원회', label: c.length > 12 ? c.slice(0, 12) + '…' : c, full: c }); });
      clusters.slice(0, 2).forEach(function (c) { var o = c.a === name ? c.b : c.a; nodes.push({ kind: 'co', kindLabel: '공동발의 의원', label: o, full: name + ' × ' + o + ' 공동발의 ' + c.n + '건', count: c.n }); });
      matrixOrgs.slice(0, 2).forEach(function (o) { nodes.push({ kind: 'org', kindLabel: '단체', label: o.length > 11 ? o.slice(0, 11) + '…' : o, full: o }); });
      companies.slice(0, 2).forEach(function (c) { nodes.push({ kind: 'company', kindLabel: '기업(단체 경유)', label: c.name, full: c.name + ' · ' + c.org + ' ' + (c.rel || '') }); });

      var html = '<div class="drw-stats">' + stats.map(function (s) {
        return '<div class="drw-stat"><b>' + (s[1] == null ? '—' : num(s[1])) + '</b><span>' + esc(s[0]) + (person ? '' : ' (현직 기준)') + '</span></div>';
      }).join('') + '</div>' +
        '<p class="drw-note">숫자·원문 기준: ' + (person ? 'lawmakers.json (열린국회정보 ALLNAMEMBER · 확인 ' + esc(person.checked_date || '') + ')' : 'internal.json') + ' · 아래 지도는 공개 JSON에서 실제로 보유한 연결만 그렸습니다. 없는 연결은 빈칸으로 둡니다.</p>' +
        svgMap(name, nodes) +
        '<div class="netw-list">' +
        '<h4>대표발의 의안 ' + num(myBills.length) + '건 (공개 의안 스냅샷 기준)</h4>' +
        (myBills.length ? '<ul>' + myBills.slice(0, 8).map(function (b) {
          return '<li><a href="#bill/' + enc(b.id) + '">' + esc(b.title) + '</a> ' + (safeUrl(b.url) ? '<a class="nm" href="' + esc(safeUrl(b.url)) + '" target="_blank" rel="noopener">원문 ↗</a>' : '') +
            ' <span class="nm">' + esc(b.stage || '') + ' · ' + esc(b.committee || '') + ' · ' + esc(day(b.date)) + '</span></li>';
        }).join('') + '</ul>' + (myBills.length > 8 ? '<div class="nm">외 ' + num(myBills.length - 8) + '건</div>' : '') : '<div class="dq-empty">공개 의안 스냅샷(22대 3,558건)에 이 의원의 대표발의가 없습니다.' + (person ? ' 누적 대표발의 ' + num(person.bills_lead) + '건은 요약 수치만 공개됩니다(15~22대 전수 간선은 비공개).' : '') + '</div>') +
        '<h4>쟁점 ' + num(issues.length) + '개</h4>' +
        (issues.length ? '<ul>' + issues.slice(0, 8).map(function (i) { return '<li><a href="#issue/' + enc(i) + '">' + esc(i) + '</a> <span class="nm">' + num(issueCount[i]) + '건</span></li>'; }).join('') + '</ul>' : '<div class="dq-empty">태그된 쟁점 없음</div>') +
        '<h4>공동발의 의원 (과방위 1호 공동발의 클러스터)</h4>' +
        (clusters.length ? '<ul>' + clusters.slice(0, 6).map(function (c) {
          var o = c.a === name ? c.b : c.a;
          return '<li><a href="#" data-net="' + esc(o) + '">' + esc(o) + '</a> <span class="nm">공동발의 ' + num(c.n) + '건 · ' + esc(c.aParty || '') + ' / ' + esc(c.bParty || '') + '</span></li>';
        }).join('') + '</ul>' : '<div class="dq-empty">보유 공개 데이터 없음 — 공동발의 의원 동시발의 목록은 과방위 1호(19명) 클러스터 표본만 공개되어 있습니다.</div>') +
        '<h4>증인·참고인 질의 ' + num(wit.length) + '건 (상위 500행 기준)</h4>' +
        (wit.length ? '<ul>' + wit.slice(0, 8).map(function (w) {
          return '<li>' + esc(w['상대이름']) + ' <span class="nm">' + esc(w['상대구분'] || '') + (w['상대직위'] ? ' · ' + esc(w['상대직위']) : '') + ' · ' + esc(w['위원회'] || '') + ' · 질의 ' + num(w['질의횟수']) + '회 · 최근 ' + esc(w['최근일시'] || '') + '</span></li>';
        }).join('') + '</ul>' : '<div class="dq-empty">상위 500행에 이 의원의 증인 질의 쌍이 없습니다.</div>') +
        '<h4>정책세미나 주최</h4>' +
        (semRows.length ? '<ul>' + semRows.slice(0, 4).map(function (h) { return '<li>' + esc(h.name) + ' <span class="nm">주최 ' + num(h.count) + '건</span></li>'; }).join('') + '</ul>' : '<div class="dq-empty">세미나 주최 상위 200에 없습니다.</div>') +
        '<h4>위원회</h4>' + (committees.length ? '<ul>' + committees.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' : '<div class="dq-empty">그래프 위원회 간선 없음</div>') +
        '<h4>단체 · 기업 (' + (matrixMember ? '과방위 × 협회 매트릭스 대상' : '보유 공개 데이터 없음') + ')</h4>' +
        (matrixMember ? '<ul>' + matrixOrgs.map(function (o) { return '<li><a href="#org/' + enc(o) + '">' + esc(o) + '</a> <span class="nm">AI 기본법 쟁점 대조 창구</span></li>'; }).join('') + '</ul>' +
          (companies.length ? '<div class="nm" style="margin-top:4px">기업 — 단체 경유(간접). 의원-기업 직접 간선 아님:</div><ul>' + companies.map(function (c) {
            return '<li><a href="#company/' + enc(c.name) + '">' + esc(c.name) + '</a> <span class="nm">' + esc(c.org) + ' · ' + esc(c.rel || '') + (c.date ? ' · ' + esc(c.date) : '') + '</span></li>';
          }).join('') + '</ul>' : '') : '<div class="dq-empty">의원-단체·의원-기업 직접 간선(내부 236·19)은 행 단위 목록이 공개 번들에 없습니다.</div>') +
        (member ? '<h4>과방위 1호 의원 프로파일</h4><ul><li>' + esc(member.party) + ' · ' + esc(member.district) + ' · ' + esc(member.terms) + ' · 상임위 ' + esc((member.committees || []).join(', ')) + ' · 최근 30일 대표발의 ' + num((member.stats || {}).repRecent30) + ' · 공동발의 ' + num((member.stats || {}).coRecent30) + '</li></ul>' : '') +
        '<h4>출처</h4><p class="nm">bills.json(대표발의 의안 3,558) · lawmakers.json(열린국회정보 ALLNAMEMBER, 15~22대 1,500명) · graph2.json · witness-pairs.json(상위 500행) · seminars.json(전수 23,483) · cross.json(과방위 1호) · internal.json. 공동발의는 동의 아님 · 참석은 입장 아님 · 이름 기준 집계(동명이인 미분리).</p>' +
        '</div>';
      drw.setBody(html);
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
