/* 판세 22대 전체 의원 디렉터리 (#75 "그리고 모든 의원들 다 정리해줘" · 2026-12-26)
   통합 소스: internal.json(lawmakers 301) · seminar-lobby.json(접점 의원·세미나) · lawmaker-groups.json(연구단체·당 위원회·모임)
              · org-company-branches.json(2홉 기업 경로) · org-issues.json(쟁점 수) · lawmakers.json(세미나 주최 보강)
   필터: 정당 · 상임위 · 정렬(세미나 접점순/연구단체·모임순/가나다순) · 검색(이름·지역구·상임위·정당)
   숫자 클릭 → 기존 의원 힘기반 네트워크 드로어(data-net) 즉시 오픈. 모임 수 클릭 → 모임 그래프 탭으로 오픈.
   공개 데이터만 · 접촉·공동주최·소속은 입장·동의 아님 · 이름 기준 대조(동명이인 미분리). */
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
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function enc(s) { return encodeURIComponent(String(s)); }

  var STATE = { q: '', party: '', committee: '', sort: 'sem' };
  var ROWS = null, META = null, MOUNTED = false;

  function netBtn(name, n, title) {
    return '<button type="button" class="netnum' + (Number(n || 0) === 0 ? ' zero' : '') + '" data-net="' + esc(name) + '" title="' + esc(title || (name + ' 의원 연결 네트워크 맵 열기')) + '">' + fmt(n) + '</button>';
  }

  function buildRows(res) {
    var internal = res[0] || {}, sl = res[1] || {}, lg = res[2] || {}, br = res[3] || {}, lxp = res[4] || {}, oi = res[5] || {};
    var lobby = sl.lawmakers || {};
    var persons = {};
    (lxp.persons || []).forEach(function (p) { persons[p.name] = p; });

    /* 단체 접점 행 수 (seminar-lobby.contacts) */
    var conN = {};
    (sl.contacts || []).forEach(function (c) { conN[c.lm] = (conN[c.lm] || 0) + 1; });
    /* 공개 상세 세미나 (seminar-lobby.seminars.h) */
    var semDet = {};
    (sl.seminars || []).forEach(function (s) { (s.h || []).forEach(function (h) { semDet[h] = (semDet[h] || 0) + 1; }); });

    /* 연구단체·당 위원회·모임 (lawmaker-groups) — gid → category */
    var gcat = {};
    (lg.groups || []).forEach(function (g) { gcat[g.id] = g.category || 'other'; });
    var grpBy = {};
    (lg.memberships || []).forEach(function (m) {
      var q = grpBy[m.name] || (grpBy[m.name] = { rg: 0, pc: 0, ex: 0, total: 0 });
      var c = gcat[m.gid] || 'other';
      if (c === 'research_group') q.rg++;
      else if (c === 'party_committee' || c === 'party_tf') q.pc++;
      else q.ex++;
      q.total++;
    });

    /* 2홉 기업 연결 — 이 의원의 단체 접점 partners 중 기업 포트폴리오(org-company-branches) 보유 단체 */
    var BO = br.orgs || {}, BAL = (br.meta && br.meta.alias) || {};
    function hasBranch(n) { if (BO[n]) return true; var a = BAL[n]; return !!(a && BO[a]); }
    var twoBy = {};
    (sl.lawmakers ? Object.keys(lobby) : []).forEach(function (nm) {
      var ps = (lobby[nm] && lobby[nm].partners) || [];
      if (ps.some(function (p) { return p && p.k !== '의원' && hasBranch(p.n); })) twoBy[nm] = 1;
    });

    var issBy = {};
    (oi.rows || []).forEach(function (r) { issBy[r[0]] = (issBy[r[0]] || 0) + 1; });

    var rows = (internal.lawmakers || []).map(function (m) {
      var nm = m.name;
      var lob = lobby[nm] || null;
      var per = persons[nm] || null;
      var sem = Number((lob && lob.host_total) || (per && per.seminar_host_edges) || 0);
      var g = grpBy[nm] || { rg: 0, pc: 0, ex: 0, total: 0 };
      return {
        name: nm, party: m.party || '', committee: m.committee || '', district: m.district || '', terms: m.terms || '',
        rep: Number(m.repBillCount || 0), co: Number(m.coBillCount || 0),
        sem: sem, semSrc: lob && lob.host_total ? 'lobby' : (per && per.seminar_host_edges ? 'person' : 'none'),
        con: conN[nm] || 0, semDet: semDet[nm] || 0,
        rg: g.rg, pc: g.pc, ex: g.ex, grp: g.total,
        two: !!twoBy[nm], hasLobby: !!lob,
        s: (nm + ' ' + (m.party || '') + ' ' + (m.committee || '') + ' ' + (m.district || '')).toLowerCase()
      };
    });
    return { rows: rows, meta: { orgs: internal.counts && internal.counts.orgs, gen: internal.generatedAt || '', checked: sl.meta && sl.meta.checked_date || '', lgAsOf: lg.meta && lg.meta.as_of || '' } };
  }

  function filtered() {
    var q = STATE.q.trim().toLowerCase();
    var list = ROWS.filter(function (r) {
      if (STATE.party && r.party !== STATE.party) return false;
      if (STATE.committee && r.committee !== STATE.committee) return false;
      if (q && r.s.indexOf(q) === -1) return false;
      return true;
    });
    if (STATE.sort === 'grp') list.sort(function (a, b) { return (b.grp - a.grp) || (b.sem - a.sem) || a.name.localeCompare(b.name, 'ko'); });
    else if (STATE.sort === 'name') list.sort(function (a, b) { return a.name.localeCompare(b.name, 'ko'); });
    else list.sort(function (a, b) { return (b.sem - a.sem) || (b.rep - a.rep) || a.name.localeCompare(b.name, 'ko'); });
    return list;
  }

  function renderTable() {
    var list = filtered();
    var host = document.getElementById('am-table');
    var cnt = document.getElementById('am-count');
    if (!host) return;
    var body = list.map(function (r) {
      var gcell = r.grp
        ? '<button type="button" class="netnum am-gnum" data-amgrp="' + esc(r.name) + '" title="' + esc(r.name + ' 연구단체·당 위원회·모임 ' + r.grp + '곳 — 모임 그래프로 열기 (연구단체 ' + r.rg + ' · 당 위원회/TF ' + r.pc + ' · 원내외 모임 ' + r.ex + ')') + '">' + fmt(r.grp) + '</button> <span class="am-split">' + r.rg + '/' + r.pc + '/' + r.ex + '</span>'
        : '<button type="button" class="netnum zero am-gnum" data-amgrp="' + esc(r.name) + '" title="' + esc(r.name + ' — 연구단체·당 위원회·모임 소속 0곳 (공개 확인분)') + '">0</button> <span class="am-split">0/0/0</span>';
      var semTitle = r.name + ' 세미나 접점 ' + r.sem + '회 — ' + (r.semSrc === 'lobby' ? '세미나 주최 전수 집계(seminar-lobby)' : (r.semSrc === 'person' ? '22대 이전 포함 ALLNAMEMBER 조인 합계(lawmakers.json)' : '공개 집계 없음')) + ' · 공개 상세 ' + r.semDet + '건 · 단체 접점 ' + r.con + '건 — 의원 연결망 열기';
      return '<tr>' +
        '<td class="am-namecell"><button type="button" class="am-name" data-net="' + esc(r.name) + '" title="' + esc(r.name + ' 의원 힘기반 연결망 열기') + '">' + esc(r.name) + '</button>' +
        (r.terms ? ' <span class="am-terms">' + esc(r.terms) + '</span>' : '') +
        ' <a class="pf-link am-pf" href="#lawmaker/' + enc(r.name) + '" title="' + esc(r.name + ' 프로파일') + '">프로필</a></td>' +
        '<td><span class="am-party">' + esc(r.party) + '</span></td>' +
        '<td>' + esc(r.committee) + '</td>' +
        '<td>' + esc(r.district) + '</td>' +
        '<td class="am-n am-semcol">' + netBtn(r.name, r.sem, semTitle) + (r.two ? ' <span class="am-2hop" title="2홉 기업 연결 — 이 의원의 단체 접점 중 공개 기업 포트폴리오 보유 단체 경유">2홉</span>' : '') + '</td>' +
        '<td class="am-n">' + gcell + '</td>' +
        '<td class="am-n">' + netBtn(r.name, r.rep, r.name + ' 대표발의 ' + r.rep + '건 — 연결망 열기') + '</td>' +
        '<td class="am-n">' + netBtn(r.name, r.co, r.name + ' 공동발의 ' + r.co + '건 (공동발의는 동의 아님) — 연결망 열기') + '</td>' +
        '</tr>';
    }).join('');
    host.innerHTML = '<table class="am-table"><thead><tr>' +
      '<th>의원</th><th>정당</th><th>상임위</th><th>지역구</th>' +
      '<th class="am-n" title="세미나 접점 — 세미나 주최 전수 집계(없으면 lawmakers.json 15~22대 조인 합계)">세미나<br>접점</th>' +
      '<th class="am-n" title="연구단체 / 당 위원회·TF / 원내외 모임 수 — 숫자 클릭 시 모임 그래프">연구단체·모임<br><small>연구/당/모임</small></th>' +
      '<th class="am-n">대표<br>발의</th><th class="am-n">공동<br>발의</th></tr></thead><tbody>' + body + '</tbody></table>';
    if (cnt) cnt.innerHTML = '<b>' + fmt(list.length) + '</b>명 표시 · 전체 ' + fmt(ROWS.length) + '명' + (list.length ? '' : ' — 조건에 맞는 의원이 없습니다.');
    var tw = document.getElementById('am-twohop-count');
    if (tw) tw.textContent = fmt(ROWS.filter(function (r) { return r.two; }).length);
  }

  function mount(res) {
    var root = document.getElementById('allmembers-root');
    if (!root) return;
    /* 22대 의원 디렉터리가 사람·의원·정부 탭의 맨 위에 오도록 view-head 바로 뒤로 올린다 */
    var vp = document.getElementById('view-people'), hd = vp && vp.querySelector('.view-head');
    if (hd && hd.nextSibling !== root) hd.parentNode.insertBefore(root, hd.nextSibling);
    var built = buildRows(res);
    ROWS = built.rows; META = built.meta;
    var parties = {}, comms = {};
    ROWS.forEach(function (r) { parties[r.party] = (parties[r.party] || 0) + 1; comms[r.committee] = (comms[r.committee] || 0) + 1; });
    var partyOpts = Object.keys(parties).sort(function (a, b) { return parties[b] - parties[a] || a.localeCompare(b, 'ko'); });
    var commOpts = Object.keys(comms).sort(function (a, b) { return comms[b] - comms[a] || a.localeCompare(b, 'ko'); });
    var semN = ROWS.filter(function (r) { return r.sem > 0; }).length;
    var grpN = ROWS.filter(function (r) { return r.grp > 0; }).length;
    var twoN = ROWS.filter(function (r) { return r.two; }).length;

    root.innerHTML = '<section class="panel am-panel" id="allmembers">' +
      '<div class="panel-head"><h3>22대 전체 의원 디렉터리 — ' + fmt(ROWS.length) + '명 전수</h3>' +
      '<span class="sub">이름·정당·상임위·지역구 · 세미나 접점 · 연구단체/당 위원회/모임 · 대표·공동발의 — 숫자 클릭 시 의원 힘기반 연결망 드로어 즉시 오픈</span></div>' +
      '<div class="am-strip" role="list" aria-label="22대 전체 의원 요약 스트립">' +
      '<span role="listitem"><button type="button" class="am-num metric-num" data-metric="people.total" data-value="' + fmt(ROWS.length) + '" title="지표 설명 보기">' + fmt(ROWS.length) + '</button> 전체 의원</span>' +
      '<span role="listitem"><button type="button" class="am-num metric-num" data-metric="people.sem" data-value="' + fmt(semN) + '" title="지표 설명 보기">' + fmt(semN) + '</button> 세미나 접점 보유</span>' +
      '<span role="listitem"><button type="button" class="am-num metric-num" data-metric="people.grp" data-value="' + fmt(grpN) + '" title="지표 설명 보기">' + fmt(grpN) + '</button> 연구단체/모임 소속</span>' +
      '<span role="listitem" title="2홉 기업 연결 = 단체 접점 중 공개 기업 포트폴리오 보유 단체 경유 — ' + fmt(ROWS.length) + '명 중 ' + fmt(twoN) + '명">2홉 기업 연결 <button type="button" id="am-twohop-count" class="am-num metric-num" data-metric="people.two" data-value="' + fmt(twoN) + '" title="지표 설명 보기 — 2홉 기업 연결 의원 정의와 목록">' + fmt(twoN) + '</button>명 <span class="am-den">/ <button type="button" class="am-den-btn metric-num" data-metric="people.total" data-value="' + fmt(ROWS.length) + '" title="전체 의원 — 지표 설명">' + fmt(ROWS.length) + '</button>명</span></span>' +
      '</div>' +
      '<div class="am-controls">' +
      '<input id="am-q" type="search" placeholder="이름 · 지역구 · 상임위 · 정당 검색" aria-label="의원 검색" autocomplete="off">' +
      '<select id="am-party" aria-label="정당 필터"><option value="">전체 정당 (' + partyOpts.length + ')</option>' + partyOpts.map(function (p) { return '<option value="' + esc(p) + '">' + esc(p) + ' (' + parties[p] + ')</option>'; }).join('') + '</select>' +
      '<select id="am-committee" aria-label="상임위 필터"><option value="">전체 상임위 (' + commOpts.length + ')</option>' + commOpts.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + ' (' + comms[c] + ')</option>'; }).join('') + '</select>' +
      '<select id="am-sort" aria-label="정렬"><option value="sem">세미나 접점순</option><option value="grp">연구단체·모임순</option><option value="name">가나다순</option></select>' +
      '</div>' +
      '<div class="feed-meta"><span id="am-count"></span></div>' +
      '<div class="am-table-wrap" id="am-table"></div>' +
      '<p class="am-note">소스: internal.json(현직 ' + fmt(ROWS.length) + '명 — 국회의장 포함, ' + esc(META.gen) + ') · seminar-lobby.json(세미나 접점 2026-12-26) · lawmaker-groups.json(연구단체·당 위원회·모임 188곳·1,041행, 기준일 ' + esc(META.lgAsOf) + ') · org-company-branches.json(2홉 기업 경로). ' +
      '<b>세미나 접점</b> = 세미나 주최 전수 집계(seminar-lobby, 없으면 lawmakers.json 15~22대 조인 합계) · <b>연구/당/모임</b> = 연구단체 / 당 위원회·TF / 원내외 모임 수 · <b>2홉</b> 표시 = 단체 접점 중 공개 기업 포트폴리오 보유 단체 경유. ' +
      '접촉·공동주최·소속은 입장·동의 아님 · 이름 기준 대조(동명이인 미분리) · 정당·상임위 "확인 중"은 공개 확인 전 값 그대로 표기.</p>' +
      '</section>';

    var q = document.getElementById('am-q'), p = document.getElementById('am-party'), c = document.getElementById('am-committee'), s = document.getElementById('am-sort');
    q.addEventListener('input', function (e) { STATE.q = e.target.value || ''; renderTable(); });
    p.addEventListener('change', function (e) { STATE.party = e.target.value || ''; renderTable(); });
    c.addEventListener('change', function (e) { STATE.committee = e.target.value || ''; renderTable(); });
    s.addEventListener('change', function (e) { STATE.sort = e.target.value || 'sem'; renderTable(); });
    var tb = document.getElementById('am-table');
    tb.addEventListener('click', function (e) {
      var gb = e.target.closest && e.target.closest('[data-amgrp]');
      if (!gb) return;
      e.preventDefault(); e.stopPropagation();
      var nm = gb.getAttribute('data-amgrp');
      if (window.PANSE_NETWORK && window.PANSE_NETWORK.open) window.PANSE_NETWORK.open(nm, 'groups');
    });
    renderTable();
  }

  function load() {
    if (MOUNTED) return;
    var root = document.getElementById('allmembers-root');
    if (!root) return;
    if (!root.getAttribute('data-loading')) {
      root.setAttribute('data-loading', '1');
      root.innerHTML = '<div class="am-loading">22대 전체 의원 디렉터리를 불러오는 중…</div>';
    }
    MOUNTED = true;
    Promise.all([get('internal'), get('seminar-lobby'), get('lawmaker-groups'), get('org-company-branches'), get('lawmakers'), get('org-issues')]).then(function (res) {
      mount(res);
    }).catch(function (e) {
      MOUNTED = false;
      root.removeAttribute('data-loading');
      root.innerHTML = '<div class="am-loading">22대 의원 디렉터리를 불러오지 못했습니다. (' + esc(e && e.message || e) + ')</div>';
    });
  }

  window.PANSE_ALLMEMBERS = { load: load };

  function isPeople() { return location.hash === '#people' || location.hash.indexOf('#tab-people') === 0; }
  window.addEventListener('hashchange', function () { if (isPeople()) load(); });
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#tab-people')) load(); });
  if (isPeople()) load();
})();
