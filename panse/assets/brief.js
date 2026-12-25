/* 판세 브리핑 (① 브리핑 · 메인) — 2026-12-26 SaaS v2
   캐릿(Careet) 규제트렌드형: 트렌드 키워드 칩 바 → 1PICK 헤드라인 카드 → 핫 쟁점 큐레이션 그리드
   Bloomberg Government형: 실시간 규제·입법 뉴스 피드(좌) + 의안·입법 캘린더·추적 스트립(우) + 4C2 요약 클릭 드릴다운 */
(function () {
  'use strict';
  var V = window.PANSE_V || '';
  var CACHE = {};
  function get(name) {
    if (!CACHE[name]) CACHE[name] = fetch('data/' + name + '.json' + (V ? '?v=' + V : ''), { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error(name + ' HTTP ' + r.status); return r.json(); });
    return CACHE[name];
  }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(n) { return Number(n || 0).toLocaleString('en-US'); }
  function enc(s) { return encodeURIComponent(s); }
  function safeUrl(u) { u = String(u || ''); return /^https?:\/\//i.test(u) ? u : '#'; }
  function shortTs(ts) { ts = String(ts || ''); return ts.length >= 16 ? ts.slice(5, 10).replace('-', '.') + ' ' + ts.slice(11, 16) : ts.slice(0, 10); }
  function day(d) { return String(d || '').slice(0, 10).replace(/-/g, '.'); }

  var state = { chip: '', urg: 'HM', q: '', page: 1, size: 10 };
  var CTX = null;
  var BUILT = false;
  var NEWS = [];

  function issueKoOf(slug) {
    var m = (CTX.meta.issues || []).filter(function (x) { return x.slug === slug; })[0];
    var t = (CTX.ins.trend || []).filter(function (x) { return x.slug === slug; })[0];
    return m ? m.ko : (t ? t.ko : '');
  }

  /* ---------------- 요약 스트립 ---------------- */
  function renderStrip() {
    var host = document.getElementById('summary-strip');
    if (!host) return;
    var c = CTX.meta.counts;
    var bills = CTX.bills;
    var pending = 0, plenary = 0, daan = 0, processedOther = 0, notice = 0;
    bills.forEach(function (b) {
      var s = b.stage || '';
      if (s.indexOf('대안반영폐기') >= 0) daan++;
      else if (s.indexOf('계류') === 0) pending++;
      else if (s.indexOf('본회의') === 0) plenary++;
      else if (s.indexOf('처리') === 0) processedOther++;
      else if (s.indexOf('입법예고') === 0) notice++;
    });
    CTX.counts = { pending: pending, plenary: plenary, daan: daan, processedOther: processedOther, notice: notice };
    var edgeTotal = (CTX.quad.pairs || []).reduce(function (s, p) { return s + Number(p.edges || 0); }, 0);
    var items = [
      { href: '#radar', n: num(c.articles), l: '규제 뉴스', s: 'High ' + num(c.high) + ' · Med ' + num(c.med) + ' · Low ' + num(c.low) },
      { href: '#bills', n: num(c.bills), l: '의안·입법', s: '계류 ' + num(pending) + ' · 본회의 ' + num(plenary) + ' · 대안반영폐기(흡수) ' + num(daan) },
      { href: '#orgs', n: num(c.orgs), l: '단체 DB', s: '검증 완료 ' + num(c.orgsVerifDone) + ' · 홈페이지 ' + num(c.orgsWithWebsite) },
      { href: '#companies', n: num(c.portfolioCompanies), l: '기업 포트폴리오', s: '단체-기업 ' + num(c.portfolioPairs) + '쌍 · 뉴스 매칭 ' + num(c.companies) + '곳' },
      { href: '#shifts', n: num(c.ledgerMerged), l: '입장 원장', s: '반전 검수 ' + num(c.shifts || ((c.auditConfirmed || 0) + (c.auditCandidate || 0) + (c.auditExcluded || 0))) + ' (확정 ' + num(c.auditConfirmed || 0) + ' · 후보 ' + num(c.auditCandidate || 0) + ')' },
      { href: '#quad', n: num(edgeTotal), l: '4축 6쌍 간선', s: '여섯 쌍 본간선 합 · 후보층 별도' }
    ];
    host.innerHTML = '<div class="summary-strip-inner">' + items.map(function (it) {
      return '<a class="ss-item" href="' + it.href + '"><span class="ss-n">' + esc(it.n) + '</span><span class="ss-l">' + esc(it.l) + '</span><span class="ss-s">' + esc(it.s) + '</span></a>';
    }).join('') + '</div>';
  }

  /* ---------------- 트렌드 키워드 칩 바 ---------------- */
  function renderChips() {
    var host = document.getElementById('brief-chips');
    if (!host) return;
    var trends = CTX.ins.trend || [];
    host.innerHTML = '<span class="bwk">트렌드 키워드</span>' +
      '<button type="button" class="bchip' + (state.chip === '' ? ' active' : '') + '" data-chip="">전체 <span class="c">' + trends.length + '</span></button>' +
      trends.map(function (t) {
        return '<button type="button" class="bchip' + (state.chip === t.slug ? ' active' : '') + '" data-chip="' + esc(t.slug) + '">' + esc(t.ko) +
          '<span class="r">×' + esc(t.ratio) + '</span><span class="c">' + num(t.latest) + '건</span></button>';
      }).join('');
  }

  /* ---------------- 1PICK 카드 (캐릿 규제트렌드형) ---------------- */
  function orgHitsFor(issueKo) {
    var tokens = String(issueKo).split(/[\/·]/).map(function (x) { return x.trim(); }).filter(Boolean);
    var out = (CTX.orgIssues.parents || []).filter(function (p) {
      var hay = (p.name || '') + ' ' + (p.law || '');
      return tokens.some(function (t) { return hay.indexOf(t) >= 0; });
    });
    out.sort(function (a, b) { return (b.orgN || 0) - (a.orgN || 0); });
    return out;
  }

  function pickCard(t, idx) {
    var issueKo = issueKoOf(t.slug) || t.ko;
    var arts = CTX.news.filter(function (a) { return (a.iss || []).indexOf(issueKo) >= 0; });
    var u = { High: 0, Med: 0, Low: 0 };
    arts.forEach(function (a) { if (u[a.u] != null) u[a.u]++; });
    var sorted = arts.slice().sort(function (a, b) { return String(b.ts).localeCompare(String(a.ts)); });
    var hi = sorted.filter(function (a) { return a.u === 'High'; })[0] || sorted[0];
    var billHits = CTX.bills.filter(function (b) { return (b.issues || []).indexOf(issueKo) >= 0; })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    var orgHits = orgHitsFor(issueKo).slice(0, 2);
    var tags = '';
    billHits.slice(0, 2).forEach(function (b) {
      tags += '<span class="chip issue"><a href="#bill/' + enc(b.id) + '" title="' + esc(b.title) + '">' + esc(b.title.length > 26 ? b.title.slice(0, 26) + '…' : b.title) + '</a></span>';
    });
    orgHits.forEach(function (p) {
      (p.orgs || []).slice(0, 1).forEach(function (o) {
        tags += '<span class="chip org"><a href="#org/' + enc(o) + '" title="' + esc(p.name) + '">' + esc(o) + '</a></span>';
      });
    });
    if (billHits.length > 2) tags += '<span class="tl">법안 +' + (billHits.length - 2) + '</span>';
    var whyText = hi ? '최신 ' + esc(hi.u) + ' “' + esc(hi.t.length > 84 ? hi.t.slice(0, 84) + '…' : hi.t) + '” — ' + esc(hi.o || '') + ' · ' + esc(shortTs(hi.ts)) : '최근 기사 없음';
    return '<article class="bp-card">' +
      '<div class="bp-top"><span class="bp-no">' + (idx + 1 < 10 ? '0' : '') + (idx + 1) + '</span>' +
      '<span class="bp-badge">1PICK · 규제 트렌드</span><span class="bp-ratio">×' + esc(t.ratio) + '</span></div>' +
      '<h3 class="bp-h"><button type="button" data-chip="' + esc(t.slug) + '">' + esc(issueKo) + ' — 최신 런 ' + num(t.latest) + '건, 평시 대비 ×' + esc(t.ratio) + '</button></h3>' +
      '<p class="bp-line">전체 ' + num(t.all) + '건 중 최신 런 ' + num(t.latest) + '건 · High ' + num(u.High) + ' · Med ' + num(u.Med) + ' · Low ' + num(u.Low) + ' · 관련 의안 ' + num(billHits.length) + '건</p>' +
      '<p class="bp-why"><b>왜 지금</b>' + whyText + '</p>' +
      '<div class="bp-tags"><span class="tl">법안</span>' + (tags || '<span class="tl">태그된 의안 없음</span>') + '</div>' +
      '<div class="bp-src">근거 news.json ' + num(arts.length) + '건 · bills.json ' + num(billHits.length) + '건 · 스냅샷 ' + esc(CTX.meta.snapshotLabel || '') + '</div>' +
      '</article>';
  }

  function renderPicks() {
    var host = document.getElementById('brief-picks');
    if (!host) return;
    var trends = CTX.ins.trend || [];
    var sel = state.chip ? trends.filter(function (t) { return t.slug === state.chip; }) : trends.slice(0, 3);
    host.className = 'bp-grid' + (sel.length === 1 ? ' single' : '');
    host.innerHTML = sel.map(function (t, i) { return pickCard(t, i); }).join('');
  }

  /* ---------------- 핫 쟁점 큐레이션 그리드 ---------------- */
  function renderHot() {
    var host = document.getElementById('brief-hot');
    if (!host) return;
    var split = (CTX.density.issues.split || []).slice(0, 8);
    var tokens = state.chip ? (issueKoOf(state.chip) || '').split(/[\/·]/).filter(Boolean) : [];
    var cards = split.map(function (s, i) {
      var tot = Math.max(1, (s.for || 0) + (s.against || 0) + (s.concern || 0) + (s.propose || 0) + (s.monitor || 0));
      function w(n) { return (n / tot * 100).toFixed(1); }
      var hit = tokens.length && tokens.some(function (t) { return ((s.name || '') + ' ' + (s.law || '')).indexOf(t) >= 0; });
      var orgs = (s.orgs || []).slice(0, 3).map(function (o) { return '<a href="#org/' + enc(o) + '">' + esc(o) + '</a>'; }).join(' · ');
      return '<article class="hot-card"' + (hit ? ' style="border-color:var(--accent);box-shadow:inset 3px 0 0 var(--accent)"' : '') + '>' +
        '<div class="hot-top"><span class="hot-rank">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</span>' +
        '<span class="hot-name"><a href="#issue/' + enc(s.name) + '">' + esc(s.name) + '</a></span>' + (s.split ? '<span class="hot-flag">찬반 공존</span>' : '') + '</div>' +
        (s.law ? '<div class="hot-law">' + esc(s.law) + '</div>' : '') +
        '<div class="hot-bar" aria-hidden="true"><i style="width:' + w(s.against) + '%;background:var(--against)"></i><i style="width:' + w(s.concern) + '%;background:var(--concern)"></i><i style="width:' + w(s.for) + '%;background:var(--for)"></i><i style="width:' + w(s.propose) + '%;background:#3D5A80"></i><i style="width:' + w(s.monitor) + '%;background:#9A9484"></i></div>' +
        '<div class="hot-legend"><span>찬 ' + num(s.for) + '</span><span>반 ' + num(s.against) + '</span><span>우려 ' + num(s.concern) + '</span><span>건의 ' + num(s.propose) + (s.monitor ? ' · 모니터 ' + num(s.monitor) : '') + '</span></div>' +
        '<div class="hot-orgs">단체 ' + num(s.orgN) + '곳 · 입장 ' + num(s.kidN) + ' · 기사 ' + num(s.evN) + '<br>' + orgs + ((s.orgs || []).length > 3 ? ' <span class="nm">+' + ((s.orgs || []).length - 3) + '</span>' : '') + '</div>' +
        '</article>';
    }).join('');
    host.innerHTML = cards || '<div class="empty">핫 쟁점 데이터가 없습니다.</div>';
  }

  /* ---------------- BGOV 뉴스 피드 ---------------- */
  function newsFiltered() {
    var q = state.q.trim().toLowerCase();
    var ko = state.chip ? issueKoOf(state.chip) : '';
    var out = NEWS.filter(function (a) {
      if (ko && (a.iss || []).indexOf(ko) === -1) return false;
      if (state.urg === 'HM' && a.u === 'Low') return false;
      if (state.urg === 'High' && a.u !== 'High') return false;
      if (q && ((a.t || '') + ' ' + (a.o || '') + ' ' + (a.iss || []).join(' ') + ' ' + (a.e || '')).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    function rank(u) { return u === 'High' ? 0 : u === 'Med' ? 1 : 2; }
    out.sort(function (x, y) { return rank(x.u) - rank(y.u) || String(y.ts).localeCompare(String(x.ts)); });
    return out;
  }

  function bnItem(a) {
    var chips = (a.iss || []).map(function (i) { return '<span class="chip issue">' + esc(i) + '</span>'; }).join('');
    return '<article class="bn-item"><div class="bn-top">' +
      '<span class="badge ' + (a.u === 'High' ? 'high' : a.u === 'Med' ? 'med' : 'low') + '">' + esc(a.u || '') + '</span>' +
      '<span class="nc-evt">' + esc(a.e || '') + '</span><span class="nc-dot"></span>' +
      '<span>' + esc(a.o || '') + '</span><span class="nc-dot"></span><span>' + esc(shortTs(a.ts)) + '</span></div>' +
      '<h3><a href="' + esc(safeUrl(a.url)) + '" target="_blank" rel="noopener noreferrer">' + esc(a.t) + '</a></h3>' +
      '<div class="bn-meta">' + chips + '</div></article>';
  }

  function renderNews() {
    var host = document.getElementById('brief-news');
    if (!host) return;
    var list = newsFiltered();
    var shown = Math.min(list.length, state.page * state.size);
    var segs = [['HM', 'High 우선'], ['High', 'High만'], ['all', '전체']];
    host.innerHTML = '<div class="blk-head"><h2>BGOV 뉴스 피드 — 오늘의 규제·입법 신호</h2><span class="sub">High 우선 · 매체·시각·쟁점 태그·원문 링크</span></div>' +
      '<div class="bn-toolbar"><div class="seg" id="bn-seg" role="group" aria-label="신호 등급">' +
      segs.map(function (s) { return '<button type="button" data-u="' + s[0] + '"' + (state.urg === s[0] ? ' class="active"' : '') + '>' + s[1] + '</button>'; }).join('') + '</div>' +
      '<div class="bn-search"><input id="bn-q" type="search" placeholder="제목 · 매체 · 쟁점 검색" value="' + esc(state.q) + '" aria-label="브리핑 뉴스 검색"></div>' +
      '<a class="text-btn" href="#radar">쟁점 레이더 전체 →</a></div>' +
      '<div class="feed-meta"><b>' + num(list.length) + '</b>건 대상 · ' + num(shown) + '건 표시 · 전체 뉴스 ' + num(NEWS.length) + '건' + (state.chip ? ' · 키워드: ' + esc(issueKoOf(state.chip)) : '') + '</div>' +
      '<div id="bn-list">' + (shown ? list.slice(0, shown).map(bnItem).join('') : '<div class="empty">조건에 맞는 뉴스가 없습니다.</div>') + '</div>' +
      (list.length > shown ? '<button type="button" class="more-btn" id="bn-more">더 보기 — ' + num(list.length - shown) + '건 남음</button>' : '');
    var seg = document.getElementById('bn-seg');
    if (seg) seg.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-u]'); if (!b) return;
      state.urg = b.getAttribute('data-u'); state.page = 1; renderNews();
    });
    var qi = document.getElementById('bn-q');
    if (qi) qi.addEventListener('input', function (e) { state.q = e.target.value; state.page = 1; renderNews(); var n = document.getElementById('bn-q'); if (n) { n.focus(); try { n.setSelectionRange(n.value.length, n.value.length); } catch (er) {} } });
    var mb = document.getElementById('bn-more');
    if (mb) mb.addEventListener('click', function () { state.page++; renderNews(); });
  }

  /* ---------------- 입법 추적 스트립 + 4C2 요약 + 최근 의안 ---------------- */
  function daanBreakdown() {
    var bySrc = {}, byDate = {};
    CTX.bills.forEach(function (b) {
      var s = b.stage || '';
      if (s.indexOf('대안반영폐기') === -1) return;
      var src = s.indexOf('위원회:') === 0 ? '위원회 단계' : '처리(본회의·위원회 처리)';
      bySrc[src] = (bySrc[src] || 0) + 1;
      var m = s.match(/\((\d{4}-\d{2}-\d{2})\)/);
      if (m) byDate[m[1]] = (byDate[m[1]] || 0) + 1;
    });
    return { bySrc: bySrc, byDate: byDate };
  }

  function renderRail() {
    var host = document.getElementById('brief-rail');
    if (!host) return;
    var k = CTX.counts;
    var db = daanBreakdown();
    var srcRows = Object.keys(db.bySrc).map(function (s) { return '<tr><td>' + esc(s) + '</td><td>' + num(db.bySrc[s]) + '</td></tr>'; }).join('');
    var dateKeys = Object.keys(db.byDate).sort(function (a, b) { return String(b).localeCompare(String(a)); }).slice(0, 6);
    var dateRows = dateKeys.map(function (d) { return '<tr><td>' + esc(d) + '</td><td>' + num(db.byDate[d]) + '</td></tr>'; }).join('');
    var pairs = CTX.quad.pairs || [];
    var q6 = pairs.map(function (p) {
      return '<div class="q6-row"><div><div class="lb">' + esc(p.label) + '</div><div class="st">' + esc(p.status) + '</div></div>' +
        '<div class="rt"><button type="button" class="qnum' + (Number(p.edges || 0) === 0 ? ' zero' : '') + '" data-qpair="' + esc(p.id) + '" aria-label="' + esc(p.label) + ' 드릴다운">' + num(p.edges) + '</button><span class="u" style="font-size:10.5px;color:var(--muted)"> 간선</span></div></div>';
    }).join('');
    var recent = CTX.bills.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).slice(0, 5);
    host.innerHTML =
      '<section class="rail-card"><h3>의안·입법 캘린더 <small>TRACKING STRIP</small></h3>' +
      '<div class="rail-kpis">' +
      '<div class="rk"><b>' + num(CTX.bills.length) + '</b><span>발의·접수</span></div>' +
      '<div class="rk"><b>' + num(k.pending) + '</b><span>계류</span></div>' +
      '<div class="rk"><b>' + num(k.plenary) + '</b><span>본회의</span></div>' +
      '<div class="rk acc"><b>' + num(k.daan) + '</b><span>대안반영폐기 (흡수)</span></div>' +
      '</div>' +
      '<div class="rail-da"><details><summary>대안반영폐기 (흡수) ' + num(k.daan) + '건 — 날짜별 아님, 한 줄로 통합 · 내역 펼치기</summary>' +
      '<table><tbody>' + srcRows + '<tr><td>입법예고 진행</td><td>' + num(k.notice) + '</td></tr><tr><td>그 외 처리 (원안·수정가결·철회)</td><td>' + num(k.processedOther) + '</td></tr></tbody></table>' +
      '<div class="nm" style="margin-top:4px">날짜별 분포 상위</div><table><tbody>' + dateRows + '</tbody></table>' +
      '<div class="nm" style="margin-top:4px">흡수 = 다른 대안에 반영되어 폐기. 교착이 아니라 흡수로 읽습니다.</div></details></div>' +
      '<div style="margin-top:6px"><a class="text-btn" href="#bgov">BGOV 입법 추적 전체 →</a> · <a class="text-btn" href="#bills">의안 전체 →</a></div></section>' +
      '<section class="rail-card"><h3>4C2 간선 요약 <small>CLICK → DRILLDOWN</small></h3><div class="q6">' + q6 + '</div>' +
      '<div style="margin-top:6px"><a class="text-btn" href="#quad">4축 6쌍 맵 전체 →</a></div></section>' +
      '<section class="rail-card"><h3>최근 의안 <small>LATEST BILLS</small></h3><ul class="rail-bills">' +
      recent.map(function (b) {
        return '<li><a href="#bill/' + enc(b.id) + '">' + esc(b.title) + '</a><span class="rb-meta">' + esc(b.stage || '단계 미상') + ' · ' + esc(b.committee || '') + ' · ' + esc(day(b.date)) + '</span></li>';
      }).join('') + '</ul></section>';
  }

  /* ---------------- 전체 렌더 ---------------- */
  function paintDynamic() {
    renderChips(); renderPicks(); renderHot(); state.page = 1; renderNews();
  }

  function build() {
    var root = document.getElementById('brief-root');
    if (!root) return;
    root.innerHTML =
      '<div class="brief-wrap">' +
      '<header class="brief-mast">' +
      '<div class="brief-eyebrow">PANSÉ BRIEF <span class="dot"></span> 오늘의 규제 트렌드 <span class="dot"></span> <span class="mut">스냅샷 <span id="brief-snap"></span></span></div>' +
      '<h1>오늘 가장 먼저 읽을 <em>규제 트렌드</em> — 키워드, 1픽, 그리고 근거.</h1>' +
      '<p class="brief-sub">101개 공개 소스에서 자동 수집한 규제 뉴스 · 국회 의안 · 단체 입장을 <b>트렌드 → 왜 지금 → 근거(뉴스·의안·단체)</b> 순으로 정리했습니다. 모든 제목과 숫자는 원문 출처 URL·날짜로 연결되며, 출처 없는 값은 빈칸으로 둡니다.</p>' +
      '</header>' +
      '<div class="brief-chips" id="brief-chips" role="group" aria-label="트렌드 키워드"></div>' +
      '<section aria-label="오늘의 1픽"><div class="blk-head"><h2>오늘의 1PICK — 규제 트렌드 헤드라인</h2><span class="sub">최신 런 점유율 배수 순 · 카드를 누르면 그 키워드로 좁힙니다</span></div><div id="brief-picks" class="bp-grid"></div></section>' +
      '<section aria-label="핫 쟁점"><div class="blk-head"><h2>주간 핫 쟁점 — 단체 입장이 갈리는 조항</h2><span class="sub" id="brief-hot-sub"></span></div><div id="brief-hot" class="hot-grid"></div></section>' +
      '<div class="bgov-layout"><section id="brief-news" aria-label="규제·입법 뉴스 피드"></section>' +
      '<aside class="brief-rail" id="brief-rail" aria-label="의안·입법 캘린더와 추적 스트립"></aside></div>' +
      '</div>';
    var snap = document.getElementById('brief-snap');
    if (snap) snap.textContent = CTX.meta.snapshotLabel || '';
    var hs = document.getElementById('brief-hot-sub');
    if (hs) hs.textContent = '단체 입장 원장 기준 상위 8개 · 부모 쟁점 ' + num((CTX.orgIssues.stats || {}).parents || 0) + ' · 찬반 공존 ' + num((CTX.orgIssues.stats || {}).withOpposing || 0) + ' · 막대: 반대·우려·찬성·건의·모니터';
    renderStrip();
    paintDynamic();
    renderRail();
  }

  function render() {
    if (BUILT) { return; }
    BUILT = true;
    Promise.all([get('meta'), get('news'), get('insights'), get('bills'), get('density'), get('quad'), get('org-issues')])
      .then(function (res) {
        CTX = {
          meta: res[0], ins: res[2], bills: res[3].bills || [], density: res[4], quad: res[5], orgIssues: res[6],
          news: (res[1].articles || []).filter(function (a) { return a.ts; })
        };
        NEWS = CTX.news;
        build();
      })
      .catch(function (e) {
        BUILT = false;
        var root = document.getElementById('brief-root');
        if (root) root.innerHTML = '<div class="brief-loading">브리핑 데이터를 불러오지 못했습니다. (' + esc(e.message || e) + ')</div>';
      });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-chip]');
    if (!b) return;
    if (!document.getElementById('brief-root') || !b.closest('#brief-root')) return;
    var v = b.getAttribute('data-chip');
    state.chip = (state.chip === v) ? '' : v;
    paintDynamic();
    var y = document.getElementById('view-brief');
    if (y && b.closest('.bp-card')) window.scrollTo(0, Math.max(0, y.getBoundingClientRect().top + window.pageYOffset - 40));
  });

  window.PANSE_BRIEF = { render: render };
})();
