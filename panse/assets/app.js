/* ==========================================================================
   판세 PANSE — public regulatory data snapshot (vanilla JS, zero dependencies)
   ========================================================================== */
(function () {
  'use strict';

  var VIEWS = ['radar', 'orgs', 'bills', 'shifts', 'companies', 'graph'];
  var LABEL_KO = { for: '찬성', conditional_for: '조건부 찬성', concern: '우려', against: '반대', neutral: '중립' };
  var LABEL_ORDER = ['for', 'conditional_for', 'concern', 'against', 'neutral'];
  var LABEL_COLOR = { for: '#0E7A5F', conditional_for: '#1D5DC4', concern: '#A86B0E', against: '#BE2E1E', neutral: '#766F62' };
  var KIND_KO = { members: '회원사', press: '보도자료', greeting: '인사', bylaws: '정관' };
  var STATUS_KO = {
    ok: ['스냅샷 OK', 'ok'], ok_minimal: ['최소 스냅샷', 'partial'], timeout: ['타임아웃', 'fail'],
    waf_blocked: ['WAF 차단', 'fail'], robots_disallowed: ['robots 거부', 'fail'], tls_error: ['TLS 오류', 'fail'],
    conn_reset: ['연결 리셋', 'fail'], http_4xx: ['HTTP 4xx', 'fail'], http_403: ['HTTP 403', 'fail'],
    no_website: ['홈페이지 미확인', 'muted'], unknown: ['미확인', 'muted']
  };
  var SRC_KO = {
    assembly_api: '국회 의안정보시스템', legislative_notice: '법제처 입법예고',
    seed_graph: '과거 의안 이력(시드)', news_pipeline: '뉴스 파이프라인',
    anmyu_news_csv: '뉴스·행사 수집', official_statement: '공식 보도자료', statement: '공식 입장문'
  };
  var TYPE_KO = { issue: '쟁점', org: '단체', company: '기업', bill: '의안' };
  var TYPE_COLOR = { issue: '#111315', org: '#C63D22', company: '#1E4E8C', bill: '#6F7C4F' };
  var LINK_RGB = { 'org-issue': '198,61,34', 'company-issue': '30,78,140', 'org-company': '110,103,92', 'bill-issue': '111,124,79' };
  var LINK_REST = { 'org-issue': 165, 'company-issue': 132, 'org-company': 108, 'bill-issue': 100 };

  var DATA = {};
  var NEWS_BY_ID = new Map();

  var state = {
    view: 'radar',
    news: { q: '', urg: 'HM', issue: '', evt: '', window: 'all', sort: 'date', page: 1, size: 40 },
    org: { q: '', cluster: '', status: 'all', sort: 'rank', page: 1, size: 30 },
    bill: { q: '', stage: 'all', issue: '', page: 1, size: 30 },
    stance: { q: '', label: '', issue: '', page: 1, size: 30 },
    comp: { q: '', issue: '', tier: 'all', sort: 'n', page: 1, size: 24 }
  };

  /* --------------------------------------------------------------- helpers */
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function safeUrl(u) { u = String(u || ''); return /^https?:\/\//i.test(u) ? u : '#'; }
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
  function fmtInt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function snapYear() { return (DATA.meta && DATA.meta.snapshotIso || '2026').slice(0, 4); }
  function fmtTs(ts) {
    if (!ts) return '';
    var y = ts.slice(0, 4), md = ts.slice(5, 7) + '.' + ts.slice(8, 10);
    var hm = ts.length >= 16 ? ' ' + ts.slice(11, 16) : '';
    return (y === snapYear() ? md + hm : y + '.' + md + hm);
  }
  function fmtDay(d) { return d ? String(d).slice(0, 10).replace(/-/g, '.') : ''; }
  function statHtml(items) {
    return items.map(function (it) { return '<div class="vstat"><b>' + esc(it.n) + '</b><span>' + esc(it.l) + '</span></div>'; }).join('');
  }
  function fetchJson(name) {
    return fetch('data/' + name + '.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(name + ' HTTP ' + r.status);
      return r.json();
    });
  }

  /* --------------------------------------------------------------- boot */
  document.addEventListener('DOMContentLoaded', boot);

  function boot() {
    var bootEl = $('#boot');
    Promise.all(['meta', 'news', 'companies', 'orgs', 'bills', 'stances', 'graph'].map(fetchJson))
      .then(function (res) {
        DATA.meta = res[0]; DATA.news = res[1]; DATA.companies = res[2]; DATA.orgs = res[3];
        DATA.bills = res[4]; DATA.stances = res[5]; DATA.graph = res[6];
        DATA.news.articles.forEach(function (a) { NEWS_BY_ID.set(a.id, a); });

        initHero();
        initTabs();
        initRadar();
        initOrgs();
        initBills();
        initShifts();
        initCompanies();
        initGraphDOM();
        initFooter();
        initWaitlist();
        initShortcuts();

        if (bootEl) bootEl.style.display = 'none';
        activateView(viewFromHash(), true);
      })
      .catch(function (err) {
        console.error('[panse] data load failed', err);
        if (bootEl) {
          bootEl.classList.add('error');
          bootEl.querySelector('p').textContent = '데이터를 불러오지 못했습니다. 잠시 후 새로고침해 주세요.';
        }
      });
  }

  /* --------------------------------------------------------------- hero / footer */
  function initHero() {
    var c = DATA.meta.counts;
    var items = [
      { n: fmtInt(c.articles), l: '수집 규제 뉴스', s: '101개 소스 · High ' + fmtInt(c.high) + ' · Med ' + fmtInt(c.med) },
      { n: fmtInt(c.companies), l: '기업 매칭 (곳)', s: fmtInt(c.companyLinks) + '링크 · 기업 사전 ' + fmtInt(c.entityDictionary) },
      { n: fmtInt(c.bills), l: '의안', s: '국회 ' + c.billAssembly + ' · 입법예고 ' + c.billNotice + ' · 시드 ' + c.billSeed },
      { n: fmtInt(c.stances), l: '입장 후보', s: '출처·날짜·원문·근거 4요소 누락 ' + c.stanceMissing4 },
      { n: fmtInt(c.shifts), l: '입장 반전', s: '전·후 출처가 있는 입장 변화' },
      { n: c.orgsWithWebsite + '/100', l: '단체 공식 홈페이지', s: '스냅샷 ' + c.orgsSnapshot + ' · 핵심 링크 ' + c.orgKeyLinks }
    ];
    $('#hero-stats').innerHTML = items.map(function (it) {
      return '<div class="hs-item"><div class="hs-num">' + esc(it.n) + '</div><div class="hs-label">' + esc(it.l) + '</div><div class="hs-sub">' + esc(it.s) + '</div></div>';
    }).join('');
    var lt = $('#live-time'); if (lt) lt.textContent = DATA.meta.snapshotLabel;
    $all('.js-bills').forEach(function (el) { el.textContent = fmtInt(c.bills); });
    $all('.js-stances').forEach(function (el) { el.textContent = fmtInt(c.stances); });
    $all('.js-comps').forEach(function (el) { el.textContent = fmtInt(c.companies); });
  }

  function initFooter() {
    var c = DATA.meta.counts;
    var snap = $('#footer-snapshot');
    if (snap) snap.textContent = '스냅샷: ' + DATA.meta.snapshotLabel + ' · 뉴스 ' + fmtInt(c.articles) + '건 · 의안 ' + c.bills + ' · 입장 ' + c.stances + ' · 단체 ' + c.orgs + '곳';
    var inside = $('#footer-inside');
    if (inside) {
      var lines = [
        '규제 뉴스 ' + fmtInt(c.articles) + '건 (High ' + fmtInt(c.high) + ' · Med ' + fmtInt(c.med) + ' · Low ' + fmtInt(c.low) + ')',
        '기업 매칭 ' + fmtInt(c.companyLinks) + '링크 · ' + c.companies + '곳 (기업 사전 ' + fmtInt(c.entityDictionary) + ')',
        '의안 ' + c.bills + '건 · 단계 이력 ' + c.stageHistory + '행',
        '입장 후보 ' + c.stances + '건 (4요소 누락 ' + c.stanceMissing4 + ') · 입장 반전 ' + c.shifts + '건',
        '단체 ' + c.orgs + '곳 — 홈페이지 ' + c.orgsWithWebsite + ' · 스냅샷 ' + c.orgsSnapshot + ' · 핵심 링크 ' + c.orgKeyLinks + ' · Wayback ' + c.orgWayback
      ];
      inside.innerHTML = lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('');
    }
  }

  function initWaitlist() {
    var form = $('#waitlist-form'); if (!form) return;
    var msg = $('#waitlist-msg');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = $('#waitlist-email').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { msg.textContent = '이메일 주소를 확인해 주세요.'; return; }
      try {
        var key = 'panse_waitlist';
        var arr = JSON.parse(localStorage.getItem(key) || '[]');
        if (arr.indexOf(email) === -1) arr.push(email);
        localStorage.setItem(key, JSON.stringify(arr));
      } catch (err) { /* private mode: ignore */ }
      msg.textContent = '대기명단에 저장했습니다 — 현재는 서버 없는 공개 데모라 이 브라우저에만 기록됩니다.';
      $('#waitlist-email').value = '';
    });
  }

  function initShortcuts() {
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && state.view === 'radar') {
        var t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
        e.preventDefault();
        var q = $('#news-q'); if (q) q.focus();
      }
    });
  }

  /* --------------------------------------------------------------- view switching */
  function viewFromHash() {
    var h = (location.hash || '').replace(/^#/, '');
    return VIEWS.indexOf(h) >= 0 ? h : 'radar';
  }

  function initTabs() {
    $all('.vt').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var v = btn.getAttribute('data-view');
        if (location.hash !== '#' + v) location.hash = v;
        else activateView(v, false);
      });
    });
    window.addEventListener('hashchange', function () { activateView(viewFromHash(), false); });
  }

  function activateView(v, initial) {
    if (VIEWS.indexOf(v) < 0) v = 'radar';
    state.view = v;
    $all('.vt').forEach(function (btn) {
      var on = btn.getAttribute('data-view') === v;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.tabIndex = on ? 0 : -1;
    });
    VIEWS.forEach(function (name) {
      var sec = document.getElementById('view-' + name);
      if (sec) sec.classList.toggle('active', name === v);
    });
    if (v === 'graph') {
      initGraph();
      requestAnimationFrame(function () { resizeGraph(); drawGraph(); });
    }
    if (!initial) {
      var heroEl = $('.hero');
      window.scrollTo(0, heroEl ? Math.max(0, heroEl.offsetHeight) : 0);
    }
  }

  /* =============================================================== 01 · RADAR */
  function initRadar() {
    var arts = DATA.news.articles;
    var urgCount = { HM: 0, High: 0, Med: 0, Low: 0, all: arts.length };
    arts.forEach(function (a) {
      if (a.u === 'High') urgCount.High++;
      else if (a.u === 'Med') urgCount.Med++;
      else urgCount.Low++;
      if (a.u !== 'Low') urgCount.HM++;
      a._ts = Date.parse(a.ts) || 0;
      a._s = (a.t + ' ' + a.o + ' ' + (a.iss || []).join(' ') + ' ' + (a.ent || []).join(' ') + ' ' + (a.co || []).join(' ') + ' ' + (a.te || []).map(function (t) { return t[0]; }).join(' ')).toLowerCase();
    });

    // urgency segmented control
    var seg = $('#news-urgency');
    var segItems = [
      { k: 'HM', l: '핵심 High·Med', n: urgCount.HM }, { k: 'High', l: 'High', n: urgCount.High },
      { k: 'Med', l: 'Med', n: urgCount.Med }, { k: 'Low', l: 'Low', n: urgCount.Low }, { k: 'all', l: '전체', n: urgCount.all }
    ];
    seg.innerHTML = segItems.map(function (it) {
      return '<button type="button" data-u="' + it.k + '"' + (it.k === state.news.urg ? ' class="active"' : '') + '>' + esc(it.l) + '<span class="n">' + fmtInt(it.n) + '</span></button>';
    }).join('');
    seg.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-u]'); if (!b) return;
      state.news.urg = b.getAttribute('data-u'); state.news.page = 1;
      $all('button', seg).forEach(function (x) { x.classList.toggle('active', x === b); });
      renderNews();
    });

    // event select
    var evtCount = {};
    arts.forEach(function (a) { evtCount[a.e] = (evtCount[a.e] || 0) + 1; });
    var evtOpts = ['<option value="">전체 이벤트 유형</option>'].concat(Object.keys(evtCount).sort(function (a, b) { return evtCount[b] - evtCount[a]; }).map(function (k) {
      return '<option value="' + esc(k) + '">' + esc(k) + ' (' + fmtInt(evtCount[k]) + ')</option>';
    }));
    $('#news-evt').innerHTML = evtOpts.join('');
    $('#news-evt').addEventListener('change', function (e) { state.news.evt = e.target.value; state.news.page = 1; renderNews(); });

    // window / sort
    $('#news-window').addEventListener('change', function (e) { state.news.window = e.target.value; state.news.page = 1; renderNews(); });
    $('#news-sort').addEventListener('change', function (e) { state.news.sort = e.target.value; state.news.page = 1; renderNews(); });

    // search
    $('#news-q').addEventListener('input', function (e) { state.news.q = e.target.value; state.news.page = 1; renderNews(); });

    // issue pills
    var issueCount = {};
    arts.forEach(function (a) { (a.iss || []).forEach(function (i) { issueCount[i] = (issueCount[i] || 0) + 1; }); });
    var issueOrder = Object.keys(issueCount).sort(function (a, b) { return issueCount[b] - issueCount[a]; });
    state._newsIssueOrder = issueOrder;
    var pillHost = $('#news-issues');
    pillHost.innerHTML = ['<button type="button" class="pill active" data-issue="">전체 쟁점<span class="n">' + fmtInt(arts.length) + '</span></button>'].concat(issueOrder.map(function (k) {
      return '<button type="button" class="pill" data-issue="' + esc(k) + '">' + esc(k) + '<span class="n">' + fmtInt(issueCount[k]) + '</span></button>';
    })).join('');
    pillHost.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-issue]'); if (!b) return;
      var v = b.getAttribute('data-issue');
      state.news.issue = (state.news.issue === v) ? '' : v;
      state.news.page = 1;
      $all('button', pillHost).forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-issue') === state.news.issue); });
      renderNews();
    });

    // more / reset / cross links
    $('#news-more').addEventListener('click', function () { state.news.page++; renderNews(); });
    $('#news-reset').addEventListener('click', function () {
      state.news = { q: '', urg: 'HM', issue: '', evt: '', window: 'all', sort: 'date', page: 1, size: 40 };
      $('#news-q').value = ''; $('#news-evt').value = ''; $('#news-window').value = 'all'; $('#news-sort').value = 'date';
      $all('button', seg).forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-u') === 'HM'); });
      $all('button', pillHost).forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-issue') === ''); });
      renderNews();
    });
    $('#news-feed').addEventListener('click', function (e) {
      var co = e.target.closest('[data-comp]');
      if (co) { e.preventDefault(); openCompany(co.getAttribute('data-comp')); return; }
      var org = e.target.closest('[data-org]');
      if (org) { e.preventDefault(); openOrg(org.getAttribute('data-org')); return; }
    });

    $('#radar-head-stats').innerHTML = statHtml([
      { n: fmtInt(DATA.meta.counts.articles), l: '수집 뉴스' },
      { n: fmtInt(DATA.meta.counts.high), l: 'High 신호' },
      { n: DATA.meta.counts.companies + '곳', l: '기업 매칭' },
      { n: DATA.meta.counts.sourcesOk + '/' + DATA.meta.counts.sources, l: '소스 정상' }
    ]);

    renderRadarInsight();
    renderNews();
  }

  var TE_LABEL = { central_ministry: '부처', local_gov: '지자체', academic_society: '학회', law_firm: '로펌', forum_series: '포럼', venue: '장소', company_all: '기업' };

  function newsCard(a) {
    var chips = [];
    (a.iss || []).forEach(function (i) { chips.push('<span class="chip issue">' + esc(i) + '</span>'); });
    (a.ent || []).forEach(function (e) { chips.push('<button type="button" class="chip org" data-org="' + esc(e) + '" title="단체 아카이브에서 보기">' + esc(e) + '</button>'); });
    (a.co || []).forEach(function (c) { chips.push('<button type="button" class="chip co" data-comp="' + esc(c) + '" title="기업 네트워크에서 보기">' + esc(c) + '</button>'); });
    (a.te || []).forEach(function (t) { chips.push('<span class="chip typed t-' + esc(t[1]) + '" title="확장 엔티티 · ' + esc(TE_LABEL[t[1]] || t[1]) + '">' + esc(t[0]) + '</span>'); });
    var u = String(a.u || 'Low').toLowerCase();
    var extra = '';
    if (a.scope === 'network_only') extra += '<span class="badge net" title="비규제 PR·MOU·서비스 채택 — 네트워크 엣지만 보존, 규제 우선순위 Low">NETWORK</span>';
    if (a.rc) extra += '<span class="badge clus" title="유사 기사 이벤트 클러스터">' + (a.lead ? '묶음 ' : '+') + esc(a.rc) + '</span>';
    return '<article class="news-card">' +
      '<div class="nc-top"><span class="badge ' + u + '">' + esc(String(a.u).toUpperCase()) + '</span>' + extra +
      '<span class="nc-evt">' + esc(a.e) + '</span><span class="nc-dot"></span>' +
      '<span>' + esc(fmtTs(a.ts)) + '</span><span class="nc-dot"></span><span class="nc-outlet">' + esc(a.o) + '</span>' +
      '<span class="nc-score">S' + esc(a.sc) + '</span></div>' +
      '<h3><a href="' + esc(safeUrl(a.url)) + '" target="_blank" rel="noopener noreferrer">' + esc(a.t) + '</a></h3>' +
      '<div class="chips">' + chips.join('') + '</div></article>';
  }

  function filteredNews() {
    var f = state.news;
    var q = f.q.trim().toLowerCase();
    var cutoff = f.window !== 'all' ? (Date.parse(DATA.meta.snapshotIso) - Number(f.window) * 86400000) : null;
    var out = [];
    var arts = DATA.news.articles;
    for (var i = 0; i < arts.length; i++) {
      var a = arts[i];
      if (f.urg === 'HM') { if (a.u === 'Low') continue; }
      else if (f.urg !== 'all' && a.u !== f.urg) continue;
      if (f.issue && (a.iss || []).indexOf(f.issue) === -1) continue;
      if (f.evt && a.e !== f.evt) continue;
      if (cutoff !== null && !(a._ts >= cutoff)) continue;
      if (q && a._s.indexOf(q) === -1) continue;
      out.push(a);
    }
    if (f.sort === 'score') out.sort(function (x, y) { return (y.sc - x.sc) || (y._ts - x._ts); });
    return out;
  }

  function renderNews() {
    var f = state.news;
    var list = filteredNews();
    var shown = Math.min(list.length, f.page * f.size);
    var feed = $('#news-feed');
    feed.innerHTML = shown
      ? list.slice(0, shown).map(newsCard).join('')
      : '<div class="empty">조건에 맞는 뉴스가 없습니다. 검색어나 필터를 바꿔보세요.</div>';
    $('#news-count').innerHTML = '<b>' + fmtInt(list.length) + '</b>건 대상 · ' + fmtInt(shown) + '건 표시 · 전체 ' + fmtInt(DATA.news.articles.length) + '건';
    var more = $('#news-more');
    if (list.length > shown) {
      more.hidden = false;
      more.textContent = '더 보기 — ' + fmtInt(list.length - shown) + '건 남음';
    } else {
      more.hidden = true;
    }
    var dirty = !!(f.q || f.urg !== 'HM' || f.issue || f.evt || f.window !== 'all' || f.sort !== 'date');
    $('#news-reset').hidden = !dirty;
  }

  function renderRadarInsight() {
    var m = DATA.meta, run = m.latestRun, hostEl = $('#radar-insight');
    var arts = DATA.news.articles;

    // top issues (all time)
    var issueCount = {};
    arts.forEach(function (a) { (a.iss || []).forEach(function (i) { issueCount[i] = (issueCount[i] || 0) + 1; }); });
    var topIssues = Object.keys(issueCount).sort(function (a, b) { return issueCount[b] - issueCount[a]; }).slice(0, 8);
    var maxIssue = issueCount[topIssues[0]] || 1;

    // top entities
    var entCount = {};
    arts.forEach(function (a) { (a.ent || []).forEach(function (e) { entCount[e] = (entCount[e] || 0) + 1; }); });
    var topEnts = Object.keys(entCount).sort(function (a, b) { return entCount[b] - entCount[a]; }).slice(0, 8);

    // org x company co-mentions
    var oc = DATA.graph.links.filter(function (l) { return l.k === 'org-company'; })
      .sort(function (a, b) { return b.w - a.w; }).slice(0, 6);
    var nodeLabel = {}; DATA.graph.nodes.forEach(function (n) { nodeLabel[n.id] = n.l; });

    var html = '';

    html += '<div class="card"><h4>오늘의 수집 스냅샷<span>' + esc(m.snapshotLabel) + '</span></h4>' +
      '<dl class="kv">' +
      '<dt>소스 정상</dt><dd><b>' + run.sourcesOk + ' / ' + run.sourcesConfigured + '</b></dd>' +
      '<dt>이번 회차 수집</dt><dd>' + fmtInt(run.collected) + '건</dd>' +
      '<dt>노이즈·무신호 제거</dt><dd>' + fmtInt(run.droppedNoise + run.droppedNoSignal) + '건</dd>' +
      '<dt>신규 통과</dt><dd><b>' + fmtInt(run.newPassed) + '</b>건 (H' + run.newHigh + ' · M' + run.newMed + ' · L' + run.newLow + ')</dd>' +
      '<dt>누적 DB</dt><dd><b>' + fmtInt(m.counts.articles) + '</b>건</dd>' +
      '<dt>기업 매칭</dt><dd>' + fmtInt(m.counts.companyLinks) + '링크 · ' + m.counts.companies + '곳</dd>' +
      '</dl>' +
      '<div style="margin-top:12px;border-top:1px dashed var(--line);padding-top:10px">' +
      run.byCategory.map(function (c) {
        return '<div class="bar-row"><span class="bl">' + esc(c.ko) + '</span><span class="bn">' + c.feeds + '피드 · ' + fmtInt(c.items) + '건</span>' +
          '<span class="bar"><i style="width:' + Math.max(4, Math.round(c.feeds / run.sourcesConfigured * 100)) + '%;background:#928C7F"></i></span></div>';
      }).join('') +
      '</div></div>';

    html += '<div class="card"><h4>쟁점별 규제 뉴스<span>건수</span></h4>' +
      topIssues.map(function (k) {
        return '<div class="bar-row"><span class="bl">' + esc(k) + '</span><span class="bn">' + fmtInt(issueCount[k]) + '</span>' +
          '<span class="bar"><i style="width:' + Math.max(3, Math.round(issueCount[k] / maxIssue * 100)) + '%"></i></span></div>';
      }).join('') + '</div>';

    html += '<div class="card"><h4>가장 많이 언급된 단체<span>뉴스 매칭</span></h4><ul class="rank-list">' +
      topEnts.map(function (e, i) {
        return '<li><span class="rk">' + pad2(i + 1) + '</span><span class="rn">' + esc(e) + '</span><span class="rc">' + fmtInt(entCount[e]) + '</span></li>';
      }).join('') + '</ul></div>';

    html += '<div class="card"><h4>단체 × 기업 동시 언급<span>같은 기사에 등장</span></h4>' +
      (oc.length ? '<ul class="rank-list">' + oc.map(function (l) {
        var a = nodeLabel[l.s] || l.s.replace(/^o:/, ''), b = nodeLabel[l.t] || l.t.replace(/^c:/, '');
        return '<li><span class="rn">' + esc(a) + ' <span style="color:#928C7F">×</span> ' + esc(b) + '</span><span class="rc">' + fmtInt(l.w) + '건</span></li>';
      }).join('') + '</ul>'
        : '<p class="card-lead">아직 동시 언급 사례가 없습니다.</p>') +
      '<p class="card-lead" style="margin:10px 0 0;color:var(--faint);font-size:11.5px">노란 테두리 단체 칩과 파란 기업 칩을 누르면 각 탭으로 이동합니다.</p></div>';

    hostEl.innerHTML = html;
  }

  function openCompany(name) {
    state.comp = { q: name, issue: '', tier: 'all', sort: 'n', page: 1, size: 24 };
    var qi = $('#comp-q'); if (qi) qi.value = name;
    var ci = $('#comp-issue'); if (ci) ci.value = '';
    var ct = $('#comp-tier'); if (ct) ct.value = 'all';
    var cs = $('#comp-sort'); if (cs) cs.value = 'n';
    renderCompanies();
    goView('companies');
  }

  function openOrg(name) {
    state.org = { q: name, cluster: '', status: 'all', sort: 'rank', page: 1, size: 30 };
    var qi = $('#org-q'); if (qi) qi.value = name;
    var st = $('#org-status'); if (st) st.value = 'all';
    var so = $('#org-sort'); if (so) so.value = 'rank';
    var pills = $('#org-clusters');
    if (pills) $all('button', pills).forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-cluster') === ''); });
    renderOrgs();
    goView('orgs');
  }

  function goView(v) {
    if (location.hash !== '#' + v) location.hash = v;
    else activateView(v, false);
  }

  /* =============================================================== 02 · ORGS */
  function initOrgs() {
    var orgs = DATA.orgs.orgs;
    orgs.forEach(function (o) {
      o._links = o.links || { members: [], press: [], greeting: [], bylaws: [] };
      o._total = Object.keys(KIND_KO).reduce(function (s, k) { return s + (o._links[k] ? o._links[k].length : 0); }, 0);
      o._s = (o.name + ' ' + o.cluster + ' ' + o.region + ' ' + o.website).toLowerCase();
    });

    var clusterCount = {};
    orgs.forEach(function (o) { clusterCount[o.cluster] = (clusterCount[o.cluster] || 0) + 1; });
    var order = Object.keys(clusterCount).sort(function (a, b) { return clusterCount[b] - clusterCount[a]; });
    var clusterHost = $('#org-clusters');
    clusterHost.innerHTML = ['<button type="button" class="pill active" data-cluster="">전체 분야<span class="n">' + orgs.length + '</span></button>'].concat(order.map(function (k) {
      return '<button type="button" class="pill" data-cluster="' + esc(k) + '">' + esc(k) + '<span class="n">' + clusterCount[k] + '</span></button>';
    })).join('');
    clusterHost.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-cluster]'); if (!b) return;
      var v = b.getAttribute('data-cluster');
      state.org.cluster = (state.org.cluster === v) ? '' : v;
      state.org.page = 1;
      $all('button', clusterHost).forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-cluster') === state.org.cluster); });
      renderOrgs();
    });
    $('#org-q').addEventListener('input', function (e) { state.org.q = e.target.value; state.org.page = 1; renderOrgs(); });
    $('#org-status').addEventListener('change', function (e) { state.org.status = e.target.value; state.org.page = 1; renderOrgs(); });
    $('#org-sort').addEventListener('change', function (e) { state.org.sort = e.target.value; state.org.page = 1; renderOrgs(); });
    $('#org-more').addEventListener('click', function () { state.org.page++; renderOrgs(); });

    var c = DATA.meta.counts;
    $('#orgs-head-stats').innerHTML = statHtml([
      { n: c.orgsWithWebsite + '/100', l: '공식 홈페이지' },
      { n: c.orgsSnapshot, l: '스냅샷 확보' },
      { n: c.orgKeyLinks, l: '핵심 링크' },
      { n: c.orgWayback, l: 'Wayback 확보' }
    ]);
    renderOrgs();
  }

  function orgStatusPass(o, f) {
    if (f === 'all') return true;
    var good = (o.status === 'ok' || o.status === 'ok_minimal');
    if (f === 'snap') return good;
    if (f === 'fail') return !good && o.status !== 'no_website';
    if (f === 'noweb') return o.status === 'no_website';
    return true;
  }

  function filteredOrgs() {
    var f = state.org, q = f.q.trim().toLowerCase();
    var out = DATA.orgs.orgs.filter(function (o) {
      if (f.cluster && o.cluster !== f.cluster) return false;
      if (!orgStatusPass(o, f.status)) return false;
      if (q && o._s.indexOf(q) === -1) return false;
      return true;
    });
    if (f.sort === 'links') out = out.slice().sort(function (a, b) { return (b._total - a._total) || (a.rank - b.rank); });
    else if (f.sort === 'name') out = out.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'ko'); });
    else out = out.slice().sort(function (a, b) { return a.rank - b.rank; });
    return out;
  }

  function orgRow(o) {
    var st = STATUS_KO[o.status] || STATUS_KO.unknown;
    var counts = {};
    Object.keys(KIND_KO).forEach(function (k) { counts[k] = o._links[k] ? o._links[k].length : 0; });
    var chips = Object.keys(KIND_KO).filter(function (k) { return counts[k] > 0; }).map(function (k) {
      return '<span class="chip plain">' + KIND_KO[k] + ' <b class="mono" style="font-weight:600">' + counts[k] + '</b></span>';
    }).join('');
    var groups = Object.keys(KIND_KO).filter(function (k) { return counts[k] > 0; }).map(function (k) {
      return '<div class="kl-group"><b>' + KIND_KO[k] + ' ' + counts[k] + '</b>' +
        o._links[k].slice(0, 14).map(function (l) {
          return '<a href="' + esc(safeUrl(l.url)) + '" target="_blank" rel="noopener noreferrer">' + esc(l.anchor || l.url) +
            ' <span class="kl-anchor">↗ ' + esc(host(l.url)) + '</span></a>';
        }).join('') + '</div>';
    }).join('');
    var hasDetail = !!(o.desc || groups);
    return '<article class="org-row">' +
      '<div class="org-rank">' + pad2(o.rank) + '</div>' +
      '<div class="org-main">' +
      '<div class="org-head"><h3>' + esc(o.name) + '</h3>' +
      '<span class="tag cluster">' + esc(o.cluster) + '</span>' +
      (o.region ? '<span class="tag">' + esc(o.region) + '</span>' : '') + '</div>' +
      '<div class="org-links">' +
      (o.website ? '<a href="' + esc(safeUrl(o.website)) + '" target="_blank" rel="noopener noreferrer">' + esc(host(o.website)) + ' ↗</a>'
        : '<span class="meta">공식 홈페이지 미확인</span>') +
      '<span class="status ' + st[1] + '">' + st[0] + '</span>' +
      (o.http ? '<span class="meta">HTTP ' + o.http + (o.bytes ? ' · ' + fmtInt(o.bytes) + 'B' : '') + '</span>' : '') +
      (o.fetchedAt ? '<span class="meta">' + esc(fmtDay(o.fetchedAt)) + ' 스냅샷</span>' : '') +
      (o.wayback ? '<a href="' + esc(safeUrl(o.wayback)) + '" target="_blank" rel="noopener noreferrer">Wayback ↗</a>' : '') +
      '</div>' +
      (chips ? '<div class="chips org-chips">' + chips + '</div>' : '') +
      (hasDetail ? '<details class="org-details"><summary>스냅샷·핵심 링크 ' + o._total + '건 보기</summary><div class="org-detail-body">' +
        (o.desc ? '<p class="org-desc">' + esc(o.desc) + '</p>' : '') +
        (groups || '<span class="org-desc">추출된 핵심 링크가 없습니다.</span>') + '</div></details>' : '') +
      '</div></article>';
  }

  function renderOrgs() {
    var f = state.org;
    var list = filteredOrgs();
    var shown = Math.min(list.length, f.page * f.size);
    $('#org-list').innerHTML = shown
      ? list.slice(0, shown).map(orgRow).join('')
      : '<div class="empty">조건에 맞는 단체가 없습니다.</div>';
    $('#org-count').innerHTML = '<b>' + fmtInt(list.length) + '</b>곳 대상 · ' + fmtInt(shown) + '곳 표시 · 전체 ' + DATA.orgs.orgs.length + '곳';
    var more = $('#org-more');
    if (list.length > shown) { more.hidden = false; more.textContent = '더 보기 — ' + fmtInt(list.length - shown) + '곳 남음'; }
    else more.hidden = true;
  }

  /* =============================================================== 03 · BILLS & STANCES */
  function initBills() {
    var bills = DATA.bills.bills, stances = DATA.stances.stances;
    bills.forEach(function (b) {
      b._s = (b.title + ' ' + b.proposer + ' ' + b.committee + ' ' + (b.issues || []).join(' ') + ' ' + (b.tags || []).join(' ')).toLowerCase();
    });
    stances.forEach(function (s) {
      s._s = (s.org + ' ' + s.quote + ' ' + s.subject + ' ' + s.issue + ' ' + s.billRef + ' ' + s.basis).toLowerCase();
    });

    // bill issue select
    var bIssue = {};
    bills.forEach(function (b) { (b.issues || []).forEach(function (i) { bIssue[i] = (bIssue[i] || 0) + 1; }); });
    $('#bill-issue').innerHTML = ['<option value="">전체 쟁점</option>'].concat(Object.keys(bIssue).sort(function (a, b) { return bIssue[b] - bIssue[a]; }).map(function (k) {
      return '<option value="' + esc(k) + '">' + esc(k) + ' (' + bIssue[k] + ')</option>';
    })).join('');

    // stance issue select
    var sIssue = {};
    stances.forEach(function (s) { sIssue[s.issue] = (sIssue[s.issue] || 0) + 1; });
    $('#stance-issue').innerHTML = ['<option value="">전체 쟁점</option>'].concat(Object.keys(sIssue).sort(function (a, b) { return sIssue[b] - sIssue[a]; }).map(function (k) {
      return '<option value="' + esc(k) + '">' + esc(k) + ' (' + sIssue[k] + ')</option>';
    })).join('');

    // stance label pills
    var lCount = {}; stances.forEach(function (s) { lCount[s.label] = (lCount[s.label] || 0) + 1; });
    var lHost = $('#stance-labels');
    lHost.innerHTML = ['<button type="button" class="pill active" data-label="">전체<span class="n">' + stances.length + '</span></button>'].concat(LABEL_ORDER.map(function (k) {
      return '<button type="button" class="pill" data-label="' + k + '">' + LABEL_KO[k] + '<span class="n">' + (lCount[k] || 0) + '</span></button>';
    })).join('');
    lHost.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-label]'); if (!b) return;
      var v = b.getAttribute('data-label');
      state.stance.label = (state.stance.label === v) ? '' : v;
      state.stance.page = 1;
      $all('button', lHost).forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-label') === state.stance.label); });
      renderStances();
    });

    $('#bill-q').addEventListener('input', function (e) { state.bill.q = e.target.value; state.bill.page = 1; renderBills(); });
    $('#bill-stage').addEventListener('change', function (e) { state.bill.stage = e.target.value; state.bill.page = 1; renderBills(); });
    $('#bill-issue').addEventListener('change', function (e) { state.bill.issue = e.target.value; state.bill.page = 1; renderBills(); });
    $('#bill-more').addEventListener('click', function () { state.bill.page++; renderBills(); });

    $('#stance-q').addEventListener('input', function (e) { state.stance.q = e.target.value; state.stance.page = 1; renderStances(); });
    $('#stance-issue').addEventListener('change', function (e) { state.stance.issue = e.target.value; state.stance.page = 1; renderStances(); });
    $('#stance-more').addEventListener('click', function () { state.stance.page++; renderStances(); });

    var c = DATA.meta.counts;
    $('#bills-head-stats').innerHTML = statHtml([
      { n: fmtInt(c.bills), l: '의안' },
      { n: fmtInt(c.stageHistory), l: '단계 이력' },
      { n: fmtInt(c.stances), l: '입장 후보' },
      { n: c.stanceMissing4, l: '4요소 누락' }
    ]);
    $('#bills-sub').textContent = '국회 ' + fmtInt(c.billAssembly) + ' · 입법예고 ' + fmtInt(c.billNotice) + ' · 시드 ' + fmtInt(c.billSeed);
    $('#stances-sub').textContent = '출처·날짜·원문·근거 4요소 누락 ' + c.stanceMissing4;

    renderBills();
    renderStances();
  }

  function stageGroup(stage) {
    if (stage.indexOf('계류') === 0) return '계류';
    if (stage.indexOf('입법예고') === 0) return '입법예고';
    if (stage.indexOf('시드') === 0) return '시드';
    return '통과·처리';
  }

  function billItem(b) {
    var g = stageGroup(b.stage);
    var cls = g === '통과·처리' ? 'done' : (g === '계류' ? 'active' : (g === '입법예고' ? 'notice' : 'recv'));
    var chips = (b.issues || []).map(function (i) { return '<span class="chip issue">' + esc(i) + '</span>'; }).join('');
    var hist = '';
    if (b.hist && b.hist.length > 1) {
      hist = '<details class="bill-hist"><summary>' + b.hist.length + '단계</summary><div class="hist">' +
        b.hist.map(function (h) {
          return '<div class="hist-row"><span class="when">' + esc(fmtDay(h.obs)) + '</span><span>' + esc(h.stage || '') +
            (h.proc && h.proc !== h.stage ? ' · ' + esc(h.proc) : '') + '</span></div>';
        }).join('') + '</div></details>';
    }
    return '<article class="bill-item">' +
      '<div class="bill-top"><span class="stage-pill ' + cls + '">' + esc(b.stage || '단계 미상') + '</span>' + chips + '</div>' +
      '<h4><a href="' + esc(safeUrl(b.url)) + '" target="_blank" rel="noopener noreferrer">' + esc(b.title) + '</a></h4>' +
      '<div class="bill-meta">' +
      (b.date ? '<span class="m"><span class="mono">' + esc(fmtDay(b.date)) + '</span></span>' : '') +
      (b.proposer ? '<span class="m">' + (b.src === 'legislative_notice' ? '소관 ' : '발의 ') + esc(b.proposer) + '</span>' : '') +
      (b.committee ? '<span class="m">' + esc(b.committee) + '</span>' : '') +
      (b.no ? '<span class="m mono">' + esc(b.no) + '</span>' : '') +
      '<span class="m mono">' + esc(SRC_KO[b.src] || b.src) + '</span>' +
      '</div>' + hist + '</article>';
  }

  function filteredBills() {
    var f = state.bill, q = f.q.trim().toLowerCase();
    return DATA.bills.bills.filter(function (b) {
      if (f.stage !== 'all' && stageGroup(b.stage) !== f.stage) return false;
      if (f.issue && (b.issues || []).indexOf(f.issue) === -1) return false;
      if (q && b._s.indexOf(q) === -1) return false;
      return true;
    });
  }

  function renderBills() {
    var f = state.bill;
    var list = filteredBills();
    var shown = Math.min(list.length, f.page * f.size);
    $('#bill-list').innerHTML = shown ? list.slice(0, shown).map(billItem).join('') : '<div class="empty">조건에 맞는 의안이 없습니다.</div>';
    $('#bill-count').innerHTML = '<b>' + fmtInt(list.length) + '</b>건 대상 · ' + fmtInt(shown) + '건 표시 · 전체 ' + fmtInt(DATA.bills.bills.length) + '건';
    var more = $('#bill-more');
    if (list.length > shown) { more.hidden = false; more.textContent = '더 보기 — ' + fmtInt(list.length - shown) + '건 남음'; }
    else more.hidden = true;
  }

  function stanceItem(s) {
    var pill = '<span class="label-pill lp-' + esc(s.label) + '">' + esc(LABEL_KO[s.label] || s.label) + '</span>';
    return '<article class="stance-item">' +
      '<div class="st-top"><span class="st-org">' + esc(s.org) + '</span>' + pill +
      '<span class="chip issue">' + esc(s.issue) + '</span>' +
      (s.billRef ? '<span class="chip tag plain">' + esc(s.billRef) + '</span>' : '') +
      '<span class="st-date">' + esc(fmtDay(s.date)) + '</span></div>' +
      '<p class="st-quote">' + esc(s.quote) + '</p>' +
      '<dl class="st-elems">' +
      '<dt>출처</dt><dd><a href="' + esc(safeUrl(s.url)) + '" target="_blank" rel="noopener noreferrer">' + esc(host(s.url) || '원문') + ' ↗</a></dd>' +
      '<dt>날짜</dt><dd>' + esc(s.date) + '</dd>' +
      '<dt>근거</dt><dd>' + esc(s.basis) + ' <span class="mono" style="color:#928c7f">· 자동추출 ' + esc(s.conf) + ' · 검수 후보</span></dd>' +
      '</dl></article>';
  }

  function filteredStances() {
    var f = state.stance, q = f.q.trim().toLowerCase();
    return DATA.stances.stances.filter(function (s) {
      if (f.label && s.label !== f.label) return false;
      if (f.issue && s.issue !== f.issue) return false;
      if (q && s._s.indexOf(q) === -1) return false;
      return true;
    });
  }

  function renderStances() {
    var f = state.stance;
    var list = filteredStances();
    var shown = Math.min(list.length, f.page * f.size);
    $('#stance-list').innerHTML = shown ? list.slice(0, shown).map(stanceItem).join('') : '<div class="empty">조건에 맞는 입장이 없습니다.</div>';
    $('#stance-count').innerHTML = '<b>' + fmtInt(list.length) + '</b>건 대상 · ' + fmtInt(shown) + '건 표시 · 전체 ' + DATA.stances.stances.length + '건';
    var more = $('#stance-more');
    if (list.length > shown) { more.hidden = false; more.textContent = '더 보기 — ' + fmtInt(list.length - shown) + '건 남음'; }
    else more.hidden = true;
  }

  /* =============================================================== 04 · SHIFTS + MATRIX */
  function initShifts() {
    var shifts = DATA.stances.shifts, stances = DATA.stances.stances;

    // matrix aggregation
    var byIssue = {};
    stances.forEach(function (s) {
      var r = byIssue[s.issue] || (byIssue[s.issue] = { issue: s.issue, total: 0, counts: {}, orgs: {} });
      r.total++; r.counts[s.label] = (r.counts[s.label] || 0) + 1;
      var om = r.orgs[s.label] || (r.orgs[s.label] = {});
      om[s.org] = (om[s.org] || 0) + 1;
    });
    var rows = Object.keys(byIssue).map(function (k) { return byIssue[k]; }).sort(function (a, b) { return b.total - a.total; });
    state._matrix = rows;
    var splitCount = rows.filter(function (r) {
      return ((r.counts.for || 0) + (r.counts.conditional_for || 0)) > 0 && ((r.counts.against || 0) + (r.counts.concern || 0)) > 0;
    }).length;

    var c = DATA.meta.counts;
    $('#shifts-head-stats').innerHTML = statHtml([
      { n: c.shifts, l: '입장 반전' },
      { n: splitCount, l: '찬반 공존 쟁점' },
      { n: c.stances, l: '입장 후보' },
      { n: c.stanceMissing4, l: '4요소 누락' }
    ]);
    $('#shift-stats').innerHTML = [
      { n: shifts.length, l: '감지된 입장 반전 (전·후 출처 확인)' },
      { n: splitCount, l: '찬성·조건부와 우려·반대가 공존하는 쟁점' },
      { n: rows.length, l: '입장이 기록된 쟁점' },
      { n: stances.length, l: '출처·날짜·원문·근거 4요소 입장' }
    ].map(function (it) { return '<div class="ss-item"><b>' + it.n + '</b><span>' + esc(it.l) + '</span></div>'; }).join('');

    $('#shift-cards').innerHTML = shifts.length ? shifts.map(shiftCard).join('') : '<div class="empty">감지된 입장 반전이 없습니다.</div>';

    $('#matrix-legend').innerHTML = LABEL_ORDER.map(function (k) {
      return '<span><i style="background:' + LABEL_COLOR[k] + '"></i>' + LABEL_KO[k] + '</span>';
    }).join('') + '<span style="color:var(--accent)">찬반 공존 = 찬성·조건부와 우려·반대가 같은 쟁점에 공존</span>';

    var mx = $('#issue-matrix');
    mx.innerHTML = rows.map(function (r, idx) {
      var isSplit = ((r.counts.for || 0) + (r.counts.conditional_for || 0)) > 0 && ((r.counts.against || 0) + (r.counts.concern || 0)) > 0;
      var bar = LABEL_ORDER.filter(function (l) { return r.counts[l]; }).map(function (l) {
        var pct = (r.counts[l] / r.total * 100).toFixed(1);
        return '<i style="width:' + pct + '%;background:' + LABEL_COLOR[l] + '" title="' + LABEL_KO[l] + ' ' + r.counts[l] + '"></i>';
      }).join('');
      var detail = LABEL_ORDER.filter(function (l) { return r.counts[l]; }).map(function (l) {
        var orgs = Object.keys(r.orgs[l]).sort(function (a, b) { return r.orgs[l][b] - r.orgs[l][a]; });
        return '<div class="mx-group"><span class="label-pill lp-' + l + ' mx-label">' + LABEL_KO[l] + ' ' + r.counts[l] + '</span>' +
          '<span class="mx-orgs">' + orgs.map(function (o) { return esc(o) + (r.orgs[l][o] > 1 ? ' <span class="mono" style="font-size:10px;color:#928c7f">×' + r.orgs[l][o] + '</span>' : ''); }).join(' · ') + '</span></div>';
      }).join('');
      return '<div class="matrix-row" data-idx="' + idx + '">' +
        '<button type="button" class="matrix-btn" aria-expanded="false">' +
        '<span class="matrix-name">' + esc(r.issue) + (isSplit ? '<span class="split-flag">분화</span>' : '') + '</span>' +
        '<span class="matrix-bar">' + bar + '</span>' +
        '<span class="matrix-total">' + r.total + '</span></button>' +
        '<div class="matrix-detail">' + detail + '</div></div>';
    }).join('');
    mx.addEventListener('click', function (e) {
      var btn = e.target.closest('.matrix-btn'); if (!btn) return;
      var row = btn.closest('.matrix-row');
      var open = row.classList.toggle('open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  function shiftCard(sh) {
    return '<article class="shift-card">' +
      '<div class="shift-head"><span class="shift-org">' + esc(sh.org) + '</span>' +
      '<span class="shift-meta"><span class="chip issue">' + esc(sh.issue) + '</span><span class="shift-days">' + sh.days + '일</span></span></div>' +
      '<div class="shift-flow">' +
      '<div class="shift-side from"><div class="shift-side-top"><span class="label-pill lp-' + esc(sh.from.label) + '">' + esc(LABEL_KO[sh.from.label] || sh.from.label) + '</span>' +
      '<span class="shift-date">' + esc(fmtDay(sh.from.date)) + '</span></div>' +
      '<p class="shift-quote">' + esc(sh.from.quote || '원문 인용 없음') + '</p>' +
      '<a class="shift-src" href="' + esc(safeUrl(sh.from.url)) + '" target="_blank" rel="noopener noreferrer">' + esc(host(sh.from.url) || '출처') + ' ↗</a></div>' +
      '<div class="shift-arrow" aria-hidden="true">→</div>' +
      '<div class="shift-side to"><div class="shift-side-top"><span class="label-pill lp-' + esc(sh.to.label) + '">' + esc(LABEL_KO[sh.to.label] || sh.to.label) + '</span>' +
      '<span class="shift-date">' + esc(fmtDay(sh.to.date)) + '</span></div>' +
      '<p class="shift-quote">' + esc(sh.to.quote || '원문 인용 없음') + '</p>' +
      '<a class="shift-src" href="' + esc(safeUrl(sh.to.url)) + '" target="_blank" rel="noopener noreferrer">' + esc(host(sh.to.url) || '출처') + ' ↗</a></div>' +
      '</div></article>';
  }

  /* =============================================================== 05 · COMPANIES */
  function initCompanies() {
    var comps = DATA.companies.companies;
    comps.forEach(function (c) {
      c._s = (c.name + ' ' + (c.issues || []).join(' ') + ' ' + (c.orgs || []).join(' ')).toLowerCase();
      c._arts = (c.arts || []).map(function (i) { return NEWS_BY_ID.get(i); }).filter(Boolean).sort(function (a, b) { return (b._ts || Date.parse(b.ts)) - (a._ts || Date.parse(a.ts)); });
    });
    var issueCount = {};
    comps.forEach(function (c) { (c.issues || []).forEach(function (i) { issueCount[i] = (issueCount[i] || 0) + 1; }); });
    $('#comp-issue').innerHTML = ['<option value="">전체 쟁점</option>'].concat(Object.keys(issueCount).sort(function (a, b) { return issueCount[b] - issueCount[a]; }).map(function (k) {
      return '<option value="' + esc(k) + '">' + esc(k) + ' (' + issueCount[k] + ')</option>';
    })).join('');
    $('#comp-q').addEventListener('input', function (e) { state.comp.q = e.target.value; state.comp.page = 1; renderCompanies(); });
    $('#comp-issue').addEventListener('change', function (e) { state.comp.issue = e.target.value; state.comp.page = 1; renderCompanies(); });
    $('#comp-tier').addEventListener('change', function (e) { state.comp.tier = e.target.value; state.comp.page = 1; renderCompanies(); });
    $('#comp-sort').addEventListener('change', function (e) { state.comp.sort = e.target.value; state.comp.page = 1; renderCompanies(); });
    $('#comp-more').addEventListener('click', function () { state.comp.page++; renderCompanies(); });

    var c = DATA.meta.counts;
    $('#comp-head-stats').innerHTML = statHtml([
      { n: c.companies + '곳', l: '매칭 기업' },
      { n: c.companyLinks, l: '기사 매칭 링크' },
      { n: fmtInt(c.entityDictionary), l: '기업 역색인 사전' },
      { n: DATA.meta.latestRun.newPassed + '건', l: '이번 회차 신규 통과' }
    ]);
    renderCompanies();
  }

  function filteredCompanies() {
    var f = state.comp, q = f.q.trim().toLowerCase();
    var out = DATA.companies.companies.filter(function (c) {
      if (f.issue && (c.issues || []).indexOf(f.issue) === -1) return false;
      if (f.tier !== 'all' && c.tier !== f.tier) return false;
      if (q && c._s.indexOf(q) === -1) return false;
      return true;
    });
    if (f.sort === 'name') out.sort(function (a, b) { return a.name.localeCompare(b.name, 'ko'); });
    else out.sort(function (a, b) { return (b.n - a.n) || a.name.localeCompare(b.name, 'ko'); });
    return out;
  }

  function companyCard(c) {
    var issueChips = (c.issues || []).map(function (i) { return '<span class="chip issue">' + esc(i) + '</span>'; }).join('');
    var orgChips = (c.orgs || []).map(function (o) { return '<button type="button" class="chip org" data-org="' + esc(o) + '">' + esc(o) + '</button>'; }).join('');
    var arts = c._arts.map(function (a) {
      return '<div class="comp-art"><a href="' + esc(safeUrl(a.url)) + '" target="_blank" rel="noopener noreferrer">' + esc(a.t) + '</a>' +
        '<span class="ca-meta">' + esc(fmtTs(a.ts)) + ' · ' + esc(a.u) + '</span></div>';
    }).join('');
    return '<article class="comp-card">' +
      '<div class="comp-head"><span class="comp-name">' + esc(c.name) + '</span><span class="tier">' + (c.tier === 'listed' ? '상장' : '비상장') + '</span></div>' +
      '<div class="comp-stats"><span class="comp-count">' + c.n + '<small>건 매칭</small></span>' +
      (c.high ? '<span class="comp-high">HIGH ' + c.high + '</span>' : '') + '</div>' +
      '<div class="chips">' + issueChips + orgChips + '</div>' +
      (arts ? '<details class="comp-details"><summary>' + c.n + '건</summary><div class="comp-arts">' + arts + '</div></details>' : '') +
      '</article>';
  }

  function renderCompanies() {
    var f = state.comp;
    var list = filteredCompanies();
    var shown = Math.min(list.length, f.page * f.size);
    $('#company-grid').innerHTML = shown ? list.slice(0, shown).map(companyCard).join('') : '<div class="empty">조건에 맞는 기업이 없습니다.</div>';
    $('#comp-count').innerHTML = '<b>' + fmtInt(list.length) + '</b>곳 대상 · ' + fmtInt(shown) + '곳 표시 · 전체 ' + DATA.companies.companies.length + '곳';
    var more = $('#comp-more');
    if (list.length > shown) { more.hidden = false; more.textContent = '더 보기 — ' + fmtInt(list.length - shown) + '곳 남음'; }
    else more.hidden = true;
  }

  document.addEventListener('click', function (e) {
    var org = e.target.closest('#company-grid [data-org]');
    if (org) { e.preventDefault(); openOrg(org.getAttribute('data-org')); }
  });

  /* =============================================================== 06 · GRAPH */
  var G_TYPE_ORDER = { bill: 0, company: 1, org: 2, issue: 3 };
  var G = {
    inited: false, needsFit: true, userMoved: false, canvas: null, ctx: null, wrap: null, w: 0, h: 0, dpr: 1,
    nodes: [], links: [], byId: new Map(), neighbors: new Map(),
    active: [], activeLinks: [],
    alpha: 0, raf: 0, view: { x: 0, y: 0, k: 1 },
    selected: null, hover: null, dragNode: null, dragMoved: 0, pan: null, lastClient: null, drawOrder: [],
    layer: { org: true, company: true, bill: false },
    seed: 20261224
  };

  function gRand() {
    G.seed |= 0; G.seed = (G.seed + 0x6D2B79F5) | 0;
    var t = Math.imul(G.seed ^ (G.seed >>> 15), 1 | G.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function initGraphDOM() {
    G.canvas = $('#graph-canvas'); G.ctx = G.canvas.getContext('2d'); G.wrap = $('#graph-canvas-wrap');
    var dl = $('#graph-datalist');
    if (dl) {
      dl.innerHTML = DATA.graph.nodes.map(function (n) {
        return '<option value="' + esc(n.l) + '">' + TYPE_KO[n.t] + '</option>';
      }).join('');
    }
    $('#graph-head-stats').innerHTML = statHtml([
      { n: DATA.graph.nodes.length, l: '노드' },
      { n: DATA.graph.links.length, l: '연결(엣지)' },
      { n: DATA.graph.nodes.filter(function (n) { return n.t === 'org'; }).length, l: '단체' },
      { n: DATA.graph.nodes.filter(function (n) { return n.t === 'company'; }).length, l: '기업' }
    ]);
    $('#gl-org').addEventListener('change', function (e) { G.layer.org = e.target.checked; applyGraphFilters(); });
    $('#gl-company').addEventListener('change', function (e) { G.layer.company = e.target.checked; applyGraphFilters(); });
    $('#gl-bill').addEventListener('change', function (e) { G.layer.bill = e.target.checked; applyGraphFilters(); });
    $('#graph-reset').addEventListener('click', function () {
      G.selected = null; G.hover = null; G.userMoved = false;
      renderGraphDetail(null);
      G.needsFit = true; G.alpha = 1; startGraphSim();
    });
    $('#graph-zoom-in').addEventListener('click', function () { G.userMoved = true; zoomGraph(1.25, G.w / 2, G.h / 2); });
    $('#graph-zoom-out').addEventListener('click', function () { G.userMoved = true; zoomGraph(0.8, G.w / 2, G.h / 2); });
    var gs = $('#graph-search');
    gs.addEventListener('change', function () {
      var v = gs.value.trim(); if (!v) return;
      var hit = null, i;
      for (i = 0; i < G.nodes.length; i++) { if (G.nodes[i].l === v) { hit = G.nodes[i]; break; } }
      if (!hit) { for (i = 0; i < G.nodes.length; i++) { if (G.nodes[i].l.indexOf(v) !== -1) { hit = G.nodes[i]; break; } } }
      if (!hit) return;
      if (hit.t !== 'issue' && !G.layer[hit.t]) {
        G.layer[hit.t] = true;
        var cb = document.getElementById(hit.t === 'org' ? 'gl-org' : (hit.t === 'company' ? 'gl-company' : 'gl-bill'));
        if (cb) cb.checked = true;
        applyGraphFilters();
      }
      G.selected = hit.id;
      centerOnNode(hit);
      renderGraphDetail(hit);
      drawGraph();
      gs.value = '';
    });
    window.addEventListener('resize', function () {
      if (!G.inited) return;
      resizeGraph();
      if (!G.userMoved) { fitGraph(); }
      drawGraph();
    });
  }

  function initGraph() {
    if (G.inited) return;
    G.inited = true;
    var raw = DATA.graph.nodes;
    var counts = { issue: 0, org: 0, company: 0, bill: 0 };
    raw.forEach(function (n) { counts[n.t]++; });
    var idx = { issue: 0, org: 0, company: 0, bill: 0 };
    var rings = { issue: 0, org: 200, company: 310, bill: 430 };
    G.nodes = raw.map(function (n) {
      var i = idx[n.t]++;
      var ang = (i / Math.max(1, counts[n.t])) * Math.PI * 2 + (n.t === 'issue' ? 0 : gRand() * 0.6);
      var rad = rings[n.t] ? rings[n.t] * (0.7 + gRand() * 0.55) : 150 + gRand() * 70;
      return { id: n.id, t: n.t, l: n.l, m: n.m || {}, x: Math.cos(ang) * rad, y: Math.sin(ang) * rad, vx: 0, vy: 0, r: 4, deg: 0 };
    });
    G.byId = new Map();
    G.nodes.forEach(function (n) { G.byId.set(n.id, n); });
    G.links = DATA.graph.links.map(function (l) {
      return { s: l.s, t: l.t, w: l.w || 1, k: l.k, _a: G.byId.get(l.s), _b: G.byId.get(l.t) };
    }).filter(function (l) { return l._a && l._b; });

    resizeGraph();
    G.view = { x: G.w / 2, y: G.h / 2, k: 1 };

    // pointer events
    var cv = G.canvas;
    cv.addEventListener('pointerdown', function (e) {
      cv.setPointerCapture(e.pointerId);
      var p = toWorld(e.clientX, e.clientY);
      var hit = hitTest(p.x, p.y);
      G.dragMoved = 0; G.lastClient = { x: e.clientX, y: e.clientY };
      G.userMoved = true;
      if (hit) { G.dragNode = hit; hit.vx = 0; hit.vy = 0; }
      else { G.pan = { x: e.clientX, y: e.clientY, vx: G.view.x, vy: G.view.y }; }
      cv.classList.add('grabbing');
    });
    cv.addEventListener('pointermove', function (e) {
      if (G.dragNode) {
        var dx = (e.clientX - G.lastClient.x) / G.view.k;
        var dy = (e.clientY - G.lastClient.y) / G.view.k;
        G.dragNode.x += dx; G.dragNode.y += dy;
        G.dragNode.vx = 0; G.dragNode.vy = 0;
        G.dragMoved += Math.abs(dx) + Math.abs(dy);
        G.lastClient = { x: e.clientX, y: e.clientY };
        G.alpha = Math.max(G.alpha, 0.25);
        startGraphSim();
        return;
      }
      if (G.pan) {
        G.view.x = G.pan.vx + (e.clientX - G.pan.x);
        G.view.y = G.pan.vy + (e.clientY - G.pan.y);
        drawGraph();
        return;
      }
      var p = toWorld(e.clientX, e.clientY);
      var hit = hitTest(p.x, p.y);
      var id = hit ? hit.id : null;
      if (id !== (G.hover ? G.hover.id : null)) {
        G.hover = hit;
        cv.classList.toggle('pointer', !!hit);
        drawGraph();
      }
    });
    function endPointer(e) {
      cv.classList.remove('grabbing');
      if (G.dragNode) {
        var wasClick = G.dragMoved < 4;
        var node = G.dragNode;
        G.dragNode = null;
        if (wasClick) selectNode(node.id, false);
        G.alpha = Math.max(G.alpha, 0.15);
        startGraphSim();
      }
      G.pan = null;
    }
    cv.addEventListener('pointerup', endPointer);
    cv.addEventListener('pointercancel', endPointer);
    cv.addEventListener('pointerleave', function () { if (G.hover && !G.dragNode) { G.hover = null; drawGraph(); } });
    cv.addEventListener('wheel', function (e) {
      e.preventDefault();
      G.userMoved = true;
      var rect = cv.getBoundingClientRect();
      var factor = Math.exp(-e.deltaY * 0.0012);
      zoomGraph(factor, e.clientX - rect.left, e.clientY - rect.top);
    }, { passive: false });

    $('#graph-detail').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-node]');
      if (b) { selectNode(b.getAttribute('data-node'), true); }
    });

    applyGraphFilters();
  }

  function resizeGraph() {
    if (!G.canvas) return;
    var rect = G.wrap.getBoundingClientRect();
    G.w = Math.max(300, Math.round(rect.width));
    G.h = Math.max(300, Math.round(rect.height));
    G.dpr = Math.min(2, window.devicePixelRatio || 1);
    G.canvas.width = Math.round(G.w * G.dpr);
    G.canvas.height = Math.round(G.h * G.dpr);
  }

  function applyGraphFilters() {
    if (!G.inited) return;
    var active = G.nodes.filter(function (n) { return n.t === 'issue' || G.layer[n.t]; });
    var activeSet = new Set(active.map(function (n) { return n.id; }));
    var links = G.links.filter(function (l) { return activeSet.has(l.s) && activeSet.has(l.t); });

    var deg = new Map();
    links.forEach(function (l) {
      deg.set(l.s, (deg.get(l.s) || 0) + 1);
      deg.set(l.t, (deg.get(l.t) || 0) + 1);
      l._rest = LINK_REST[l.k] || 95;
    });
    active.forEach(function (n) {
      n.deg = deg.get(n.id) || 0;
      if (n.t === 'issue') n.r = 12 + Math.min(13, Math.sqrt(n.deg) * 2.1);
      else if (n.t === 'org') n.r = 4.5 + Math.min(9, Math.sqrt(n.deg) * 1.7);
      else if (n.t === 'company') n.r = 4 + Math.min(8, Math.sqrt(n.deg) * 1.5);
      else n.r = 3 + Math.min(3.5, Math.sqrt(n.deg) * 0.9);
    });

    var neigh = new Map();
    active.forEach(function (n) { neigh.set(n.id, new Map()); });
    links.forEach(function (l) {
      var a = neigh.get(l.s), b = neigh.get(l.t);
      a.set(l.t, (a.get(l.t) || 0) + l.w);
      b.set(l.s, (b.get(l.s) || 0) + l.w);
    });

    G.active = active; G.activeLinks = links; G.neighbors = neigh;
    G.drawOrder = active.slice().sort(function (a, b) { return (G_TYPE_ORDER[a.t] || 0) - (G_TYPE_ORDER[b.t] || 0); });
    if (G.selected && !activeSet.has(G.selected)) { G.selected = null; renderGraphDetail(null); }
    if (!G.userMoved) G.needsFit = true;
    G.alpha = 1;
    startGraphSim();
  }

  function startGraphSim() {
    if (!G.raf) { G.simStart = performance.now(); G.raf = requestAnimationFrame(graphTick); }
  }

  function graphTick() {
    G.raf = 0;
    if (!G.active.length) return;
    G.alpha *= 0.982;
    if (performance.now() - (G.simStart || 0) > 6000) G.alpha = Math.min(G.alpha, 0.015);
    var alpha = G.alpha, N = G.active.length, i, j;
    for (i = 0; i < N; i++) { G.active[i].fx = 0; G.active[i].fy = 0; }
    var kRep = 2600 * alpha;
    for (i = 0; i < N; i++) {
      var a = G.active[i];
      for (j = i + 1; j < N; j++) {
        var b = G.active[j];
        var dx = b.x - a.x, dy = b.y - a.y;
        var d2 = dx * dx + dy * dy;
        if (d2 > 360000) continue;
        if (d2 < 0.05) { dx = gRand() - 0.5; dy = gRand() - 0.5; d2 = 0.05; }
        var d = Math.sqrt(d2);
        var f = kRep * (1 + (a.r + b.r) * 0.05) / d2;
        if (f > 6) f = 6;
        // collision / label spacing: issue nodes keep larger separation
        var minD = a.r + b.r + 5 + ((a.t === 'issue' && b.t === 'issue') ? 76 : ((a.t === 'issue' || b.t === 'issue') ? 16 : 0));
        if (d < minD) f += (minD - d) * 0.32 * alpha;
        var fx = dx / d * f, fy = dy / d * f;
        a.fx -= fx; a.fy -= fy; b.fx += fx; b.fy += fy;
      }
    }
    for (i = 0; i < G.activeLinks.length; i++) {
      var l = G.activeLinks[i], na = l._a, nb = l._b;
      var lx = nb.x - na.x, ly = nb.y - na.y;
      var ld = Math.sqrt(lx * lx + ly * ly) || 0.01;
      var w = 1 + Math.min(3, Math.log2(1 + l.w)) * 0.22;
      var lf = (ld - l._rest) * 0.0065 * alpha * w;
      var lfx = lx / ld * lf, lfy = ly / ld * lf;
      na.fx += lfx; na.fy += lfy; nb.fx -= lfx; nb.fy -= lfy;
    }
    for (i = 0; i < N; i++) {
      var n = G.active[i];
      var g = 0.0011 * alpha * (n.t === 'issue' ? 1.6 : 1);
      n.fx -= n.x * g; n.fy -= n.y * g;
      n.vx = (n.vx + n.fx) * 0.86;
      n.vy = (n.vy + n.fy) * 0.86;
      if (G.dragNode !== n) { n.x += n.vx; n.y += n.vy; }
    }
    if (G.alpha <= 0.02 && !G.dragNode && G.needsFit && !G.userMoved) {
      G.needsFit = false;
      fitGraph();
    }
    drawGraph();
    if (G.alpha > 0.02 || G.dragNode) G.raf = requestAnimationFrame(graphTick);
    else G.alpha = 0;
  }

  function fitGraph() {
    if (!G.active.length) return;
    var pad = G.w < 520 ? 26 : 44;
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (var i = 0; i < G.active.length; i++) {
      var n = G.active[i];
      minX = Math.min(minX, n.x - n.r - 14); maxX = Math.max(maxX, n.x + n.r + 24);
      minY = Math.min(minY, n.y - n.r - 14); maxY = Math.max(maxY, n.y + n.r + 20);
    }
    var bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY);
    var k = Math.min((G.w - pad * 2) / bw, (G.h - pad * 2) / bh);
    k = Math.max(G.w < 520 ? 0.6 : 0.72, Math.min(1.2, k));
    var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    G.view.k = k;
    G.view.x = G.w / 2 - cx * k;
    G.view.y = G.h / 2 - cy * k;
  }

  function drawGraph() {
    if (!G.ctx) return;
    var ctx = G.ctx, dpr = G.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, G.w, G.h);
    ctx.save();
    ctx.translate(G.view.x, G.view.y);
    ctx.scale(G.view.k, G.view.k);
    var focus = G.selected || (G.hover ? G.hover.id : null);
    var focusNeigh = focus ? G.neighbors.get(focus) : null;
    var k = G.view.k, i;

    // links
    for (i = 0; i < G.activeLinks.length; i++) {
      var l = G.activeLinks[i];
      var on = focus ? (l.s === focus || l.t === focus) : false;
      var rgb = LINK_RGB[l.k] || '120,114,102';
      var alpha = focus ? (on ? 0.85 : 0.055) : (l.k === 'org-company' ? 0.28 : 0.3);
      var width = (on ? 1.4 + Math.min(2.2, Math.log2(1 + l.w) * 0.5) : 0.65 + Math.min(1.2, Math.log2(1 + l.w) * 0.25)) / Math.min(1.6, Math.max(0.8, k));
      ctx.beginPath();
      ctx.moveTo(l._a.x, l._a.y);
      ctx.lineTo(l._b.x, l._b.y);
      ctx.strokeStyle = 'rgba(' + rgb + ',' + alpha + ')';
      ctx.lineWidth = width;
      ctx.stroke();
    }

    // nodes
    var order = G.drawOrder || G.active;
    for (i = 0; i < order.length; i++) {
      var n = order[i];
      var dim = focus && n.id !== focus && !(focusNeigh && focusNeigh.has(n.id));
      ctx.globalAlpha = dim ? 0.16 : 1;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = TYPE_COLOR[n.t] || '#111';
      ctx.fill();
      if (n.id === G.selected) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 3 / k, 0, Math.PI * 2);
        ctx.strokeStyle = '#111315';
        ctx.lineWidth = 1.6 / k;
        ctx.stroke();
      } else if (G.hover && n.id === G.hover.id) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 2.5 / k, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(17,19,21,0.55)';
        ctx.lineWidth = 1.2 / k;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // labels
    var fs = 11 / k;
    ctx.textBaseline = 'middle';
    for (i = 0; i < order.length; i++) {
      var nn = order[i];
      var isFocus = focus && nn.id === focus;
      var isNeigh = focusNeigh && focusNeigh.has(nn.id);
      var show;
      if (nn.t === 'issue') show = true;
      else if (nn.t === 'bill') show = isFocus || (G.hover && G.hover.id === nn.id) || k >= 1.45 || (isNeigh && k >= 1.0);
      else show = isFocus || (G.hover && G.hover.id === nn.id) || (isNeigh && (nn.t === 'org' ? nn.deg >= 4 : nn.deg >= 4)) || k >= 1.12 || nn.deg >= 13;
      if (!show) continue;
      if (focus && !isFocus && !isNeigh) continue;
      var label = nn.l;
      if (nn.t === 'bill' && label.length > 20) label = label.slice(0, 19) + '…';
      ctx.font = (nn.t === 'issue' ? '700 ' : '600 ') + (nn.t === 'issue' ? fs * 1.02 : fs) + 'px "Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
      if (nn.t === 'issue') {
        ctx.textAlign = 'center';
        var ty = nn.y + nn.r + fs * 0.95;
        ctx.lineWidth = 3 / k; ctx.strokeStyle = 'rgba(251,249,243,0.92)';
        ctx.strokeText(label, nn.x, ty);
        ctx.fillStyle = '#111315';
        ctx.fillText(label, nn.x, ty);
      } else {
        ctx.textAlign = 'left';
        var tx = nn.x + nn.r + 4 / k, ly = nn.y + 0.5 / k;
        ctx.lineWidth = 3 / k; ctx.strokeStyle = 'rgba(251,249,243,0.92)';
        ctx.strokeText(label, tx, ly);
        ctx.fillStyle = isFocus ? '#111315' : (nn.t === 'org' ? '#7A2A17' : (nn.t === 'company' ? '#1E4E8C' : '#4E5836'));
        ctx.fillText(label, tx, ly);
      }
    }
    ctx.restore();
  }

  function toWorld(cx, cy) {
    var rect = G.canvas.getBoundingClientRect();
    return { x: (cx - rect.left - G.view.x) / G.view.k, y: (cy - rect.top - G.view.y) / G.view.k };
  }

  function hitTest(wx, wy) {
    var best = null, bestD = Infinity;
    for (var i = 0; i < G.active.length; i++) {
      var n = G.active[i];
      var dx = wx - n.x, dy = wy - n.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      var reach = n.r + 5 / G.view.k;
      if (d <= Math.max(reach, 9 / G.view.k) && d < bestD) { best = n; bestD = d; }
    }
    return best;
  }

  function zoomGraph(factor, px, py) {
    var k0 = G.view.k;
    var k1 = Math.max(0.4, Math.min(4.5, k0 * factor));
    if (k1 === k0) return;
    var wx = (px - G.view.x) / k0, wy = (py - G.view.y) / k0;
    G.view.k = k1;
    G.view.x = px - wx * k1;
    G.view.y = py - wy * k1;
    drawGraph();
  }

  function centerOnNode(n) {
    G.userMoved = true;
    G.view.k = Math.max(G.view.k, 1.05);
    G.view.x = G.w / 2 - n.x * G.view.k;
    G.view.y = G.h / 2 - n.y * G.view.k;
    drawGraph();
  }

  function selectNode(id, center) {
    var n = G.byId.get(id);
    if (!n) return;
    G.selected = id;
    renderGraphDetail(n);
    if (center) centerOnNode(n);
    drawGraph();
  }

  function renderGraphDetail(n) {
    var detailEl = $('#graph-detail');
    if (!n) {
      detailEl.innerHTML = '<div class="gd-empty">노드를 클릭하면 여기에 정보와 연결이 표시됩니다.<br><br>굵은 원일수록 연결이 많은 쟁점, 오렌지는 단체, 파랑은 기업, 올리브는 의안입니다.</div>';
      return;
    }
    var m = n.m || {};
    var html = '<div class="gd-type" style="color:' + (TYPE_COLOR[n.t] || '#C43D22') + '">' + TYPE_KO[n.t] + '</div>';
    html += '<div class="gd-title">' + esc(n.l) + '</div>';

    html += '<dl class="gd-meta">';
    if (n.t === 'issue') {
      html += '<dt>규제 뉴스</dt><dd>' + fmtInt(m.news || 0) + '건</dd>' +
        '<dt>입장 후보</dt><dd>' + fmtInt(m.stance || 0) + '건</dd>' +
        '<dt>의안 태그</dt><dd>' + fmtInt(m.bill || 0) + '건</dd>' +
        '<dt>입장 단체</dt><dd>' + fmtInt(m.orgs || 0) + '곳</dd>';
    } else if (n.t === 'org') {
      html += '<dt>입장 후보</dt><dd>' + fmtInt(m.stanceN || 0) + '건</dd>' +
        '<dt>뉴스 언급</dt><dd>' + fmtInt(m.mentionN || 0) + '건</dd>';
      if (m.top100) html += '<dt>단체 100곳</dt><dd>' + m.rank + '위</dd>';
      if (m.website) html += '<dt>공식 홈페이지</dt><dd><a href="' + esc(safeUrl(m.website)) + '" target="_blank" rel="noopener noreferrer">' + esc(host(m.website)) + ' ↗</a></dd>';
    } else if (n.t === 'company') {
      html += '<dt>구분</dt><dd>' + (m.tier === 'listed' ? '상장사' : '비상장사') + '</dd>' +
        '<dt>매칭 기사</dt><dd>' + fmtInt(m.n || 0) + '건</dd>';
    } else if (n.t === 'bill') {
      html += '<dt>단계</dt><dd>' + esc(m.stage || '') + '</dd>' +
        '<dt>제안일</dt><dd>' + esc(fmtDay(m.date)) + '</dd>' +
        (m.committee ? '<dt>상임위</dt><dd>' + esc(m.committee) + '</dd>' : '') +
        (m.proposer ? '<dt>제안·발의</dt><dd>' + esc(m.proposer) + '</dd>' : '') +
        '<dt>원문</dt><dd><a href="' + esc(safeUrl(m.url)) + '" target="_blank" rel="noopener noreferrer">국회 의안정보 ↗</a></dd>';
    }
    html += '</dl>';

    if (n.t === 'issue' && m.labels) {
      html += '<div class="gd-labels">' + LABEL_ORDER.filter(function (l) { return m.labels[l]; }).map(function (l) {
        return '<span class="label-pill lp-' + l + '">' + LABEL_KO[l] + ' ' + m.labels[l] + '</span>';
      }).join('') + '</div>';
    }
    if (n.t === 'org' && m.labels) {
      html += '<div class="gd-labels">' + LABEL_ORDER.filter(function (l) { return m.labels[l]; }).map(function (l) {
        return '<span class="label-pill lp-' + l + '">' + LABEL_KO[l] + ' ' + m.labels[l] + '</span>';
      }).join('') + '</div>';
    }

    var neigh = G.neighbors.get(n.id) || new Map();
    var arr = [];
    neigh.forEach(function (w, id) { var o = G.byId.get(id); if (o) arr.push({ n: o, w: w }); });
    arr.sort(function (a, b) { return b.w - a.w || a.n.l.localeCompare(b.n.l, 'ko'); });

    // group by type
    ['issue', 'company', 'org', 'bill'].forEach(function (t) {
      var sub = arr.filter(function (x) { return x.n.t === t; });
      if (!sub.length) return;
      if (t === 'bill' && sub.length > 14) sub = sub.slice(0, 14);
      else if (sub.length > 18) sub = sub.slice(0, 18);
      html += '<div class="gd-sec">' + (t === 'bill' ? '최근 의안 ' : '연결된 ' + TYPE_KO[t] + ' ') + sub.length + (t === 'bill' ? '건' : '') + '</div><div class="gd-neigh">' +
        sub.map(function (x) {
          return '<button type="button" data-node="' + esc(x.n.id) + '"><span><i class="gd-dot" style="background:' + (TYPE_COLOR[x.n.t] || '#999') + '"></i>' + esc(x.n.l) + '</span><span class="w">' + x.w + '</span></button>';
        }).join('') + '</div>';
    });

    if (n.t === 'org') html += '<a class="gd-link-btn" href="#orgs" data-jump-org="' + esc(n.l) + '">단체 아카이브에서 보기 →</a>';
    if (n.t === 'company') html += '<a class="gd-link-btn" href="#companies" data-jump-comp="' + esc(n.l) + '">기업 네트워크에서 보기 →</a>';

    detailEl.innerHTML = html;
    // jump links
    $all('[data-jump-org]', detailEl).forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); openOrg(a.getAttribute('data-jump-org')); }); });
    $all('[data-jump-comp]', detailEl).forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); openCompany(a.getAttribute('data-jump-comp')); }); });
  }

})();
