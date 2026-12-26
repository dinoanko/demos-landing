/* 판세 4C2 맵 + 드릴다운 (2026-12-26 SaaS v2)
   ② 4축 6쌍 맵 — 여섯 쌍 숫자를 누르면 그 쌍의 근거 행·층별 보유량·출처·날짜가 드로어로 열린다.
   원칙: 접촉·재정 후보층은 입장·동의 아님, 본간선과 합산 금지. 출처·날짜 없는 값은 빈칸. */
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
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
  function safeUrl(u) { u = String(u || ''); return /^https?:\/\//i.test(u) ? u : ''; }
  function extLink(u, label) {
    var su = safeUrl(u);
    if (!su) return '<span class="dq-empty">출처 없음</span>';
    return '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">' + esc(label || host(su) || '원문') + '</a>';
  }
  function enc(s) { return encodeURIComponent(s); }
  function day(d) { return String(d || '').slice(0, 10); }

  /* ---------- 공용 드로어 ---------- */
  function makeDrawer(prefix) {
    var bd = document.createElement('div');
    bd.className = 'drw-backdrop'; bd.id = prefix + '-backdrop';
    var el = document.createElement('aside');
    el.className = 'drw'; el.id = prefix;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', prefix + '-title');
    el.innerHTML = '<div class="drw-head"><div class="dh-main">' +
      '<div class="drw-eyebrow" id="' + prefix + '-eyebrow"></div>' +
      '<h3 id="' + prefix + '-title"></h3><p id="' + prefix + '-sub"></p></div>' +
      '<button type="button" class="drw-close" aria-label="닫기">×</button></div>' +
      '<div class="drw-body" id="' + prefix + '-body"></div>';
    document.body.appendChild(bd); document.body.appendChild(el);
    var api = {
      el: el, body: el.querySelector('.drw-body'),
      open: function (eyebrow, title, sub, html) {
        el.querySelector('.drw-eyebrow').textContent = eyebrow || '';
        el.querySelector('h3').textContent = title || '';
        el.querySelector('p').textContent = sub || '';
        api.body.innerHTML = html || '';
        api.body.scrollTop = 0;
        bd.classList.add('open'); el.classList.add('open');
        document.body.style.overflow = 'hidden';
      },
      setBody: function (html) { api.body.innerHTML = html; },
      close: function () { bd.classList.remove('open'); el.classList.remove('open'); document.body.style.overflow = ''; }
    };
    bd.addEventListener('click', api.close);
    el.querySelector('.drw-close').addEventListener('click', api.close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && el.classList.contains('open')) api.close(); });
    return api;
  }

  var DRW = null;
  function drawer() { if (!DRW) DRW = makeDrawer('qdrw'); return DRW; }
  window.PANSE_DRAWER = makeDrawer;

  /* ---------- ② 요약 표 (4축 6쌍) ---------- */
  var rendered = false;
  function render() {
    var host = document.getElementById('triangle-strip');
    if (!host || rendered) return;
    rendered = true;
    Promise.all([get('quad'), get('internal')]).then(function (res) {
      var q = res[0], internal = res[1];
      var rows = (q.pairs || []).map(function (p) {
        var empty = Number(p.edges || 0) === 0;
        return '<tr' + (empty ? ' class="zero"' : '') + '>' +
          '<td><strong>' + esc(p.label) + '</strong></td>' +
          '<td class="num"><button type="button" class="qnum qnum-lg" data-qpair="' + esc(p.id) + '" aria-label="' + esc(p.label) + ' ' + num(p.edges) + ' 간선 드릴다운">' + num(p.edges) + '</button><span class="u"> 간선</span></td>' +
          '<td class="q-status">' + esc(p.status) + '</td>' +
          '<td>' + esc(p.note) + '</td></tr>';
      }).join('');
      var dl = q.displayLayers || {};
      var colors = { contact: '#4F6D85', 'contact-sub': '#A47864', fiscal: '#9E7D3F' };
      var layerCards = (dl.layers || []).map(function (L) {
        return '<div class="ql-card" style="--k:' + (colors[L.kind] || '#687078') + '">' +
          '<div class="ql-h">' + esc(L.label) + '</div>' +
          '<div class="ql-nums"><span>단체 ↔ 정부 <button type="button" class="qnum" data-qpair="org-gov" data-qlayer="' + esc(L.kind) + '">' + num(L['org-gov']) + '</button></span>' +
          '<span>기업 ↔ 정부 <button type="button" class="qnum" data-qpair="company-gov" data-qlayer="' + esc(L.kind) + '">' + num(L['company-gov']) + '</button></span></div>' +
          '<div class="ql-note">' + esc(L.note) + '</div></div>';
      }).join('');
      var cand = q.candidateLayer20261225 || {};
      var candHtml = '<p class="quad-cand"><b>승격 후보층</b> — 라이브 간선 수와 합산 금지 · 접촉은 입장 아님: ' +
        '단체 ↔ 의회 <button type="button" class="qnum" data-qpair="org-assembly" data-qlayer="candidate">' + num(cand['org-assembly']) + '</button> · ' +
        '기업 ↔ 의회 <button type="button" class="qnum" data-qpair="company-assembly" data-qlayer="candidate">' + num(cand['company-assembly']) + '</button> · ' +
        '정부 ↔ 의회 <button type="button" class="qnum" data-qpair="gov-assembly" data-qlayer="candidate">' + num(cand['gov-assembly']) + '</button> 고유 쌍. ' +
        esc(cand.note || '') + '</p>';
      var pk = '';
      var pkList = (internal && internal.network && internal.network.pairKinds) || [];
      if (pkList.length) {
        pk = '<p class="quad-cand"><b>내부 네트워크 pairKinds 전수</b> — ' + pkList.map(function (r) {
          return esc(r[0]) + ' <button type="button" class="qstatic metric-num" data-metric="quad.pairkind" data-kind="' + esc(r[0]) + '" data-value="' + num(r[1]) + '" title="지표 설명 보기">' + num(r[1]) + '</button>';
        }).join(' · ') + ' (노드 <button type="button" class="qstatic metric-num" data-metric="quad.netNodes" data-value="' + num(internal.network.nodes) + '" title="지표 설명 보기">' + num(internal.network.nodes) + '</button> · 간선 <button type="button" class="qstatic metric-num" data-metric="quad.netEdges" data-value="' + num(internal.network.edges) + '" title="지표 설명 보기">' + num(internal.network.edges) + '</button>). ' + esc(internal.network.note || '') + '</p>';
      }
      host.innerHTML = '<div class="quad-wrap">' +
        '<div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap"><div class="drw-eyebrow">MAIN MAPPING · ' + esc(q.generatedAt) + ' 실측</div></div>' +
        '<h3 style="margin:4px 0 2px;font-size:20px">' + esc(q.title) + '</h3>' +
        '<p class="quad-rule">' + esc(q.rule) + ' <b>숫자를 누르면 드릴다운이 열립니다 →</b></p>' +
        '<div style="overflow-x:auto"><table class="quad-table"><thead><tr>' +
        '<th>쌍</th><th style="text-align:right">간선</th><th>상태</th><th>근거 · 빈 층 사유</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div>' +
        (layerCards ? '<div class="quad-layers">' + layerCards + '</div>' +
          '<p class="quad-cand">빈 층 층별 표기 — ' + esc(dl.asOf || '') + ' · ' + esc(dl.rule || '') + '</p>' : '') +
        candHtml + pk +
        '</div>';
    }).catch(function (e) {
      rendered = false;
      host.innerHTML = '<p class="mg-note">4C2 데이터를 불러오지 못했습니다. (' + esc(e.message || e) + ')</p>';
    });
  }

  /* ---------- 유틸: 검색·정렬 상태로 표를 그리는 공통 헬퍼 ---------- */
  function stateBlock(total, rowsHtml, shown, moreLabel) {
    return '<div class="feed-meta"><b>' + num(total) + '</b>행 중 ' + num(shown) + '행 표시</div>' +
      rowsHtml + (moreLabel ? '<button type="button" class="dq-more" data-more>' + esc(moreLabel) + '</button>' : '');
  }

  /* ---------- 쌍별 로더 ---------- */
  var LOADERS = {};

  LOADERS['company-org'] = function (drw, opts) {
    return Promise.all([get('quad'), get('portfolio'), get('meta')]).then(function (res) {
      var q = res[0], p = res[1], meta = res[2];
      var pair = (q.pairs || []).filter(function (x) { return x.id === 'company-org'; })[0] || {};
      var orgNames = p.orgNames || [];
      var rows = [];
      (p.companies || []).forEach(function (co) {
        (co.o || []).forEach(function (o) {
          rows.push({ a: co.n, b: orgNames[o[0]] || ('기관#' + o[0]), rel: o[1] || '', detail: o[2] || '', src: o[3] || '', date: o[4] || '', url: o[5] || '', note: o[6] || '' });
        });
      });
      var pairSet = {};
      rows.forEach(function (r) { pairSet[r.a + '|' + r.b] = 1; });
      rows.sort(function (x, y) { return String(y.date).localeCompare(String(x.date)); });
      var st = p.stats || {};
      var head = '<div class="drw-stats">' +
        '<div class="drw-stat"><b>' + num(pair.edges) + '</b><span>본간선 · 내부 네트워크 pairKinds</span></div>' +
        '<div class="drw-stat"><b>' + num(rows.length) + '</b><span>공개 근거행 (출처·날짜)</span></div>' +
        '<div class="drw-stat"><b>' + num(Object.keys(pairSet).length) + '</b><span>고유 쌍</span></div>' +
        '<div class="drw-stat"><b>' + num(st.companies || p.companies.length) + '</b><span>기업</span></div>' +
        '<div class="drw-stat"><b>' + num(orgNames.length) + '</b><span>단체</span></div></div>' +
        '<p class="drw-note"><b>읽는 법</b> — 간선 ' + num(pair.edges) + '은 내부 네트워크(단체-기업) 전수입니다. 아래 표는 그중 <b>공개 출처 URL·날짜가 붙은 근거행 ' + num(rows.length) + '행</b>(고유 쌍 ' + num(Object.keys(pairSet).length) + ')입니다. 단체 회원·회장사·협의회·후원 등 관계이며 <b>단체 입장은 기업 입장이 아닙니다.</b> 출처: portfolio.json' + (meta.snapshotLabel ? ' · 스냅샷 ' + esc(meta.snapshotLabel) : '') + '</p>';
      var state = { q: '', sort: 'date', page: 1, size: 40 };
      function filtered() {
        var qv = state.q.trim().toLowerCase();
        var out = rows.filter(function (r) {
          if (!qv) return true;
          return (r.a + ' ' + r.b + ' ' + r.rel + ' ' + r.detail + ' ' + r.src + ' ' + r.note).toLowerCase().indexOf(qv) >= 0;
        });
        if (state.sort === 'company') out.sort(function (x, y) { return x.a.localeCompare(y.a, 'ko') || String(y.date).localeCompare(String(x.date)); });
        if (state.sort === 'org') out.sort(function (x, y) { return x.b.localeCompare(y.b, 'ko') || String(y.date).localeCompare(String(x.date)); });
        if (state.sort === 'date') out.sort(function (x, y) { return String(y.date).localeCompare(String(x.date)) || x.a.localeCompare(y.a, 'ko'); });
        return out;
      }
      function draw() {
        var list = filtered(), shown = Math.min(list.length, state.page * state.size);
        var table = list.length ? '<table class="dq-table"><thead><tr><th>기업</th><th>단체</th><th>관계 · 근거</th><th>날짜</th><th>출처</th></tr></thead><tbody>' +
          list.slice(0, shown).map(function (r) {
            return '<tr><td><a href="#company/' + enc(r.a) + '">' + esc(r.a) + '</a></td>' +
              '<td><a href="#org/' + enc(r.b) + '">' + esc(r.b) + '</a></td>' +
              '<td><b>' + esc(r.rel) + '</b>' + (r.detail ? ' <span class="nm">· ' + esc(r.detail) + '</span>' : '') +
              (r.note ? '<br><span class="nm">' + esc(r.note) + '</span>' : '') + '</td>' +
              '<td class="d">' + esc(day(r.date) || '날짜 없음') + '</td>' +
              '<td class="d">' + (safeUrl(r.url) ? extLink(r.url, r.src || host(r.url)) : esc(r.src || '출처 없음')) + '</td></tr>';
          }).join('') + '</tbody></table>' : '<div class="dq-empty">조건에 맞는 근거행이 없습니다.</div>';
        drw.setBody(head +
          '<div class="drw-controls"><input type="search" id="qdrw-q" placeholder="기업 · 단체 · 관계 검색" value="' + esc(state.q) + '" aria-label="기업-단체 근거 검색">' +
          '<select id="qdrw-sort" aria-label="정렬"><option value="date"' + (state.sort === 'date' ? ' selected' : '') + '>최신순</option><option value="company"' + (state.sort === 'company' ? ' selected' : '') + '>기업명순</option><option value="org"' + (state.sort === 'org' ? ' selected' : '') + '>단체명순</option></select></div>' +
          '<div class="feed-meta"><b>' + num(list.length) + '</b>행 중 ' + num(shown) + '행 표시 · 전체 공개 근거 ' + num(rows.length) + '행</div>' + table +
          (list.length > shown ? '<button type="button" class="dq-more" data-more>더 보기 — ' + num(list.length - shown) + '행 남음</button>' : ''));
        var qi = document.getElementById('qdrw-q');
        if (qi) qi.addEventListener('input', function (e) { state.q = e.target.value; state.page = 1; draw(); var n = document.getElementById('qdrw-q'); if (n) { n.focus(); try { n.setSelectionRange(n.value.length, n.value.length); } catch (er) {} } });
        var so = document.getElementById('qdrw-sort');
        if (so) so.addEventListener('change', function (e) { state.sort = e.target.value; state.page = 1; draw(); });
        var mb = drw.body.querySelector('[data-more]');
        if (mb) mb.addEventListener('click', function () { state.page++; draw(); });
      }
      draw();
    });
  };

  function layerTable(q, focus) {
    var dl = q.displayLayers || {};
    var rows = (dl.layers || []).map(function (L) {
      var on = !focus || focus === L.kind;
      return '<tr' + (on ? '' : ' style="opacity:.55"') + '><td><span class="layer-tag ' + esc(L.kind) + '">' + esc(L.kind) + '</span></td>' +
        '<td>' + esc(L.label) + '</td>' +
        '<td class="n"><button type="button" class="qnum" data-qpair="org-gov" data-qlayer="' + esc(L.kind) + '">' + num(L['org-gov']) + '</button></td>' +
        '<td class="n"><button type="button" class="qnum" data-qpair="company-gov" data-qlayer="' + esc(L.kind) + '">' + num(L['company-gov']) + '</button></td>' +
        '<td>' + esc(L.note) + '</td></tr>';
    }).join('');
    return '<table class="dq-table"><thead><tr><th>층</th><th>정의</th><th style="text-align:right">단체 ↔ 정부</th><th style="text-align:right">기업 ↔ 정부</th><th>비고</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p class="drw-note">층별 별도 표기 · <b>합산 금지</b> · ' + esc(dl.rule || '') + ' 기준 ' + esc(dl.asOf || '') + '</p>';
  }

  function loadGovPair(drw, opts) {
    var pairId = opts.pairId; // org-gov | company-gov
    return get('quad').then(function (q) {
      var pair = (q.pairs || []).filter(function (x) { return x.id === pairId; })[0] || {};
      var dl = q.displayLayers || {};
      var layers = dl.layers || [];
      var contact = layers.filter(function (L) { return L.kind === 'contact'; })[0] || {};
      var sub = layers.filter(function (L) { return L.kind === 'contact-sub'; })[0] || {};
      var fiscal = layers.filter(function (L) { return L.kind === 'fiscal'; })[0] || {};
      var key = pairId === 'org-gov' ? 'org-gov' : 'company-gov';
      var cand = q.candidateLayer20261225 || {};
      var v = q.govAxisStrict1654 || {};
      var fc = q.govEdgesCandidate1554 || {};
      var isOrg = pairId === 'org-gov';
      var html = '<div class="drw-stats">' +
        '<div class="drw-stat"><b>' + num(pair.edges) + '</b><span>입장 간선 (측정 규칙상 미집계)</span></div>' +
        '<div class="drw-stat"><b>' + num(contact[key]) + '</b><span>접촉 후보 본층</span></div>' +
        '<div class="drw-stat"><b>' + num(sub[key]) + '</b><span>접촉 후보 하위층</span></div>' +
        '<div class="drw-stat"><b>' + num(fiscal[key]) + '</b><span>재정 후보</span></div></div>' +
        '<p class="drw-note"><b>0은 없음이 아닙니다.</b> ' + esc(pair.note || '') + '</p>' +
        '<h4 style="margin:14px 0 6px;font-family:var(--mono);font-size:10.5px;letter-spacing:.1em;color:var(--faint)">보유량 — 층별 표 (합산 금지)</h4>' +
        layerTable(q, opts.layer) +
        '<h4 style="margin:14px 0 6px;font-family:var(--mono);font-size:10.5px;letter-spacing:.1em;color:var(--faint)">층 정의 · 검증 메모</h4>' +
        '<table class="dq-table"><tbody>' +
        '<tr><td class="d">정부 축 본층</td><td>중앙행정기관 + 지자체 (행사 2회 이상: 단체 ' + num(isOrg ? 1041 : 317) + '쌍)</td></tr>' +
        '<tr><td class="d">정부 축 하위층</td><td>공공기관·공기업 + 국책연구 — 본층과 합산 금지</td></tr>' +
        '<tr><td class="d">재정 후보 등급</td><td>보조사업자–교부기관 · A ' + num(fc.grade_A) + ' 실명명단 정확일치 · B ' + num(fc.grade_B) + ' 패턴분류(실체검증 아님) · C ' + num(fc.grade_C) + ' (' + (isOrg ? '단체+기업 합산 등급' : '단체+기업 합산 등급') + ')</td></tr>' +
        '<tr><td class="d">접촉 후보 strict</td><td>단체-정부 본층 ' + num(v['org-gov'] ? v['org-gov']['본층'] : 0) + ' · 하위층 ' + num(v['org-gov'] ? v['org-gov']['하위층'] : 0) + ' · 제외 ' + num(v['org-gov'] ? v['org-gov']['제외'] : 0) + ' / 기업-정부 본층 ' + num(v['company-gov'] ? v['company-gov']['본층'] : 0) + ' · 하위층 ' + num(v['company-gov'] ? v['company-gov']['하위층'] : 0) + ' · 제외 ' + num(v['company-gov'] ? v['company-gov']['제외'] : 0) + ' <span class="nm">(' + esc(v.note || '') + ')</span></td></tr>' +
        (isOrg ? '<tr><td class="d">기업 ↔ 정부 메모</td><td>나라장터 거래층(입찰·낙찰·계약)은 공공데이터포털 키 입력 대기 — 지출 층 빈칸 사유</td></tr>' : '<tr><td class="d">지출 층 빈칸 사유</td><td>나라장터 활용신청 승인 완료, 공공데이터포털 키 보안 입력 대기 (2026-12-25)</td></tr>') +
        '</tbody></table>' +
        '<p class="drw-note"><b>행 단위 목록</b> — 접촉·재정 후보의 쌍 단위 명단은 라이브 공개 번들에 수록되지 않았습니다(집계만). 출처: quad.json displayLayers(' + esc(dl.asOf || '') + ') · govAxisStrict1654 · govEdgesCandidate1554 · sixpair-edges(승격 후보 ' + num(cand[key === 'org-gov' ? 'org-assembly' : 'company-assembly']) + ' 아님 — 이 쌍 후보층은 위 표).</p>';
      drw.setBody(html);
    });
  }
  LOADERS['org-gov'] = function (drw, opts) { opts.pairId = 'org-gov'; return loadGovPair(drw, opts); };
  LOADERS['company-gov'] = function (drw, opts) { opts.pairId = 'company-gov'; return loadGovPair(drw, opts); };

  LOADERS['gov-assembly'] = function (drw, opts) {
    return Promise.all([get('quad'), get('graph2'), get('decrees')]).then(function (res) {
      var q = res[0], g = res[1], dec = res[2];
      var pair = (q.pairs || []).filter(function (x) { return x.id === 'gov-assembly'; })[0] || {};
      var nodes = {};
      (g.nodes || []).forEach(function (n) { nodes[n.id] = n; });
      var rows = (g.links || []).filter(function (l) {
        return l.k === 'committee' && nodes[l.s] && nodes[l.s].t === 'bill' && nodes[l.t] && nodes[l.t].t === 'committee';
      }).map(function (l) {
        var bn = nodes[l.s], cn = nodes[l.t];
        return { bill: bn.l, bid: (bn.m && bn.m.bid) || bn.id.replace(/^bill:/, ''), stage: (bn.m && bn.m.stage) || '', date: (bn.m && bn.m.date) || l.d0 || '', committee: cn.l, x: l.x || '', w: l.w || 1 };
      });
      rows.sort(function (x, y) { return String(y.date).localeCompare(String(x.date)); });
      var cand = q.candidateLayer20261225 || {};
      var decrees = dec.decrees || [];
      var head = '<div class="drw-stats">' +
        '<div class="drw-stat"><b>' + num(pair.edges) + '</b><span>본간선 · 의안-소관위원회 (graph2)</span></div>' +
        '<div class="drw-stat"><b>' + num(decrees.length) + '</b><span>시행령 입법예고 표본</span></div>' +
        '<div class="drw-stat"><b>' + num(cand['gov-assembly']) + '</b><span>세미나·증인 접촉 후보 (승격 전)</span></div></div>' +
        '<p class="drw-note"><b>읽는 법</b> — 의안이 어느 소관 위원회·부처에 걸려 있는지(의안-위원회 간선) ' + num(rows.length) + '건입니다. 이는 <b>정부↔의회 제도적 심사 경로</b>이며 입장·동의 표시가 아닙니다. 국정감사·예산 간선은 아직 0건(미수집)입니다.</p>';
      var state = { q: '', page: 1, size: 40 };
      function filtered() {
        var qv = state.q.trim().toLowerCase();
        return rows.filter(function (r) { return !qv || (r.bill + ' ' + r.committee + ' ' + r.stage + ' ' + r.bid).toLowerCase().indexOf(qv) >= 0; });
      }
      function draw() {
        var list = filtered(), shown = Math.min(list.length, state.page * state.size);
        var table = list.length ? '<table class="dq-table"><thead><tr><th>의안</th><th>소관 위원회·부처</th><th>단계</th><th>날짜</th><th>근거</th></tr></thead><tbody>' +
          list.slice(0, shown).map(function (r) {
            return '<tr><td><a href="#bill/' + enc(r.bid) + '">' + esc(r.bill) + '</a><br><span class="nm">' + esc(r.bid) + '</span></td>' +
              '<td>' + esc(r.committee) + '</td><td>' + esc(r.stage) + '</td><td class="d">' + esc(day(r.date)) + '</td><td class="d">' + esc(r.x) + '</td></tr>';
          }).join('') + '</tbody></table>' : '<div class="dq-empty">조건에 맞는 간선이 없습니다.</div>';
        var dTable = decrees.length ? '<table class="dq-table"><thead><tr><th>시행령</th><th>부처</th><th>단계</th><th>공포번호</th><th>공포일</th><th>시행일</th><th>출처</th></tr></thead><tbody>' +
          decrees.map(function (d) {
            return '<tr><td><b>' + esc(d.decree) + '</b></td><td>' + esc(d.ministry) + '</td><td>' + esc(d.stage) + '</td><td class="d">' + esc(d.promulgation_no || '') + '</td><td class="d">' + esc(d.promulgation_date || '') + '</td><td class="d">' + esc(d.effective_date || '') + '</td><td class="d">' + extLink(d.source_url, '원문') + ' <span class="nm">확인 ' + esc(d.checked_date || '') + '</span></td></tr>';
          }).join('') + '</tbody></table>' : '';
        drw.setBody(head +
          '<div class="drw-controls"><input type="search" id="qdrw-q" placeholder="의안명 · 위원회 · 단계 검색" value="' + esc(state.q) + '" aria-label="의안-위원회 간선 검색"></div>' +
          '<div class="feed-meta"><b>' + num(list.length) + '</b>건 중 ' + num(shown) + '건 표시</div>' + table +
          (list.length > shown ? '<button type="button" class="dq-more" data-more>더 보기 — ' + num(list.length - shown) + '건 남음</button>' : '') +
          '<h4 style="margin:18px 0 6px;font-family:var(--mono);font-size:10.5px;letter-spacing:.1em;color:var(--faint)">시행령 입법예고 표본 ' + num(decrees.length) + '건 (법제처 · 확인 ' + esc((dec.stats && dec.stats.checked) || '') + ')</h4>' + dTable);
        var qi = document.getElementById('qdrw-q');
        if (qi) qi.addEventListener('input', function (e) { state.q = e.target.value; state.page = 1; draw(); var n = document.getElementById('qdrw-q'); if (n) { n.focus(); try { n.setSelectionRange(n.value.length, n.value.length); } catch (er) {} } });
        var mb = drw.body.querySelector('[data-more]');
        if (mb) mb.addEventListener('click', function () { state.page++; draw(); });
      }
      draw();
    });
  };

  LOADERS['org-assembly'] = function (drw, opts) {
    return Promise.all([get('quad'), get('sixpair-edges'), get('witness-pairs'), get('seminars'), get('internal')]).then(function (res) {
      var q = res[0], sp = res[1], wp = res[2], sm = res[3], internal = res[4];
      var pair = (q.pairs || []).filter(function (x) { return x.id === 'org-assembly'; })[0] || {};
      var cand = q.candidateLayer20261225 || {};
      var clean = sp.clean1454 || {};
      var wstat = (sp.witness && sp.witness.by_class && sp.witness.by_class.org) || {};
      var semPair = (sp.seminar && sp.seminar.cohost_pairs && sp.seminar.cohost_pairs['org-assembly']) || 0;
      var pk = ((internal.network || {}).pairKinds || []).filter(function (r) { return r[0] === '의원-단체'; })[0] || ['의원-단체', pair.edges || 0];
      var wt = (wp.topAggregate || []).slice().sort(function (a, b) { return Number(b['질의횟수'] || 0) - Number(a['질의횟수'] || 0); }).slice(0, 30);
      var hosts = (sm.topHosts || []).slice(0, 20);
      var head = '<div class="drw-stats">' +
        '<div class="drw-stat"><b>' + num(pk[1]) + '</b><span>본간선 · 의원-단체 (내부 pairKinds)</span></div>' +
        '<div class="drw-stat"><b>' + num(cand['org-assembly']) + '</b><span>세미나 공동주최·증인 출석 후보 (승격 전)</span></div>' +
        '<div class="drw-stat"><b>' + num(wstat.unique_edges) + '</b><span>증인 출석 후보 고유 쌍 (단체 소속 ' + num(wstat.unique_affiliations) + ')</span></div>' +
        '<div class="drw-stat"><b>' + num(clean.denominator_unique_pairs ? clean.denominator_unique_pairs['org-assembly'] : 0) + '</b><span>후보 분모 고유 쌍</span></div></div>' +
        '<p class="drw-note"><b>본간선 ' + num(pk[1]) + '의 행 단위 목록은 공개 번들에 없습니다</b> — 내부 네트워크(pairKinds) 집계만 공개됩니다. 아래는 공개 검증을 거친 <b>승격 후보층 집계</b>(접촉이며 입장·동의 아님, 본간선과 합산 금지)와, 공개 원자료(<b>증인 질의 상위 500행 · 정책세미나 주최 상위 200</b>)입니다. 두 참고 표는 의원↔사람·의원실↔세미나 기준이라 단체 간선 자체는 아닙니다.</p>' +
        '<h4 style="margin:14px 0 6px;font-family:var(--mono);font-size:10.5px;letter-spacing:.1em;color:var(--faint)">승격 후보층 집계 (sixpair-edges · clean 14:54)</h4>' +
        '<table class="dq-table"><tbody>' +
        '<tr><td>세미나 공동주최 후보</td><td class="n">' + num(cand['org-assembly']) + '쌍</td><td>정제 전 ' + num(semPair) + '쌍 · 반려 ' + num(clean.rejected ? clean.rejected['org-assembly'] : 0) + '</td></tr>' +
        '<tr><td>증인 출석 후보</td><td class="n">' + num(wstat.unique_edges) + '쌍</td><td>단체 소속 마스터 정확일치 ' + num(wstat.unique_affiliations) + '곳 · 20~22대 전수 29,173쌍 중</td></tr>' +
        '<tr><td>실체검증 A</td><td class="n">' + num(cand.verified1554 ? cand.verified1554['org-assembly_A'] : cand['org-assembly']) + '쌍</td><td>출처 URL·날짜 있는 것만 (독립 실체검증 아님)</td></tr>' +
        '</tbody></table>' +
        '<p class="drw-note">' + esc((cand.verified1554 && cand.verified1554.note) || cand.note || '') + '</p>' +
        '<h4 style="margin:14px 0 6px;font-family:var(--mono);font-size:10.5px;letter-spacing:.1em;color:var(--faint)">공개 참고 행 — 의원 ↔ 증인·참고인 질의 상위 30 (사람 대상 · 단체 간선 아님)</h4>' +
        '<table class="dq-table"><thead><tr><th>의원</th><th>증인·참고인</th><th>구분</th><th>위원회</th><th style="text-align:right">질의</th><th>최근</th></tr></thead><tbody>' +
        wt.map(function (w) {
          return '<tr><td><a href="#lawmaker/' + enc(w['의원']) + '">' + esc(w['의원']) + '</a> <span class="nm">' + esc(w['의원정당'] || '') + '</span></td>' +
            '<td>' + esc(w['상대이름']) + ' <span class="nm">' + esc(w['상대직위'] || '') + '</span></td><td>' + esc(w['상대구분'] || '') + '</td>' +
            '<td>' + esc(w['위원회'] || '') + '</td><td class="n">' + num(w['질의횟수']) + '</td><td class="d">' + esc(w['최근일시'] || '') + '</td></tr>';
        }).join('') + '</tbody></table>' +
        '<p class="drw-note">출처: witness-pairs.json 상위 500행 · 확인 ' + esc((wp.stats && wp.stats.checked) || '') + ' · ' + esc((wp.stats && wp.stats.rule) || '') + '</p>' +
        '<h4 style="margin:14px 0 6px;font-family:var(--mono);font-size:10.5px;letter-spacing:.1em;color:var(--faint)">공개 참고 행 — 정책세미나 주최 상위 20 (의원실 기준)</h4>' +
        '<table class="dq-table"><thead><tr><th>주최</th><th style="text-align:right">주최 건수</th></tr></thead><tbody>' +
        hosts.map(function (h) { return '<tr><td>' + esc(h.name || '미확인') + '</td><td class="n">' + num(h.count) + '</td></tr>'; }).join('') + '</tbody></table>' +
        '<p class="drw-note">출처: seminars.json · 전수 ' + num((sm.stats && sm.stats.seminars) || 23483) + '건 · ' + esc((sm.stats && sm.stats.rule) || '') + '</p>';
      drw.setBody(head);
    });
  };

  LOADERS['company-assembly'] = function (drw, opts) {
    return Promise.all([get('quad'), get('sixpair-edges'), get('witness-pairs')]).then(function (res) {
      var q = res[0], sp = res[1], wp = res[2];
      var pair = (q.pairs || []).filter(function (x) { return x.id === 'company-assembly'; })[0] || {};
      var cand = q.candidateLayer20261225 || {};
      var clean = sp.clean1454 || {};
      var wstat = (sp.witness && sp.witness.by_class && sp.witness.by_class.company) || {};
      var rbr = (clean.rejected_by_reason && clean.rejected_by_reason['company-assembly']) || {};
      var head = '<div class="drw-stats">' +
        '<div class="drw-stat"><b>' + num(pair.edges) + '</b><span>본간선 · 의원-기업 (내부 pairKinds)</span></div>' +
        '<div class="drw-stat"><b>' + num(cand['company-assembly']) + '</b><span>세미나 공동주최·증인 출석 후보 (승격 전)</span></div>' +
        '<div class="drw-stat"><b>' + num(cand.verified1554 ? cand.verified1554['company-assembly_A'] : cand['company-assembly']) + '</b><span>실체검증 A (출처·날짜)</span></div>' +
        '<div class="drw-stat"><b>' + num(wstat.unique_edges) + '</b><span>증인 출석 후보 고유 쌍 (기업 소속 ' + num(wstat.unique_affiliations) + ')</span></div></div>' +
        '<p class="drw-note"><b>본간선 ' + num(pair.edges) + '의 행 단위 목록은 공개 번들에 없습니다</b> — 내부 네트워크(pairKinds) 집계만 공개됩니다. 위키피디아·정부·대학·노조가 기업 마스터에 섞여 있던 오염을 정제한 승격 후보층이 아래 집계입니다(접촉이며 입장 아님).</p>' +
        '<table class="dq-table"><tbody>' +
        '<tr><td>정제 후 승격 후보 (세미나 공동주최)</td><td class="n">' + num(cand['company-assembly']) + '쌍</td><td>정제 전 ' + num(clean.denominator_unique_pairs ? clean.denominator_unique_pairs['company-assembly'] : 0) + ' · 반려 ' + num(clean.rejected ? clean.rejected['company-assembly'] : 0) + '</td></tr>' +
        '<tr><td>실체검증 A</td><td class="n">' + num(cand.verified1554 ? cand.verified1554['company-assembly_A'] : 0) + '쌍</td><td>기업 오염 잔존 0 · 법무법인 세종 표기 중복 4쌍 보류</td></tr>' +
        '<tr><td>증인 출석 후보</td><td class="n">' + num(wstat.unique_edges) + '쌍</td><td>기업 소속 ' + num(wstat.unique_affiliations) + '곳 정확일치 · 증인 쌍 29,173건 중</td></tr>' +
        '</tbody></table>' +
        '<h4 style="margin:14px 0 6px;font-family:var(--mono);font-size:10.5px;letter-spacing:.1em;color:var(--faint)">반려 사유 (clean 14:54)</h4>' +
        '<table class="dq-table"><tbody>' +
        Object.keys(rbr).map(function (k) { return '<tr><td class="d">' + esc(k) + '</td><td class="n">' + num(rbr[k]) + '</td></tr>'; }).join('') +
        '</tbody></table>' +
        '<p class="drw-note">' + esc((cand.verified1554 && cand.verified1554.note) || '') + ' · 출처: sixpair-edges.json · quad.json candidateLayer20261225 · 확인 2026-12-25.</p>';
      drw.setBody(head);
    });
  };

  /* ---------- open() ---------- */
  function open(pairId, layer) {
    var drw = drawer();
    drw.open('4C2 DRILLDOWN · ' + pairId, '불러오는 중…', '', '<div class="dq-empty">근거 행을 불러오는 중입니다…</div>');
    get('quad').then(function (q) {
      var pair = (q.pairs || []).filter(function (x) { return x.id === pairId; })[0];
      if (!pair) return;
      var sub = pair.note + ' · 상태: ' + pair.status;
      drw.el.querySelector('.drw-eyebrow').textContent = '4C2 DRILLDOWN · ' + pair.id;
      drw.el.querySelector('h3').textContent = pair.label + ' — ' + num(pair.edges) + ' 간선';
      drw.el.querySelector('p').textContent = sub;
      if (!LOADERS[pairId]) { drw.setBody('<div class="dq-empty">이 쌍의 드릴다운 로더가 없습니다.</div>'); return; }
      return LOADERS[pairId](drw, { pairId: pairId, layer: layer || '' }).catch(function (e) {
        drw.setBody('<div class="dq-empty">불러오기 실패: ' + esc(e.message || e) + '</div>');
      });
    });
  }

  /* 클릭 위임: 맵 표·레이어 카드·드로어 안의 모든 qnum */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-qpair]');
    if (!b) return;
    e.preventDefault();
    open(b.getAttribute('data-qpair'), b.getAttribute('data-qlayer') || '');
  });

  window.PANSE_QUAD = { render: render, open: open };
})();
