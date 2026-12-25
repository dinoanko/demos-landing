/* 판세 의원 연결망 v4 (2026-12-26) — 의원 → 협회·단체 → 기업 2홉 로비 그래프
   상진 님 지시(텔레그램 #42·#43·#44):
   - #44 협회 노드에서 기업이 새끼치듯 부채꼴로 뻗는 2홉 방사형 SVG (기본 화면).
   - #43 라벨 정직화: '연결 협회·기관 X곳 · 2홉 기업 Y곳 · 동료 의원 Z명',
         '공개 상세 세미나 M건 / 전수 주최 N건', '표본 상세 M건 기준 (전수 N건의 나머지 상대 쌍은 공개 export 대기)'.
   - #42 공동발의 강등: 상단 KPI·기본 SVG 엣지에서 제외, 접힌 <details> '보조 참고 · 공동발의 (보좌진 네트워크)'로 맨 아래.
   데이터: seminar-lobby.json(공개 상세 세미나 278건 + 의원-단체 접점 158건) +
           org-company-branches.json(portfolio.json 공개 근거 5,958행 → 협회 11곳 → 기업 598링크) + seminars.json 전수 집계. */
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
  function clip(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function deg(d) { return d * Math.PI / 180; }

  var DRW = null;
  function drawer() {
    if (!DRW && window.PANSE_DRAWER) DRW = window.PANSE_DRAWER('netw');
    return DRW;
  }

  /* 보조 연결(2순위 토글) — 공동발의는 #42 반영으로 기본 지도에서 제외 */
  var KIND = {
    bill: { color: '#6F7C4F', label: '의안 (대표발의)' },
    issue: { color: '#111315', label: '쟁점' },
    witness: { color: '#1E4E8C', label: '증인·참고인' },
    committee: { color: '#766F62', label: '위원회' }
  };
  var ORG_COLOR = { '단체': '#C43D22', '정부기관': '#8A6D1F', '위원회': '#766F62', '정당': '#5B3A72', '국회·포럼': '#1E4E8C', '기업': '#1E4E8C', '미대조': '#8A8172' };
  var LEAF_COLOR = { mem: '#D97706', act: '#2563EB', branch: '#94A3B8' };
  var LEAF_LABEL = { mem: '회원·임원 소속', act: '협의회·행사·후원 등', branch: '지부·산하단체' };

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
  function orgColor(k) { return ORG_COLOR[k] || '#C43D22'; }
  function kindLabel(k) { return k === '미대조' ? '주최명 · 마스터 미대조' : (k === '단체' ? '협회·단체' : k); }

  /* ---------- 2홉 방사형 SVG: 의원 → 협회·단체 → 기업 ---------- */
  function svgMap2hop(name, orgs, opts) {
    var W = 820, H = 620, cx = 410, cy = 300;
    var R1 = 145, R2 = 268;
    var showPeers = !!opts.showPeers, showSecond = !!opts.showSecond;
    var perOrg = opts.perOrg || 3;
    var items = orgs.map(function (o) { return { t: 'org', o: o }; });
    if (showPeers) (opts.peers || []).forEach(function (p) { items.push({ t: 'peer', p: p }); });
    var n = items.length;
    items.forEach(function (it, i) {
      it.ang = n ? (-90 + 360 / n * i) : -90;
      it.x = cx + Math.cos(deg(it.ang)) * R1;
      it.y = cy + Math.sin(deg(it.ang)) * R1;
      it.r = it.t === 'peer' ? 5 : (5.5 + Math.min(Number(it.o.count || 1), 3) * 1.4);
      if (it.t === 'org' && it.o.branch) {
        var b = it.o.branch.b;
        var spacing = 360 / Math.max(n, 1);
        var halfAllowed = Math.max(5, Math.min(23, (spacing - 10) / 2));
        var kMax = Math.min(perOrg, b.top.length, Math.floor(2 * halfAllowed / 9.5) + 1);
        it.leaves = b.top.slice(0, Math.max(1, kMax));
        it.more = b.n - it.leaves.length;
        var k = it.leaves.length;
        var baseHalf = k <= 1 ? 0 : (k === 2 ? 10 : (k === 3 ? 13 : (k === 4 ? 17 : (k === 5 ? 20 : 23))));
        var half = Math.min(baseHalf, halfAllowed);
        it.clipN = (k <= 1 || (2 * half / (k - 1)) >= 11) ? 6 : 5;
        it.leaves = it.leaves.map(function (c, j) {
          var a = k <= 1 ? it.ang : it.ang - half + (2 * half) * j / (k - 1);
          return { c: c, ang: a, x: cx + Math.cos(deg(a)) * R2, y: cy + Math.sin(deg(a)) * R2 };
        });
      }
    });

    function ringLabel(it) {
      var aa = ((it.ang % 360) + 360) % 360;
      if (aa >= 225 && aa <= 315) return { anchor: 'middle', x: it.x, y: it.y - it.r - 6 };   /* 위(바깥) */
      if (aa >= 45 && aa <= 135) return { anchor: 'middle', x: it.x, y: it.y + it.r + 13 };   /* 아래(바깥) */
      if (aa < 45 || aa > 315) return { anchor: 'end', x: it.x - it.r - 5, y: it.y + 3.6 };   /* 오른쪽 → 안쪽으로 */
      return { anchor: 'start', x: it.x + it.r + 5, y: it.y + 3.6 };                            /* 왼쪽 → 안쪽으로 */
    }

    var P = [];
    P.push('<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(name) + ' 의원 의원→협회·단체→기업 2홉 로비 연결망">');

    /* 2순위 보조 연결 (토글) — 중앙 안쪽 작은 점선 점(라벨은 아래 캡션에) */
    if (showSecond && opts.secondNodes && opts.secondNodes.length) {
      var sn = opts.secondNodes.length;
      opts.secondNodes.forEach(function (nd, i) {
        var a = sn <= 1 ? -90 : (-135 + (270 / sn) * i);
        var x = cx + Math.cos(deg(a)) * 40, y = cy + Math.sin(deg(a)) * 40;
        var c = KIND[nd.kind] ? KIND[nd.kind].color : '#8a8578';
        P.push('<line x1="' + cx + '" y1="' + cy + '" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="rgba(17,19,21,.32)" stroke-width="1" stroke-dasharray="3 3"/>');
        P.push('<g><title>' + esc(nd.kindLabel || nd.kind) + ' · ' + esc(nd.full || nd.label) + (nd.count != null ? ' · ' + num(nd.count) : '') + '</title>' +
          '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3.2" fill="' + c + '" opacity=".92"/></g>');
      });
    }

    /* 1홉: 의원 → 협회·단체 (굵은 붉은 선) / 동료 의원(초록) */
    items.forEach(function (it) {
      if (it.t === 'peer') {
        P.push('<line x1="' + cx + '" y1="' + cy + '" x2="' + it.x.toFixed(1) + '" y2="' + it.y.toFixed(1) + '" stroke="#0E7A5F" stroke-width="1.5" stroke-opacity=".7"/>');
        return;
      }
      var c = orgColor(it.o.kind);
      var w = Math.min(1.6 + Number(it.o.count || 1) * 1.1, 5.4);
      var un = it.o.kind === '미대조';
      P.push('<line x1="' + cx + '" y1="' + cy + '" x2="' + it.x.toFixed(1) + '" y2="' + it.y.toFixed(1) + '" stroke="' + c + '" stroke-width="' + w.toFixed(1) + '" stroke-opacity="' + (un ? '.55' : '.85') + '"' + (un ? ' stroke-dasharray="7 4"' : '') + '/>');
    });

    /* 2홉: 협회 → 기업 가지선 (주황=회원·임원 소속 / 파랑=협의회·행사·후원 / 회색=지부·산하) */
    items.forEach(function (it) {
      if (it.t !== 'org' || !it.leaves) return;
      it.leaves.forEach(function (lf) {
        var kk = lf.c.k || 'act';
        P.push('<line x1="' + it.x.toFixed(1) + '" y1="' + it.y.toFixed(1) + '" x2="' + lf.x.toFixed(1) + '" y2="' + lf.y.toFixed(1) + '" stroke="' + (LEAF_COLOR[kk] || '#2563EB') + '" stroke-width="' + (1.1 + Math.min(Number(lf.c.r || 1) - 1, 2) * 0.5).toFixed(1) + '" stroke-opacity=".82"/>');
      });
    });

    /* 중앙 의원 */
    P.push('<circle cx="' + cx + '" cy="' + cy + '" r="15" fill="#111315"/>');
    P.push('<text x="' + cx + '" y="' + (cy + 33) + '" text-anchor="middle" class="n-center">' + esc(name) + '</text>');
    if (!n) P.push('<text x="' + cx + '" y="' + (cy - 28) + '" text-anchor="middle" class="n-sec">공개 상세 세미나 공동주최·접점 기록 없음</text>');

    /* 1홉 노드 + 라벨 */
    items.forEach(function (it) {
      var lp = ringLabel(it);
      if (it.t === 'peer') {
        P.push('<g><title>동료 의원 · ' + esc(it.p.n) + (it.p.p ? ' (' + esc(it.p.p) + ')' : '') + ' · 세미나 공동주최 ' + num(it.p.c) + '회</title>' +
          '<circle cx="' + it.x.toFixed(1) + '" cy="' + it.y.toFixed(1) + '" r="' + it.r.toFixed(1) + '" fill="#0E7A5F" stroke="#fff" stroke-width="1.3"/>' +
          '<text x="' + lp.x.toFixed(1) + '" y="' + lp.y.toFixed(1) + '" text-anchor="' + lp.anchor + '" class="n-peer">' + esc(clip(it.p.n, 4)) + '</text></g>');
        return;
      }
      var o = it.o;
      var tip = kindLabel(o.kind) + ' · ' + o.full + ' · 세미나·접점 ' + num(o.count) + '회' +
        (o.branch ? ' · 연결 기업 ' + num(o.branch.b.n) + '곳 (근거 ' + num(o.branch.b.r) + '행) — 클릭하면 전체 목록' : ' · 기업 포트폴리오 없음');
      var col = orgColor(o.kind);
      var un = o.kind === '미대조';
      P.push('<g class="n-org-g"' + (o.branch ? ' data-orgmore="' + esc(o.full) + '" style="cursor:pointer"' : '') + '><title>' + esc(tip) + '</title>' +
        '<circle cx="' + it.x.toFixed(1) + '" cy="' + it.y.toFixed(1) + '" r="' + it.r.toFixed(1) + '" fill="' + col + '" stroke="#fff" stroke-width="1.3"' + (un ? ' stroke-dasharray="2.5 2"' : '') + '/>' +
        '<text x="' + lp.x.toFixed(1) + '" y="' + lp.y.toFixed(1) + '" text-anchor="' + lp.anchor + '" class="n-org">' + esc(clip(o.full, 7)) +
        (o.branch ? '<tspan class="n-plus" dx="2">+' + num(it.more) + '곳</tspan>' : '') + '</text></g>');
    });

    /* 2홉 기업 노드 + 라벨 */
    items.forEach(function (it) {
      if (it.t !== 'org' || !it.leaves) return;
      it.leaves.forEach(function (lf) {
        var c = lf.c, kk = c.k || 'act';
        var col = LEAF_COLOR[kk] || '#2563EB';
        var right = Math.cos(deg(lf.ang)) >= 0;
        var tx = lf.x + (right ? 5 : -5), ty = lf.y + 3.2;
        var tip2 = '기업 · ' + c.n + ' · ' + (c.rel || '') + (c.sub ? ' (' + c.sub + ')' : '') + ' · ' + (LEAF_LABEL[kk] || kk) +
          ' · 근거 ' + num(c.r || 1) + '행' + (c.src ? ' · ' + c.src : '') + (c.d ? ' ' + day(c.d) : '') + ' — ' + it.o.full;
        P.push('<g><title>' + esc(tip2) + '</title>' +
          '<circle cx="' + lf.x.toFixed(1) + '" cy="' + lf.y.toFixed(1) + '" r="3.4" fill="' + col + '" stroke="#fff" stroke-width="1.2"/>' +
          '<text x="' + tx.toFixed(1) + '" y="' + ty.toFixed(1) + '" text-anchor="' + (right ? 'start' : 'end') + '" class="n-leaf">' + esc(clip(c.n, it.clipN || 6)) + '</text></g>');
      });
    });

    P.push('</svg>');
    var legend = '<div class="netw-legend">' +
      '<span><i style="background:#C43D22"></i>1홉 · 세미나·접점 협회·단체</span>' +
      '<span><i style="background:#D97706"></i>2홉 · 회원·임원 소속</span>' +
      '<span><i style="background:#2563EB"></i>2홉 · 협의회·행사·후원 등</span>' +
      '<span><i style="background:#94A3B8"></i>2홉 · 지부·산하단체</span>' +
      '<span><i style="background:#8A6D1F"></i>정부기관</span>' +
      '<span><i style="background:#8A8172"></i>(미대조) 점선</span>' +
      (showPeers ? '<span><i style="background:#0E7A5F"></i>동료 의원</span>' : '') +
      (showSecond ? '<span><i class="ln" style="background:rgba(17,19,21,.35)"></i>보조 연결 (의안·쟁점·증인·위원회)</span>' : '') +
      '</div>' +
      (showSecond && opts.secondNodes && opts.secondNodes.length
        ? '<div class="sl-sec-legend">보조 연결: ' + opts.secondNodes.map(function (nd) {
            return '<span>' + esc(nd.kindLabel || nd.kind) + ' <b>' + esc(trunc(nd.full || nd.label, 26)) + '</b>' + (nd.count != null ? ' (' + num(nd.count) + ')' : '') + '</span>';
          }).join(' · ') + '</div>'
        : '');
    return P.join('') + legend;
  }

  /* ---------- 드로어 ---------- */
  function open(name) {
    var drw = drawer();
    if (!drw) return;
    drw.open('의원 연결망 · 2-HOP LOBBY', name, '의원 → 협회·단체 → 기업 2홉 관계를 불러오는 중…', '<div class="dq-empty">불러오는 중입니다…</div>');
    Promise.all([get('bills'), get('lawmakers'), get('internal'), get('graph2'), get('witness-pairs'), get('seminars'), get('cross'), get('seminar-lobby'), get('org-company-branches')]).then(function (res) {
      var bills = res[0].bills || [], law = res[1], internal = res[2], g = res[3], wp = res[4], sm = res[5], cross = res[6], sl = res[7] || {}, br = res[8] || {};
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
      var marketCos = [];
      matrixOrgs.slice(0, 3).forEach(function (o) {
        var mk = (cross.market || {})[o];
        if (mk && mk.companies) mk.companies.slice(0, 2).forEach(function (c) { marketCos.push({ org: o, name: c.name, rel: c.rel, date: c.date, url: c.url }); });
      });

      /* 세미나 공동주최·접점 (seminar-lobby) */
      var lobby = (sl.lawmakers || {})[name] || null;
      var allSem = sl.seminars || [], allCon = sl.contacts || [];
      var detIds = lobby ? (lobby.detail_ids || []) : [];
      var semRows = detIds.map(function (id) { return allSem[id]; }).filter(Boolean).sort(function (a, b) { return String(b.d).localeCompare(String(a.d)); });
      var contacts = lobby ? (lobby.contact_ids || []).map(function (id) { return allCon[id]; }).filter(Boolean) : [];
      var partners = lobby ? (lobby.partners || []) : [];
      var orgPartners = partners.filter(function (p) { return p.k !== '의원'; });
      var lawPartners = partners.filter(function (p) { return p.k === '의원'; });
      var hostTotal = Number((lobby && lobby.host_total) || (person && person.seminar_host_edges) || 0);
      var topRank = lobby && lobby.top_rank ? lobby.top_rank : null;
      var cov = sl.coverage || {};
      var agg = cov.aggregate || {};

      /* 2홉: 협회·단체 → 기업 (org-company-branches.json) */
      var BO = br.orgs || {}, BAL = (br.meta && br.meta.alias) || {};
      function branchFor(pname) {
        if (BO[pname]) return { key: pname, b: BO[pname], aliasOf: null };
        var a = BAL[pname];
        if (a && BO[a]) return { key: a, b: BO[a], aliasOf: a };
        return null;
      }
      function viaText(p) {
        var a = [];
        if ((p.v || []).indexOf('세미나 공동주최') >= 0) a.push('세미나 공동주최');
        if ((p.v || []).indexOf('단체 접점') >= 0) a.push('단체 접점' + (p.ct ? ' · ' + p.ct : ''));
        return a.join(' / ');
      }
      var orgNodes = orgPartners.map(function (p) {
        return { full: p.n, kind: p.k, count: p.c, via: p.v || [], ct: p.ct || '', role: p.role || '', m: !!p.m, branch: branchFor(p.n) };
      });
      var compSeen = {}, compList = [];
      orgNodes.forEach(function (o) {
        if (!o.branch) return;
        var b = o.branch.b;
        b.top.concat(b.rest).forEach(function (c) { if (!compSeen[c.n]) { compSeen[c.n] = 1; compList.push(c.n); } });
      });
      var nTwoHop = compList.length;
      var nWithBranch = orgNodes.filter(function (o) { return !!o.branch; }).length;
      var KPOS = { '단체': 1, '정부기관': 2, '위원회': 2, '정당': 2, '국회·포럼': 2, '기업': 2, '미대조': 3 };
      function cmpOrg(a, b) {
        var pa = a.branch ? 0 : (KPOS[a.kind] != null ? KPOS[a.kind] : 2);
        var pb = b.branch ? 0 : (KPOS[b.kind] != null ? KPOS[b.kind] : 2);
        if (pa !== pb) return pa - pb;
        var ba = a.branch ? a.branch.b.n : 0, bb = b.branch ? b.branch.b.n : 0;
        if (bb !== ba) return bb - ba;
        if (b.count !== a.count) return b.count - a.count;
        return a.full.localeCompare(b.full);
      }
      var sortedOrgs = orgNodes.slice().sort(cmpOrg);
      var mapOrgs = sortedOrgs.slice(0, 8);
      var wb = mapOrgs.filter(function (o) { return !!o.branch; }).length;
      var perOrg = wb >= 7 ? 3 : (wb >= 5 ? 4 : (wb >= 3 ? 5 : 6));
      var peerPool = lawPartners.slice().sort(function (a, b) { return b.c - a.c; });
      var peersShown = peerPool.slice(0, Math.max(0, Math.min(12 - mapOrgs.length, 8)));

      var stats = person
        ? [['대표발의', person.bills_lead], ['세미나 주최', person.seminar_host_edges], ['증인 질의', person.witness_questions]]
        : (cur ? [['대표발의', cur.repBillCount], ['세미나 주최', null], ['증인 질의', null]] : []);
      var metaLine = cur ? (cur.party + ' · ' + cur.committee + ' · ' + cur.district + ' · ' + (cur.terms || '')) : (person ? (person.parties + ' · ' + person.districts + ' · ' + person.terms_15_22 + '대') : '현직 22대 명부에 없음');
      var sub = metaLine + (person ? ' · 확인일 ' + esc(person.checked_date || '') : '');
      drw.el.querySelector('.drw-eyebrow').textContent = '의원 연결망 · 2-HOP LOBBY';
      drw.el.querySelector('h3').textContent = name;
      drw.el.querySelector('p').textContent = sub;

      /* ---- 상단 요약: 숫자 뜻을 분리해 정직하게 ---- */
      var hero = '<div class="sl-hero">' +
        '<div class="sl-hero-t">의원 → 협회·단체 → 기업 2홉 로비 그래프 <span>세미나·접점으로 엮인 협회에서 실제 연결된 기업까지 — 기본 화면은 2홉 체인만 그립니다</span></div>' +
        '<div class="sl-hero-grid">' +
        '<div><b>' + num(orgPartners.length) + '</b><span>연결 협회·기관</span></div>' +
        '<div><b>' + num(nTwoHop) + '</b><span>2홉 기업 <small>(협회 ' + num(nWithBranch) + '곳 경유)</small></span></div>' +
        '<div><b>' + num(lawPartners.length) + '</b><span>동료 의원</span></div>' +
        '<div><b>' + num(semRows.length) + '</b><span>공개 상세 세미나</span></div>' +
        '<div><b>' + num(hostTotal) + '</b><span>전수 주최' + (topRank ? ' · 상위 ' + num(topRank) + '위' : '') + '</span></div>' +
        '</div>' +
        '<div class="sl-hero-note">표본 상세 ' + num(semRows.length) + '건 기준 (전수 ' + num(hostTotal) + '건의 나머지 상대 쌍은 공개 export 대기) · 2홉 기업은 협회→기업 공개 포트폴리오(근거 ' + num((br.meta && br.meta.portfolio && br.meta.portfolio.evidence_rows) || 5958) + '행) 기준</div>' +
        '</div>';

      /* ---- 1차 선택 칩 (공동발의는 맨 끝 보조) ---- */
      var chips = '<div class="sl-chips" role="tablist" aria-label="연결 근거 필터 — 기본 협회→기업 2홉">' +
        '<button type="button" class="sl-chip active" data-slchip="twohop" role="tab" aria-selected="true">협회→기업 2홉 <i>' + num(nTwoHop) + '</i></button>' +
        '<button type="button" class="sl-chip" data-slchip="seminar" role="tab" aria-selected="false">세미나 전체(동료 포함) <i>' + num(partners.length) + '</i></button>' +
        '<button type="button" class="sl-chip" data-slchip="bills" role="tab" aria-selected="false">의안/쟁점 <i>' + num(myBills.length + issues.length) + '</i></button>' +
        '<button type="button" class="sl-chip" data-slchip="witness" role="tab" aria-selected="false">증인 <i>' + num(wit.length) + '</i></button>' +
        '<button type="button" class="sl-chip" data-slchip="cobill" role="tab" aria-selected="false">보조(공동발의) <i>' + num(clusters.length) + '</i></button>' +
        '</div>';

      /* ---- 2홉 섹션 (기본) ---- */
      function compTable(list) {
        return '<table class="sl-rank sl-cotab"><thead><tr><th>기업</th><th>관계</th><th>근거</th><th>출처</th></tr></thead><tbody>' +
          list.map(function (c) {
            var su = safeUrl(c.u);
            var nm = su ? '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">' + esc(c.n) + ' ↗</a>' : esc(c.n);
            var rel = esc(c.rel || '') + (c.sub ? ' <span class="nm">' + esc(c.sub) + '</span>' : '');
            var src = esc(c.src || '') + (c.d ? ' · ' + esc(day(c.d)) : '');
            return '<tr><td>' + nm + '</td><td>' + rel + '</td><td class="sl-n">' + num(c.r) + '</td><td class="sl-via">' + src + '</td></tr>';
          }).join('') + '</tbody></table>';
      }
      var branchOrgs = sortedOrgs.filter(function (o) { return !!o.branch; });
      var branchHtml = branchOrgs.map(function (o, i) {
        var b = o.branch.b;
        var topRows = b.top.slice(0, 6);
        var restAll = b.top.slice(6).map(function (e) { return { n: e.n, r: e.r, rel: e.rel, k: e.k }; }).concat(b.rest || []);
        var moreN = b.n - topRows.length;
        return '<div class="sl-branch" data-slbr="' + esc(o.full) + '">' +
          '<div class="sl-branch-h"><b>' + esc(o.full) + '</b> ' + kindBadge(o.kind) +
          (viaText(o) ? ' <span class="nm">' + esc(viaText(o)) + '</span>' : '') +
          (o.branch.aliasOf ? ' <span class="nm">(이름 대조: ' + esc(o.branch.aliasOf) + ')</span>' : '') +
          ' <span class="sl-arrow">→</span> 기업 <b>' + num(b.n) + '</b>곳 <span class="nm">· 근거 ' + num(b.r) + '행</span></div>' +
          compTable(topRows) +
          (moreN > 0 ? '<button type="button" class="sl-more" data-orgmore="' + esc(o.full) + '" data-more-n="' + moreN + '" data-total-n="' + b.n + '" aria-expanded="false">+' + num(moreN) + '곳 더 보기 (전체 ' + num(b.n) + '곳)</button>' +
            '<div class="sl-rest" hidden><ul class="sl-rest-list">' + restAll.map(function (c) {
              return '<li>' + esc(c.n) + ' <span class="nm">' + esc(c.rel || '') + (c.r > 1 ? ' · ' + num(c.r) + '행' : '') + '</span></li>';
            }).join('') + '</ul></div>' : '') +
          '</div>';
      }).join('');

      var noBranch = sortedOrgs.filter(function (o) { return !o.branch; });
      var noBranchHtml = '';
      if (noBranch.length) {
        noBranchHtml = '<h4>연결 기업 데이터 없음 <span class="sl-cnt">' + num(noBranch.length) + '곳</span></h4>' +
          '<p class="sl-note-sm">공개 기업 포트폴리오(상위 100개 협회·단체)에 없는 협회·기관이라 2홉 기업이 비어 있습니다. 연결이 없다는 뜻이 아니라 공개 수집분이 없다는 뜻입니다.</p>' +
          '<table class="sl-rank"><thead><tr><th>협회·기관</th><th>구분</th><th>세미나·접점</th><th>근거</th></tr></thead><tbody>' +
          noBranch.map(function (o) {
            var nm = (o.kind === '단체' && o.m) ? '<a href="#org/' + enc(o.full) + '">' + esc(o.full) + '</a>' : esc(o.full);
            return '<tr><td>' + nm + '</td><td>' + kindBadge(o.kind) + '</td><td class="sl-n">' + num(o.count) + '</td><td class="sl-via">' + esc(viaText(o)) + (o.role ? ' <span class="nm">(' + esc(o.role) + ')</span>' : '') + '</td></tr>';
          }).join('') + '</tbody></table>';
      }
      var twohopNote = !orgNodes.length
        ? '<div class="sl-empty"><b>공개 세미나 공동주최·단체 접점 기록 없음</b><br>' +
          (hostTotal ? '국회 정책세미나 전수 23,483건 집계에는 주최 ' + num(hostTotal) + '건으로 잡히지만, 개별 세미나 제목·일자·공동주최 상대가 붙는 공개 상세 표본(2026년 수집 278건)에는 이 의원 주최 세미나가 없습니다.' : '국회 정책세미나 전수 23,483건 집계에도 이 의원 주최 기록이 없습니다.') + '</div>'
        : '';
      var twohopSection = twohopNote +
        '<h4>2홉 로비 체인 — 의원 → 협회·단체 → 기업 <span class="sl-cnt">협회 ' + num(nWithBranch) + '곳 → 기업 ' + num(nTwoHop) + '곳</span></h4>' +
        (branchHtml || '') +
        noBranchHtml +
        '<p class="sl-foot">2홉 경로: 의원 → (세미나 공동주최·단체 접점) 협회·단체 → (포트폴리오 공개 근거) 기업. ' +
        '포트폴리오 100곳 · 기업 4,377곳 · 연결 4,902쌍 · 근거 5,958행(2026-12-23 수집) 중 이 의원의 협회·단체와 이름이 대조되는 ' + num(Object.keys(BO).length) + '곳(' + num((br.meta && br.meta.included_company_links) || 598) + '링크)만 수록. ' +
        '관계는 회원사·임원사·협의회 참여·후원·지부·산하단체 등 — 소속·접촉은 입장·동의 아님. 이름 기준 대조(금융투자협회=한국금융투자협회 등 공식 약칭 포함). 개별 기업 근거는 이름을 클릭하면 원문 출처로 열립니다.</p>';

      /* ---- 세미나 전체(동료 포함) 섹션 ---- */
      function partnerRowsOf(list) {
        return list.map(function (p) {
          var isLaw = p.k === '의원';
          var nm;
          if (isLaw) nm = '<a href="#" data-net="' + esc(p.n) + '">' + esc(p.n) + '</a>' + (p.p ? ' <span class="nm">' + esc(p.p) + '</span>' : '');
          else if (p.m && p.k === '단체') nm = '<a href="#org/' + enc(p.n) + '">' + esc(p.n) + '</a>';
          else nm = esc(p.n);
          var role = p.role ? ' <span class="nm">(' + esc(p.role) + ')</span>' : '';
          return '<tr><td>' + nm + '</td><td>' + kindBadge(p.k) + '</td><td class="sl-n">' + num(p.c) + '</td><td class="sl-via">' + esc(viaText(p)) + role + '</td></tr>';
        }).join('');
      }
      function partnerTable(list) {
        return '<table class="sl-rank"><thead><tr><th>상대</th><th>구분</th><th>횟수</th><th>근거</th></tr></thead><tbody>' + partnerRowsOf(list) + '</tbody></table>';
      }
      var hasHostPartners = partners.some(function (p) { return (p.v || []).indexOf('세미나 공동주최') >= 0; });
      var rankBlock = '';
      if (partners.length) {
        rankBlock = '<h4>' + (hasHostPartners ? '세미나 공동주최·접점 상대 랭킹' : '단체 접점 상대 랭킹') + ' <span class="sl-cnt">' + num(partners.length) + '곳</span></h4>' +
          (orgPartners.length ? '<div class="sl-sub">외부 협회·단체·기관 <b>' + num(orgPartners.length) + '</b>곳</div>' + partnerTable(orgPartners) : '') +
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

      /* ---- 보조 참고 · 공동발의 (접힘) ---- */
      var cobillList = clusters.length ? '<ul>' + clusters.slice(0, 12).map(function (c) {
        var o = c.a === name ? c.b : c.a;
        return '<li><a href="#" data-net="' + esc(o) + '">' + esc(o) + '</a> <span class="nm">공동발의 ' + num(c.n) + '건 · ' + esc(c.aParty || '') + ' / ' + esc(c.bParty || '') + '</span></li>';
      }).join('') + '</ul>' : '<div class="dq-empty">보유 공개 데이터 없음 — 공동발의 의원 동시발의 목록은 과방위 1호(19명) 클러스터 표본만 공개되어 있습니다.</div>';
      var cobillSection = '<details class="sl-cobill"><summary>보조 참고 · 공동발의 (보좌진 네트워크)</summary>' +
        '<p class="sl-note-sm">공동발의는 보좌진끼리 엮인 네트워크에 가까워 메인 지표·기본 지도에서 빼고 여기 접어 두었습니다. 과방위 1호 공동발의 클러스터 표본 기준입니다.</p>' + cobillList + '</details>' +
        '<details class="sl-cobill"><summary>참고 · 위원회 · 과방위 1호 프로파일 · 출처</summary>' +
        '<h4>위원회</h4>' + (committees.length ? '<ul>' + committees.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' : '<div class="dq-empty">그래프 위원회 간선 없음</div>') +
        '<h4>단체 · 기업 (' + (matrixMember ? '과방위 × 협회 매트릭스 대상' : '보유 공개 데이터 없음') + ')</h4>' +
        (matrixMember ? '<ul>' + matrixOrgs.map(function (o) { return '<li><a href="#org/' + enc(o) + '">' + esc(o) + '</a> <span class="nm">AI 기본법 쟁점 대조 창구</span></li>'; }).join('') + '</ul>' +
          (marketCos.length ? '<div class="nm" style="margin-top:4px">기업 — 단체 경유(간접). 의원-기업 직접 간선 아님:</div><ul>' + marketCos.map(function (c) {
            return '<li><a href="#company/' + enc(c.name) + '">' + esc(c.name) + '</a> <span class="nm">' + esc(c.org) + ' · ' + esc(c.rel || '') + (c.date ? ' · ' + esc(c.date) : '') + '</span></li>';
          }).join('') + '</ul>' : '') : '<div class="dq-empty">의원-단체·의원-기업 직접 간선(내부 236·19)은 행 단위 목록이 공개 번들에 없습니다.</div>') +
        (member ? '<h4>과방위 1호 의원 프로파일</h4><ul><li>' + esc(member.party) + ' · ' + esc(member.district) + ' · ' + esc(member.terms) + ' · 상임위 ' + esc((member.committees || []).join(', ')) + ' · 최근 30일 대표발의 ' + num((member.stats || {}).repRecent30) + ' · 공동발의 ' + num((member.stats || {}).coRecent30) + '</li></ul>' : '') +
        '<h4>출처</h4><p class="nm">seminar-lobby.json(seminars.csv 공개 상세 278건 · lawmaker-org-contacts.csv 158건) · org-company-branches.json(portfolio.json 공개 근거 5,958행에서 대조 협회 11곳만 경량화) · seminars.json(전수 23,483 집계) · bills.json(대표발의 의안 3,558) · lawmakers.json(열린국회정보 ALLNAMEMBER, 15~22대 1,500명) · graph2.json · witness-pairs.json(상위 500행) · cross.json(과방위 1호) · internal.json.</p>' +
        '</details>';

      /* ---- 의안 / 쟁점 / 증인 (기존) ---- */
      var billsSection = '<h4>대표발의 의안 ' + num(myBills.length) + '건 (공개 의안 스냅샷 기준)</h4>' +
        (myBills.length ? '<ul>' + myBills.slice(0, 12).map(function (b) {
          return '<li><a href="#bill/' + enc(b.id) + '">' + esc(b.title) + '</a> ' + (safeUrl(b.url) ? '<a class="nm" href="' + esc(safeUrl(b.url)) + '" target="_blank" rel="noopener">원문 ↗</a>' : '') +
            ' <span class="nm">' + esc(b.stage || '') + ' · ' + esc(b.committee || '') + ' · ' + esc(day(b.date)) + '</span></li>';
        }).join('') + '</ul>' + (myBills.length > 12 ? '<div class="nm">외 ' + num(myBills.length - 12) + '건</div>' : '') : '<div class="dq-empty">공개 의안 스냅샷(22대 3,558건)에 이 의원의 대표발의가 없습니다.' + (person ? ' 누적 대표발의 ' + num(person.bills_lead) + '건은 요약 수치만 공개됩니다(15~22대 전수 간선은 비공개).' : '') + '</div>') +
        '<h4>쟁점 ' + num(issues.length) + '개</h4>' +
        (issues.length ? '<ul>' + issues.slice(0, 12).map(function (i) { return '<li><a href="#issue/' + enc(i) + '">' + esc(i) + '</a> <span class="nm">' + num(issueCount[i]) + '건</span></li>'; }).join('') + '</ul>' : '<div class="dq-empty">태그된 쟁점 없음</div>');
      var witnessSection = '<h4>증인·참고인 질의 ' + num(wit.length) + '건 (상위 500행 기준)</h4>' +
        (wit.length ? '<ul>' + wit.slice(0, 12).map(function (w) {
          return '<li>' + esc(w['상대이름']) + ' <span class="nm">' + esc(w['상대구분'] || '') + (w['상대직위'] ? ' · ' + esc(w['상대직위']) : '') + ' · ' + esc(w['위원회'] || '') + ' · 질의 ' + num(w['질의횟수']) + '회 · 최근 ' + esc(w['최근일시'] || '') + '</span></li>';
        }).join('') + '</ul>' : '<div class="dq-empty">상위 500행에 이 의원의 증인 질의 쌍이 없습니다.</div>');

      /* ---- 2순위 보조 연결 노드 (공동발의 제외) ---- */
      var secondNodes = [];
      myBills.slice(0, 2).forEach(function (b) { secondNodes.push({ kind: 'bill', kindLabel: '의안', label: trunc(b.title, 12), full: b.title, count: 1 }); });
      issues.slice(0, 2).forEach(function (i) { secondNodes.push({ kind: 'issue', kindLabel: '쟁점', label: i, full: i, count: issueCount[i] }); });
      wit.slice(0, 2).forEach(function (w) { secondNodes.push({ kind: 'witness', kindLabel: '증인·참고인', label: w['상대이름'], full: w['상대이름'] + ' ' + (w['상대구분'] || ''), count: Number(w['질의횟수'] || 0) }); });
      committees.slice(0, 1).forEach(function (c) { secondNodes.push({ kind: 'committee', kindLabel: '위원회', label: trunc(c, 11), full: c }); });

      var mapCap = '<p class="sl-map-cap">지도: 2홉 기업이 있는 협회·단체부터 ' + num(mapOrgs.length) + '곳' +
        (orgPartners.length > mapOrgs.length ? ' (나머지 ' + num(orgPartners.length - mapOrgs.length) + '곳은 아래 목록)' : '') +
        ' · 협회마다 대표 기업 ' + num(perOrg) + '곳을 부채꼴로 그리고 나머지는 노드의 <b>+M곳</b>(클릭) 또는 아래 목록에서 펼칩니다.</p>';

      var html = hero +
        '<div class="drw-stats">' + stats.map(function (s) {
          return '<div class="drw-stat"><b>' + (s[1] == null ? '—' : num(s[1])) + '</b><span>' + esc(s[0]) + (person ? '' : ' (현직 기준)') + '</span></div>';
        }).join('') + '</div>' +
        '<p class="drw-note">숫자·원문 기준: ' + (person ? 'lawmakers.json (열린국회정보 ALLNAMEMBER · 확인 ' + esc(person.checked_date || '') + ')' : 'internal.json') + ' · 지도는 기본 <b>2홉(의원 → 협회·단체 → 기업)</b>만 그립니다. 동료 의원·의안·쟁점·증인·위원회는 토글로 켜고, 공동발의는 맨 아래 접힌 <b>보조 참고</b>로 내렸습니다. 없는 연결은 빈칸으로 둡니다.</p>' +
        chips +
        mapCap +
        '<div class="netw-svg-wrap" id="sl-map-wrap"></div>' +
        '<div class="sl-toggles">' +
        '<label class="sl-toggle"><input type="checkbox" id="sl-peers"> 동료 의원 표시 <span class="nm">(' + num(lawPartners.length) + '명)</span> — 기본 숨김(2홉 체인만)</label>' +
        '<label class="sl-toggle"><input type="checkbox" id="sl-second"> 보조 연결 표시 — 의안·쟁점·증인·위원회 (연한 점선)</label>' +
        '</div>' +
        '<div class="netw-list" id="sl-list">' +
        '<section class="sl-sec" data-slg="twohop">' + twohopSection + '</section>' +
        '<section class="sl-sec" data-slg="seminar" style="display:none">' + seminarSection + '</section>' +
        '<section class="sl-sec" data-slg="bills" style="display:none">' + billsSection + '</section>' +
        '<section class="sl-sec" data-slg="witness" style="display:none">' + witnessSection + '</section>' +
        '<section class="sl-sec" data-slg="cobill" style="display:none">' + cobillSection + '</section>' +
        '</div>';

      drw.setBody(html);

      var mapWrap = drw.body.querySelector('#sl-map-wrap');
      var chkP = drw.body.querySelector('#sl-peers');
      var chkS = drw.body.querySelector('#sl-second');
      function renderMap() {
        mapWrap.innerHTML = svgMap2hop(name, mapOrgs, {
          peers: peersShown, showPeers: !!(chkP && chkP.checked),
          secondNodes: secondNodes, showSecond: !!(chkS && chkS.checked), perOrg: perOrg
        });
        /* 좁은 화면(모바일)에서 지도가 가로 스크롤될 때 중심(의원)이 보이도록 가운데로 */
        if (mapWrap.scrollWidth > mapWrap.clientWidth + 2) {
          mapWrap.scrollLeft = Math.round((mapWrap.scrollWidth - mapWrap.clientWidth) / 2);
        }
      }
      renderMap();
      if (chkP) chkP.addEventListener('change', renderMap);
      if (chkS) chkS.addEventListener('change', renderMap);

      /* +M곳 펼치기 (SVG 노드 클릭도 같은 동작) */
      function expandOrg(orgName, scroll) {
        var blocks = drw.body.querySelectorAll('.sl-branch');
        for (var i = 0; i < blocks.length; i++) {
          if (blocks[i].getAttribute('data-slbr') !== orgName) continue;
          var rest = blocks[i].querySelector('.sl-rest');
          var btn = blocks[i].querySelector('button.sl-more');
          if (rest) rest.hidden = !rest.hidden;
          if (btn) {
            var isOpen = rest && !rest.hidden;
            btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
            var n = btn.getAttribute('data-more-n');
            var total = btn.getAttribute('data-total-n');
            if (n) btn.textContent = isOpen ? '접기' : ('+' + num(n) + '곳 더 보기 (전체 ' + num(total || Number(n) + 6) + '곳)');
          }
          if (scroll) blocks[i].scrollIntoView({ block: 'start', behavior: 'smooth' });
          return true;
        }
        return false;
      }
      drw.body._orgmoreHandler && drw.body.removeEventListener('click', drw.body._orgmoreHandler);
      drw.body._orgmoreHandler = function (e) {
        var t = e.target.closest && e.target.closest('[data-orgmore]');
        if (!t) return;
        var orgName = t.getAttribute('data-orgmore');
        if (t.tagName === 'BUTTON') { expandOrg(orgName, false); return; }
        /* SVG 노드 클릭 → 목록의 해당 블록 펼치고 스크롤 */
        var blocks = drw.body.querySelectorAll('.sl-branch');
        for (var i = 0; i < blocks.length; i++) {
          if (blocks[i].getAttribute('data-slbr') === orgName) {
            var rest = blocks[i].querySelector('.sl-rest');
            if (rest && rest.hidden) expandOrg(orgName, false);
            blocks[i].scrollIntoView({ block: 'start', behavior: 'smooth' });
            break;
          }
        }
      };
      drw.body.addEventListener('click', drw.body._orgmoreHandler);

      var chipEls = drw.body.querySelectorAll('[data-slchip]');
      function applyChip(chip) {
        chipEls.forEach(function (c) {
          var on = c.getAttribute('data-slchip') === chip;
          c.classList.toggle('active', on);
          c.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        drw.body.querySelectorAll('[data-slg]').forEach(function (sec) {
          var g = sec.getAttribute('data-slg');
          sec.style.display = (g === chip) ? '' : 'none';
        });
      }
      chipEls.forEach(function (c) { c.addEventListener('click', function () { applyChip(c.getAttribute('data-slchip')); }); });
      applyChip('twohop');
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
