/* 판세 관계망 그래프 확장 — 11개 엔티티 차원 × 11개 간선 유형
   전체 렌더링 대신 부분 그래프(상위 노드 / 중심 노드 이웃)만 그린다.
   데이터: data/graph2.json (층별 원천 실측 건수 coverage 포함) */
(function () {
  'use strict';
  var TYPE_KO = { org: '단체', company: '기업', lawmaker: '의원', person: '사람', issue: '쟁점', clause: '조항', bill: '의안', event: '사건·행사', statement: '성명', committee: '위원회', sponsor: '후원자' };
  var TYPE_COLOR = { org: '#9C5447', company: '#4F6D85', lawmaker: '#26405A', person: '#A47864', issue: '#1E242B', clause: '#8A6350', bill: '#4F6F62', event: '#6E8B7E', statement: '#B07A6A', committee: '#7C7A74', sponsor: '#9E7D3F' };
  var EDGE_KO = { membership: '멤버십', portfolio: '포트폴리오', 'co-statement': '공동 성명', hierarchy: '위계', committee: '위원회 설치·소관', 'committee-member': '위원회 위원', propose: '발의·공동발의', witness: '증인 질의', seminar: '세미나 주최·발제', 'sponsor-mou': '후원·MOU', stance: '입장' };
  var EDGE_RGB = { membership: '156,84,71', portfolio: '79,109,133', 'co-statement': '156,84,71', hierarchy: '124,122,116', committee: '38,64,90', 'committee-member': '38,64,90', propose: '79,111,98', witness: '79,109,133', seminar: '79,111,98', 'sponsor-mou': '158,125,63', stance: '164,120,100' };
  var PROFILE = { org: '#org/', company: '#company/', lawmaker: '#lawmaker/', person: '#person/', issue: '#issue/', clause: '#clause/', bill: '#bill/', event: '#event/', statement: '#statement/', committee: '#committee/', sponsor: '#company/' };

  var D = null, byId = new Map(), adj = new Map();
  var G = { inited: false, canvas: null, ctx: null, wrap: null, w: 0, h: 0, dpr: 1,
    nodes: [], links: [], visible: new Set(), center: null, hops: 1,
    selected: null, hover: null, drag: null, dragMoved: 0, pan: null, last: null,
    view: { x: 0, y: 0, k: 1 }, alpha: 0, raf: 0, seed: 20261225,
    types: {}, edges: {}, period: 'all' };
  Object.keys(TYPE_KO).forEach(function (t) { G.types[t] = true; });
  Object.keys(EDGE_KO).forEach(function (k) { G.edges[k] = true; });

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function $(s) { return document.querySelector(s); }
  function rand() { G.seed |= 0; G.seed = (G.seed + 0x6D2B79F5) | 0; var t = Math.imul(G.seed ^ (G.seed >>> 15), 1 | G.seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

  function profileHref(n) {
    var m = n.m || {};
    if (n.t === 'org') return '#org/' + encodeURIComponent(m.oid || n.l);
    if (n.t === 'lawmaker') return '#lawmaker/' + encodeURIComponent(m.id || n.l);
    if (n.t === 'bill') return '#bill/' + encodeURIComponent(m.bid || n.l);
    if (n.t === 'issue') return '#issue/' + encodeURIComponent(m.pid || n.l);
    if (n.t === 'event' && m.eid) return '#event/' + encodeURIComponent(m.eid);
    return PROFILE[n.t] + encodeURIComponent(n.l);
  }

  function edgeOk(e) {
    if (!G.edges[e.k]) return false;
    if (G.period !== 'all') {
      if (!e.d1 || e.d1 < G.period) return false;
    }
    return true;
  }
  function nodeOk(n) { return G.types[n.t]; }

  function computeVisible() {
    var vis = new Set();
    if (G.center && byId.has(G.center)) {
      vis.add(G.center);
      var frontier = [G.center];
      for (var h = 0; h < G.hops; h++) {
        var next = [];
        frontier.forEach(function (id) {
          (adj.get(id) || []).forEach(function (e) {
            if (!edgeOk(e)) return;
            var other = e.s === id ? e.t : e.s;
            var on = byId.get(other);
            if (!on || !nodeOk(on)) return;
            if (!vis.has(other)) { vis.add(other); next.push(other); }
          });
        });
        frontier = next;
      }
      // cap by degree, center always kept
      if (vis.size > 380) {
        var arr = Array.from(vis).filter(function (id) { return id !== G.center; })
          .sort(function (a, b) { return byId.get(b).deg - byId.get(a).deg; }).slice(0, 379);
        vis = new Set(arr.concat([G.center]));
      }
    } else {
      // overview: top nodes per dimension so every dimension shows
      var per = {};
      D.nodes.forEach(function (n) {
        if (!nodeOk(n)) return;
        per[n.t] = per[n.t] || [];
        if (per[n.t].length < 42) per[n.t].push(n.id);
      });
      Object.keys(per).forEach(function (t) { per[t].forEach(function (id) { vis.add(id); }); });
    }
    G.visible = vis;
    G.nodes = D.nodes.filter(function (n) { return vis.has(n.id); });
    G.links = D.links.filter(function (e) { return vis.has(e.s) && vis.has(e.t) && edgeOk(e); });
    // positions: keep existing, seed new around center / ring by type
    var types = Object.keys(TYPE_KO);
    G.nodes.forEach(function (n, i) {
      if (n.x == null) {
        var ti = types.indexOf(n.t);
        var ang = (ti / types.length) * Math.PI * 2 + rand() * 0.9;
        var rad = n.id === G.center ? 0 : 120 + rand() * 260;
        n.x = Math.cos(ang) * rad; n.y = Math.sin(ang) * rad; n.vx = 0; n.vy = 0;
      }
      n.r = 3.5 + Math.min(11, Math.sqrt(n.deg || 1) * 0.55);
      if (n.id === G.center) n.r += 4;
    });
    G.links.forEach(function (e) { e._a = byId.get(e.s); e._b = byId.get(e.t); });
    updateStats();
    G.alpha = 1; startSim();
  }

  function updateStats() {
    var el = $('#graph-head-stats');
    if (!el || !D) return;
    el.innerHTML = [
      { n: fmt(D.nodes.length), l: '수록 노드' },
      { n: fmt(D.links.length), l: '수록 간선' },
      { n: fmt(G.nodes.length), l: '표시 노드' },
      { n: fmt(G.links.length), l: '표시 간선' }
    ].map(function (it) { return '<div class="vstat"><b>' + it.n + '</b><span>' + it.l + '</span></div>'; }).join('');
    var cov = $('#graph-coverage');
    if (cov) {
      var rows = Object.keys(TYPE_KO).map(function (t) {
        var c = D.coverage[t] || { raw: 0, kept: 0 };
        return '<span class="g2-cov"><i style="background:' + TYPE_COLOR[t] + '"></i>' + TYPE_KO[t] + ' <b>' + fmt(c.kept) + '</b>/' + fmt(c.raw) + '</span>';
      }).join('');
      var erows = Object.keys(EDGE_KO).map(function (k) {
        var c = D.edgeCoverage[k] || { rawRows: 0, kept: 0 };
        return '<span class="g2-cov">' + EDGE_KO[k] + ' <b>' + fmt(c.kept) + '</b>/' + fmt(c.rawRows) + '행</span>';
      }).join('');
      cov.innerHTML = '<div class="g2-cov-row"><span class="g2-cov-h">차원 수록/원천</span>' + rows + '</div>' +
        '<div class="g2-cov-row"><span class="g2-cov-h">간선 수록/원천 행</span>' + erows + '</div>' +
        '<p class="g2-note">' + esc(D.note) + '</p>';
    }
  }

  function buildToolbar() {
    var bar = $('#graph-toolbar2');
    if (!bar) return;
    var typeHtml = Object.keys(TYPE_KO).map(function (t) {
      var c = D.coverage[t] || { kept: 0 };
      return '<label class="layer"><input type="checkbox" data-gtype="' + t + '" checked> <span class="lg-dot" style="background:' + TYPE_COLOR[t] + '"></span>' + TYPE_KO[t] + ' ' + fmt(c.kept) + '</label>';
    }).join('');
    var edgeHtml = Object.keys(EDGE_KO).map(function (k) {
      var c = D.edgeCoverage[k] || { kept: 0 };
      return '<label class="layer"><input type="checkbox" data-gedge="' + k + '" checked> ' + EDGE_KO[k] + ' ' + fmt(c.kept) + '</label>';
    }).join('');
    bar.innerHTML =
      '<div class="g2-row"><span class="g2-h">차원</span>' + typeHtml + '</div>' +
      '<div class="g2-row"><span class="g2-h">간선</span>' + edgeHtml + '</div>' +
      '<div class="g2-row"><span class="g2-h">기간</span>' +
      '<select id="graph-period" aria-label="기간 필터"><option value="all">전체 기간</option><option value="2026-01-01">2026년 이후</option><option value="2024-01-01">2024년 이후</option><option value="2020-01-01">2020년 이후</option></select>' +
      '<span class="graph-search-wrap"><input id="graph-search" list="graph-datalist" type="search" placeholder="노드 이름으로 찾기 (수록 ' + fmt(D.nodes.length) + '개)" autocomplete="off" aria-label="그래프 노드 검색"><datalist id="graph-datalist"></datalist></span>' +
      '<span class="graph-zoom"><button type="button" id="graph-zoom-in" aria-label="확대">＋</button><button type="button" id="graph-zoom-out" aria-label="축소">－</button><button type="button" id="graph-reset">전체 보기</button></span>' +
      '<span id="graph-center-label" class="g2-center"></span></div>';
    var dl = $('#graph-datalist');
    dl.innerHTML = D.nodes.map(function (n) { return '<option value="' + esc(n.l) + '">' + TYPE_KO[n.t] + '</option>'; }).join('');
    bar.querySelectorAll('[data-gtype]').forEach(function (cb) {
      cb.addEventListener('change', function () { G.types[cb.getAttribute('data-gtype')] = cb.checked; computeVisible(); });
    });
    bar.querySelectorAll('[data-gedge]').forEach(function (cb) {
      cb.addEventListener('change', function () { G.edges[cb.getAttribute('data-gedge')] = cb.checked; computeVisible(); });
    });
    $('#graph-period').addEventListener('change', function (e) { G.period = e.target.value; computeVisible(); });
    $('#graph-reset').addEventListener('click', function () { setCenter(null, 1); renderDetail(null); });
    $('#graph-zoom-in').addEventListener('click', function () { zoom(1.25, G.w / 2, G.h / 2); });
    $('#graph-zoom-out').addEventListener('click', function () { zoom(0.8, G.w / 2, G.h / 2); });
    var gs = $('#graph-search');
    gs.addEventListener('change', function () {
      var v = gs.value.trim(); if (!v) return;
      var hit = D.nodes.find(function (n) { return n.l === v; }) || D.nodes.find(function (n) { return n.l.indexOf(v) !== -1; });
      if (!hit) return;
      if (!G.types[hit.t]) { G.types[hit.t] = true; var cb = bar.querySelector('[data-gtype="' + hit.t + '"]'); if (cb) cb.checked = true; }
      setCenter(hit.id, 1);
      select(hit.id);
      gs.value = '';
    });
  }

  function setCenter(id, hops) {
    G.center = id; G.hops = hops || 1;
    var lab = $('#graph-center-label');
    if (lab) lab.textContent = id ? ('중심: ' + byId.get(id).l + ' · ' + G.hops + '홉') : '';
    computeVisible();
    fit();
  }

  function resize() {
    if (!G.canvas) return;
    var rect = G.wrap.getBoundingClientRect();
    G.w = Math.max(300, Math.round(rect.width)); G.h = Math.max(300, Math.round(rect.height));
    G.dpr = Math.min(2, window.devicePixelRatio || 1);
    G.canvas.width = Math.round(G.w * G.dpr); G.canvas.height = Math.round(G.h * G.dpr);
  }
  function fit() {
    if (!G.nodes.length) return;
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    G.nodes.forEach(function (n) { minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x); minY = Math.min(minY, n.y); maxY = Math.max(maxY, n.y); });
    var bw = Math.max(80, maxX - minX), bh = Math.max(80, maxY - minY);
    var k = Math.max(0.35, Math.min(1.6, Math.min((G.w - 70) / bw, (G.h - 70) / bh)));
    G.view.k = k; G.view.x = G.w / 2 - (minX + maxX) / 2 * k; G.view.y = G.h / 2 - (minY + maxY) / 2 * k;
  }
  function zoom(f, px, py) {
    var k0 = G.view.k, k1 = Math.max(0.25, Math.min(5, k0 * f));
    var wx = (px - G.view.x) / k0, wy = (py - G.view.y) / k0;
    G.view.k = k1; G.view.x = px - wx * k1; G.view.y = py - wy * k1; draw();
  }
  function startSim() { if (!G.raf) G.raf = requestAnimationFrame(tick); }
  function tick() {
    G.raf = 0;
    if (!G.nodes.length) return;
    G.alpha *= 0.982;
    var a = G.alpha, N = G.nodes, i, j;
    for (i = 0; i < N.length; i++) { N[i].fx = 0; N[i].fy = 0; }
    var kRep = 2400 * a;
    for (i = 0; i < N.length; i++) {
      for (j = i + 1; j < N.length; j++) {
        var x = N[i], y = N[j];
        var dx = y.x - x.x, dy = y.y - x.y, d2 = dx * dx + dy * dy;
        if (d2 > 300000) continue;
        if (d2 < 0.05) { dx = rand() - 0.5; dy = rand() - 0.5; d2 = 0.05; }
        var d = Math.sqrt(d2);
        var f = Math.min(6, kRep / d2);
        var minD = x.r + y.r + 6;
        if (d < minD) f += (minD - d) * 0.3 * a;
        var fx = dx / d * f, fy = dy / d * f;
        x.fx -= fx; x.fy -= fy; y.fx += fx; y.fy += fy;
      }
    }
    G.links.forEach(function (e) {
      var dx = e._b.x - e._a.x, dy = e._b.y - e._a.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 0.01;
      var lf = (d - 105) * 0.006 * a;
      e._a.fx += dx / d * lf; e._a.fy += dy / d * lf;
      e._b.fx -= dx / d * lf; e._b.fy -= dy / d * lf;
    });
    N.forEach(function (n) {
      n.fx -= n.x * 0.0011 * a; n.fy -= n.y * 0.0011 * a;
      n.vx = (n.vx + n.fx) * 0.86; n.vy = (n.vy + n.fy) * 0.86;
      if (G.drag !== n) { n.x += n.vx; n.y += n.vy; }
    });
    draw();
    if (G.alpha > 0.02 || G.drag) G.raf = requestAnimationFrame(tick); else G.alpha = 0;
  }
  function draw() {
    if (!G.ctx) return;
    var ctx = G.ctx, k = G.view.k;
    ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
    ctx.clearRect(0, 0, G.w, G.h);
    ctx.save(); ctx.translate(G.view.x, G.view.y); ctx.scale(k, k);
    var focus = G.selected || (G.hover ? G.hover.id : null);
    var neigh = new Set();
    if (focus) (adj.get(focus) || []).forEach(function (e) { if (G.visible.has(e.s) && G.visible.has(e.t) && edgeOk(e)) neigh.add(e.s === focus ? e.t : e.s); });
    G.links.forEach(function (e) {
      var on = focus && (e.s === focus || e.t === focus);
      ctx.beginPath(); ctx.moveTo(e._a.x, e._a.y); ctx.lineTo(e._b.x, e._b.y);
      ctx.strokeStyle = 'rgba(' + (EDGE_RGB[e.k] || '120,114,102') + ',' + (focus ? (on ? 0.85 : 0.05) : 0.3) + ')';
      ctx.lineWidth = (on ? 1.6 : 0.7 + Math.min(1.1, Math.log2(1 + e.w) * 0.22)) / Math.min(1.6, Math.max(0.8, k));
      ctx.stroke();
    });
    G.nodes.forEach(function (n) {
      var dim = focus && n.id !== focus && !neigh.has(n.id);
      ctx.globalAlpha = dim ? 0.15 : 1;
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = TYPE_COLOR[n.t]; ctx.fill();
      if (n.id === G.selected || n.id === G.center) {
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r + 3 / k, 0, Math.PI * 2);
        ctx.strokeStyle = '#1E242B'; ctx.lineWidth = 1.6 / k; ctx.stroke();
      }
    });
    ctx.globalAlpha = 1;
    var fs = 11 / k;
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    G.nodes.forEach(function (n) {
      var isF = focus === n.id, isN = neigh.has(n.id);
      var show = isF || (G.hover && G.hover.id === n.id) || n.id === G.center || k >= 1.25 || n.deg >= 260 || (isN && n.deg >= 60);
      if (!show || (focus && !isF && !isN)) return;
      var label = n.l.length > 26 ? n.l.slice(0, 25) + '…' : n.l;
      ctx.font = '600 ' + fs + 'px "Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
      ctx.lineWidth = 3 / k; ctx.strokeStyle = 'rgba(251,249,243,0.92)';
      ctx.strokeText(label, n.x + n.r + 4 / k, n.y);
      ctx.fillStyle = '#1E242B';
      ctx.fillText(label, n.x + n.r + 4 / k, n.y);
    });
    ctx.restore();
  }
  function toWorld(cx, cy) {
    var r = G.canvas.getBoundingClientRect();
    return { x: (cx - r.left - G.view.x) / G.view.k, y: (cy - r.top - G.view.y) / G.view.k };
  }
  function hit(wx, wy) {
    var best = null, bd = 1e9;
    G.nodes.forEach(function (n) {
      var d = Math.hypot(wx - n.x, wy - n.y);
      if (d <= Math.max(n.r + 5 / G.view.k, 9 / G.view.k) && d < bd) { best = n; bd = d; }
    });
    return best;
  }
  function select(id) { G.selected = id; renderDetail(byId.get(id)); draw(); }

  function renderDetail(n) {
    var el = $('#graph-detail');
    if (!el) return;
    if (!n) {
      el.innerHTML = '<div class="gd-empty">노드를 클릭하면 연결 상세가 열립니다.<br><br>차원 11개 · 간선 11종을 필터로 좁히고, 노드를 중심으로 1홉·2홉 확장 탐색할 수 있습니다. 공동 참여·참석·공동발의는 입장 동일·동의가 아닙니다.</div>';
      return;
    }
    var m = n.m || {};
    var html = '<div class="gd-type" style="color:' + TYPE_COLOR[n.t] + '">' + TYPE_KO[n.t] + '</div>';
    html += '<div class="gd-title">' + esc(n.l) + '</div>';
    html += '<dl class="gd-meta"><dt>연결 가중치</dt><dd>' + fmt(n.deg) + '</dd>';
    [['party', '정당'], ['committee', '상임위'], ['district', '지역구'], ['cluster', '분야'], ['rank', '단체 순위'],
     ['stage', '단계'], ['date', '날짜'], ['law', '법률'], ['affil', '소속'], ['role', '직위'], ['kind', '구분'],
     ['bills', '묶음 의안'], ['pending', '계류'], ['scope', '범위'], ['src', '출처']].forEach(function (pair) {
      if (m[pair[0]] != null && m[pair[0]] !== '') html += '<dt>' + pair[1] + '</dt><dd>' + esc(m[pair[0]]) + '</dd>';
    });
    html += '</dl>';
    html += '<div class="g2-actions"><button type="button" data-expand="1">중심 1홉</button><button type="button" data-expand="2">중심 2홉</button>' +
      '<a class="gd-link-btn" href="' + esc(profileHref(n)) + '">프로파일 보기 →</a></div>';
    var list = (adj.get(n.id) || []).filter(edgeOk).map(function (e) {
      var other = byId.get(e.s === n.id ? e.t : e.s);
      return other ? { e: e, o: other } : null;
    }).filter(Boolean).sort(function (a, b) { return b.e.w - a.e.w; });
    var byEdge = {};
    list.forEach(function (x) { (byEdge[x.e.k] = byEdge[x.e.k] || []).push(x); });
    Object.keys(EDGE_KO).forEach(function (k) {
      var sub = byEdge[k]; if (!sub) return;
      html += '<div class="gd-sec">' + EDGE_KO[k] + ' ' + sub.length + '건</div><div class="gd-neigh">' +
        sub.slice(0, 24).map(function (x) {
          return '<button type="button" data-node="' + esc(x.o.id) + '" title="' + esc(x.e.x || '') + '"><span><i class="gd-dot" style="background:' + TYPE_COLOR[x.o.t] + '"></i>' + esc(x.o.l) +
            (x.e.x ? '<small class="g2-x">' + esc(x.e.x) + (x.e.d1 ? ' · ' + esc(x.e.d1) : '') + '</small>' : '') +
            '</span><span class="w">' + x.e.w + '</span></button>';
        }).join('') + (sub.length > 24 ? '<p class="g2-note">상위 24건 표시 · 전체 ' + sub.length + '건</p>' : '') + '</div>';
    });
    el.innerHTML = html;
    el.querySelectorAll('[data-node]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-node');
        if (!G.visible.has(id)) setCenter(id, 1);
        select(id);
      });
    });
    el.querySelectorAll('[data-expand]').forEach(function (b) {
      b.addEventListener('click', function () { setCenter(n.id, Number(b.getAttribute('data-expand'))); select(n.id); });
    });
  }

  function init() {
    if (G.inited) { resize(); draw(); return; }
    G.inited = true;
    G.canvas = $('#graph-canvas'); G.ctx = G.canvas.getContext('2d'); G.wrap = $('#graph-canvas-wrap');
    fetch('data/graph2.json' + (window.PANSE_V ? '?v=' + window.PANSE_V : ''), { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('graph2 HTTP ' + r.status);
      return r.json();
    }).then(function (d) {
      D = d;
      D.nodes.forEach(function (n) { byId.set(n.id, n); adj.set(n.id, []); });
      D.links.forEach(function (e) { if (adj.has(e.s)) adj.get(e.s).push(e); if (adj.has(e.t)) adj.get(e.t).push(e); });
      buildToolbar();
      resize();
      G.view = { x: G.w / 2, y: G.h / 2, k: 0.8 };
      computeVisible(); fit(); renderDetail(null);
    }).catch(function (err) {
      var el = $('#graph-detail');
      if (el) el.innerHTML = '<div class="gd-empty">관계망 데이터를 불러오지 못했습니다. ' + esc(err.message) + '</div>';
    });
    var cv = G.canvas;
    cv.addEventListener('pointerdown', function (e) {
      cv.setPointerCapture(e.pointerId);
      var p = toWorld(e.clientX, e.clientY), h = hit(p.x, p.y);
      G.dragMoved = 0; G.last = { x: e.clientX, y: e.clientY };
      if (h) G.drag = h; else G.pan = { x: e.clientX, y: e.clientY, vx: G.view.x, vy: G.view.y };
      cv.classList.add('grabbing');
    });
    cv.addEventListener('pointermove', function (e) {
      if (G.drag) {
        var dx = (e.clientX - G.last.x) / G.view.k, dy = (e.clientY - G.last.y) / G.view.k;
        G.drag.x += dx; G.drag.y += dy; G.dragMoved += Math.abs(dx) + Math.abs(dy);
        G.last = { x: e.clientX, y: e.clientY };
        G.alpha = Math.max(G.alpha, 0.25); startSim(); return;
      }
      if (G.pan) { G.view.x = G.pan.vx + e.clientX - G.pan.x; G.view.y = G.pan.vy + e.clientY - G.pan.y; draw(); return; }
      var p = toWorld(e.clientX, e.clientY), h = hit(p.x, p.y);
      if ((h && h.id) !== (G.hover && G.hover.id)) { G.hover = h; cv.classList.toggle('pointer', !!h); draw(); }
    });
    function end() {
      cv.classList.remove('grabbing');
      if (G.drag && G.dragMoved < 4) select(G.drag.id);
      G.drag = null; G.pan = null;
      G.alpha = Math.max(G.alpha, 0.15); startSim();
    }
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('dblclick', function (e) {
      var p = toWorld(e.clientX, e.clientY), h = hit(p.x, p.y);
      if (h) { setCenter(h.id, 1); select(h.id); }
    });
    cv.addEventListener('wheel', function (e) {
      e.preventDefault();
      var r = cv.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY * 0.0012), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    window.addEventListener('resize', function () { if (G.inited && D) { resize(); draw(); } });
  }

  window.PANSE_GRAPH = { render: init };
})();
