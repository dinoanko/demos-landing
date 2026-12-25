/* 판세 셸 — 첫 화면 대시보드: 신호·인사이트·충돌·국회·빈칸을 한 장에 */
(function () {
  'use strict';
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function enc(s) { return encodeURIComponent(s); }
  function get(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u); return r.json(); }); }

  /* ---------- 상단 전역 검색: 단체·기업·의원 프로파일로 바로 ---------- */
  var bar = document.querySelector('.topbar-inner');
  if (bar && !document.getElementById('gs-form')) {
    var f = document.createElement('form');
    f.id = 'gs-form'; f.className = 'gs-form'; f.setAttribute('role', 'search');
    f.innerHTML = '<select id="gs-type" aria-label="검색 종류">' +
      '<option value="org">단체</option><option value="company">기업</option>' +
      '<option value="lawmaker">의원</option><option value="person">사람</option><option value="issue">쟁점</option></select>' +
      '<input id="gs-q" type="search" placeholder="이름 입력 후 Enter — 프로파일로 바로" autocomplete="off" aria-label="전역 검색">' +
      '<button type="submit" aria-label="검색">→</button>';
    bar.insertBefore(f, bar.querySelector('.topbar-live'));
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = document.getElementById('gs-q').value.trim();
      if (!q) return;
      location.hash = document.getElementById('gs-type').value + '/' + enc(q);
    });
  }

  /* ---------- 대시보드 ---------- */
  var radar = document.getElementById('view-radar');
  if (!radar || document.getElementById('dash')) return;
  var dash = document.createElement('section');
  dash.id = 'dash'; dash.className = 'dash';
  dash.setAttribute('aria-label', '오늘의 판세 대시보드');
  dash.innerHTML = '<div class="dash-loading">오늘의 신호를 불러오는 중…</div>';
  radar.insertBefore(dash, radar.firstChild);

  var AUD = [
    ['all', '전체'], ['기업', '기업 대외협력'], ['협회', '협회 실무자'],
    ['로펌', '로펌'], ['보좌진', '보좌진'], ['기자', '기자']
  ];

  Promise.all([get('data/meta.json'), get('data/density.json'), get('data/pay-insights.json')])
    .then(function (res) {
      var meta = res[0], d = res[1], pi = res[2], c = meta.counts, cs = d.companies.stats;
      var kpis = [
        [fmt(c.orgs) + '곳', '단체 DB', '홈페이지 확인 ' + fmt(c.orgsWithWebsite) + '곳'],
        [fmt(cs.withAgainstOrg) + '곳', '충돌 경보 기업', '소속 단체 반대 입장 보유'],
        [fmt(c.ledgerMerged) + '행', '입장 원장', '확정 반전 ' + fmt(c.auditConfirmed) + ' · 후보 ' + fmt(c.auditCandidate)],
        [fmt(c.bills) + '건', '의안·입법예고', '계류 ' + fmt(d.bills.pendingN) + '건'],
        [fmt(c.seminars) + '건', '정책세미나 전수', '주최 간선 ' + fmt(c.seminarHostEdges)],
        [fmt(c.graphNodes) + '개', '관계망 노드', '간선 ' + fmt(c.graphLinks) + ' · 11차원']
      ].map(function (k) {
        return '<div class="dk"><b>' + esc(k[0]) + '</b><span>' + esc(k[1]) + '</span><small>' + esc(k[2]) + '</small></div>';
      }).join('');

      var insights = pi.items.map(function (it) {
        return '<article class="di" data-payer="' + esc(it.payer) + '">' +
          '<div class="di-top"><span class="di-no">' + it.n + '</span><span>' + esc(it.payer) + '</span>' +
          '<span class="di-grade g' + esc(it.grade.charAt(0).toLowerCase()) + '">' + esc(it.grade) + '</span></div>' +
          '<h4><a href="' + esc(it.link) + '">' + esc(it.title) + '</a></h4>' +
          '<p class="di-nums">' + esc(it.nums) + '</p>' +
          '<p class="di-why">' + esc(it.why) + '</p>' +
          '<div class="di-foot"><span>' + esc(it.src) + '</span><a href="' + esc(it.link) + '">' + esc(it.linkLabel) + ' →</a></div></article>';
      }).join('');

      var conflict = d.companies.conflict.slice(0, 8).map(function (x) {
        var top = (x.topStances && x.topStances[0]) || {};
        return '<tr><td><a href="#company/' + enc(x.name) + '">' + esc(x.name) + '</a><small>' + x.orgN + '개 단체</small></td>' +
          '<td class="num bad">' + x.againstN + '건</td>' +
          '<td>' + esc(top.org || '—') + '<small>' + esc(top.issue || '') + (top.date ? ' · ' + esc(top.date) : '') + '</small></td></tr>';
      }).join('');

      var bills = d.bills.recent.slice(0, 7).map(function (b) {
        return '<li><span class="tag">' + esc(b.stage || '') + '</span>' +
          '<a href="' + esc(b.url || '#bills') + '" target="_blank" rel="noopener">' + esc(b.title) + '</a>' +
          '<small>' + esc(b.committee || '') + ' · ' + esc(b.date || '') + '</small></li>';
      }).join('');

      var split = d.issues.split.slice(0, 6).map(function (s) {
        var tot = Math.max(1, s.for + s.against + s.concern + s.propose + s.monitor);
        function w(n) { return Math.round(n / tot * 100); }
        return '<li><a href="#issue/' + enc(s.name) + '">' + esc(s.name) + '</a>' +
          '<span class="splitbar" title="찬성 ' + s.for + ' · 반대 ' + s.against + ' · 우려 ' + s.concern + ' · 건의 ' + s.propose + '">' +
          '<i class="sf" style="width:' + w(s.for) + '%"></i><i class="sa" style="width:' + w(s.against) + '%"></i>' +
          '<i class="sc" style="width:' + w(s.concern) + '%"></i><i class="sp" style="width:' + w(s.propose) + '%"></i></span>' +
          '<small>단체 ' + s.orgN + '곳 · 건의 ' + s.propose + ' · 반대 ' + s.against + '</small></li>';
      }).join('');

      var gaps = d.coverage.slice(0, 6).map(function (g) {
        return '<li><span>' + esc(g.layer) + ' — ' + esc(g.label) + '</span>' +
          '<span class="gapbar"><i style="width:' + Math.min(100, g.pct) + '%"></i></span>' +
          '<b>' + g.pct + '%</b><small>' + fmt(g.filled) + ' / ' + fmt(g.total) + '</small></li>';
      }).join('');

      dash.innerHTML =
        '<div class="dash-head"><div><p class="dash-eyebrow">오늘의 판세 · ' + esc(meta.snapshotLabel || '') + ' 스냅샷</p>' +
        '<h2>뉴스가 얼굴이고, 장부가 뒷단이다</h2>' +
        '<p class="dash-sub">아래 신호에서 단체·기업·의원 프로파일로 바로 들어갑니다. 근거 없는 숫자는 빈칸과 사유로 남깁니다.</p></div>' +
        '<div class="aud" role="group" aria-label="보는 사람">' +
        AUD.map(function (a, i) { return '<button type="button" data-aud="' + a[0] + '"' + (i === 0 ? ' class="on"' : '') + '>' + a[1] + '</button>'; }).join('') +
        '</div></div>' +
        '<div class="dash-kpis">' + kpis + '</div>' +
        '<div class="dash-sec"><div class="dash-sec-head"><h3>돈 내고 볼 인사이트 10</h3><span>' + esc(pi.note) + ' 기준일 ' + esc(pi.generatedAt) + '</span></div>' +
        '<div class="di-grid">' + insights + '</div></div>' +
        '<div class="dash-cols">' +
        '<section class="dash-card"><div class="dash-sec-head"><h3>충돌 경보 — 소속 단체 반대 입장</h3><a href="#companies">기업 전체 →</a></div>' +
        '<table class="dtable"><thead><tr><th>기업</th><th>반대</th><th>대표 반대 입장</th></tr></thead><tbody>' + conflict + '</tbody></table>' +
        '<p class="dash-note">단체 입장은 기업 입장이 아닙니다. 경보지 단정이 아닙니다.</p></section>' +
        '<section class="dash-card"><div class="dash-sec-head"><h3>국회·입법예고 최근</h3><a href="#bills">의안 전체 →</a></div><ul class="dlist">' + bills + '</ul></section>' +
        '<section class="dash-card"><div class="dash-sec-head"><h3>갈리는 쟁점 — 건의 쏠림까지</h3><a href="#shifts">입장 원장 →</a></div><ul class="dlist split">' + split + '</ul>' +
        '<p class="dash-note">막대: 찬성·반대·우려·건의. 건의는 방향이 아니라 요청입니다.</p></section>' +
        '<section class="dash-card"><div class="dash-sec-head"><h3>아직 빈칸인 곳</h3><a href="#research">조사 층 →</a></div><ul class="dlist gaps">' + gaps + '</ul>' +
        '<p class="dash-note">빈칸은 없음이 아닙니다. 출처·날짜 없으면 채우지 않습니다.</p></section>' +
        '</div>';

      dash.querySelector('.aud').addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-aud]'); if (!btn) return;
        dash.querySelectorAll('.aud button').forEach(function (b) { b.classList.toggle('on', b === btn); });
        var aud = btn.getAttribute('data-aud');
        dash.querySelectorAll('.di').forEach(function (card) {
          var hit = aud === 'all' || card.getAttribute('data-payer').indexOf(aud) >= 0;
          card.classList.toggle('dim', !hit);
          card.style.order = hit ? '0' : '1';
        });
      });
    })
    .catch(function () { dash.innerHTML = '<div class="dash-loading">대시보드 데이터를 불러오지 못했습니다. 아래 레이더는 그대로 쓸 수 있습니다.</div>'; });
})();
