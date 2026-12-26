/* ==========================================================================
   판세 PANSE — public regulatory data snapshot (vanilla JS, zero dependencies)
   ========================================================================== */
(function () {
  'use strict';

  var VIEWS = ['brief', 'entity', 'radar', 'quad', 'orgs', 'bills', 'shifts', 'companies', 'graph', 'insights', 'assembly', 'people', 'research', 'workspace', 'bgov', 'cross', 'profile'];
  var AXIS_OF = { brief: 'brief', radar: 'brief', quad: 'quad', graph: 'quad', research: 'quad', bills: 'bills', assembly: 'bills', shifts: 'stance', orgs: 'player', companies: 'player', people: 'player', cross: 'player', workspace: 'work', insights: 'work', bgov: 'work' };
  var LABEL_KO = { for: '찬성', conditional_for: '조건부 찬성', concern: '우려', against: '반대', neutral: '중립' };
  var LABEL_ORDER = ['for', 'conditional_for', 'concern', 'against', 'neutral'];
  var LABEL_COLOR = { for: '#06A04B', conditional_for: '#8C7BF7', concern: '#D9F870', against: '#111111', neutral: '#A9A9A2' };
  // 1층 입장 원장 라벨(파이프라인 5종 + 단체 DB 2종)
  var LEDGER_LABEL = { for: '찬성', conditional_for: '조건부 찬성', concern: '우려·수정요구', against: '반대', neutral: '중립', propose: '건의', monitor: '모니터링·동향' };
  var LEDGER_ORDER = ['for', 'conditional_for', 'concern', 'against', 'neutral', 'propose', 'monitor'];
  var LEDGER_COLOR = { for: '#06A04B', conditional_for: '#8C7BF7', concern: '#D9F870', against: '#111111', neutral: '#A9A9A2', propose: '#4F3DC8', monitor: '#D8D8D2' };
  var STANCE_MAP = { '찬성': 'for', '반대': 'against', '수정요구': 'concern', '건의': 'propose', '모니터링': 'monitor', '동향': 'monitor' };
  var TAB_DATA = { brief: ['meta', 'news'], radar: [], quad: [], orgs: ['orgs', 'orgnet-index'], bills: ['bills', 'stances'], shifts: ['stances', 'org-issues'], companies: ['companies', 'portfolio'], graph: [], insights: ['insights'], assembly: [], people: [], research: [], workspace: [], cross: [], profile: [] };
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
  var TYPE_COLOR = { issue: '#111111', org: '#8C7BF7', company: '#06A04B', bill: '#057A39' };
  var LINK_RGB = { 'org-issue': '156,84,71', 'company-issue': '79,109,133', 'org-company': '124,122,116', 'bill-issue': '79,111,98' };
  var LINK_REST = { 'org-issue': 165, 'company-issue': 132, 'org-company': 108, 'bill-issue': 100 };

  var DATA = {};
  var NEWS_BY_ID = new Map();
  var LOADING = {};
  var INITED = {};

  var state = {
    view: 'radar',
    news: { q: '', urg: 'HM', issue: '', evt: '', window: 'all', sort: 'date', page: 1, size: 40 },
    org: { q: '', cluster: '', scope: 'all', verif: 'all', sort: 'rank', page: 1, size: 30, netOnly: false },
    bill: { q: '', stage: 'all', issue: '', page: 1, size: 30 },
    stance: { q: '', label: '', issue: '', page: 1, size: 30 },
    ledger: { q: '', src: 'all', label: '', sort: 'date', page: 1, size: 30 },
    comp: { q: '', scope: 'all', sort: 'orgs', page: 1, size: 24 }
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
    return items.map(function (it) {
      var n = it.m
        ? '<button type="button" class="vstat-num metric-num" data-metric="' + esc(it.m) + '" data-value="' + esc(it.n) + '" title="지표 설명 보기">' + esc(it.n) + '</button>'
        : '<b>' + esc(it.n) + '</b>';
      return '<div class="vstat">' + n + '<span>' + esc(it.l) + '</span></div>';
    }).join('');
  }
  function fetchJson(name) {
    return fetch('data/' + name + '.json' + (window.PANSE_V ? '?v=' + window.PANSE_V : ''), { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(name + ' HTTP ' + r.status);
      return r.json();
    });
  }

  function ensure(names) {
    var need = names.filter(function (n) { return !DATA[n]; });
    if (!need.length) return Promise.resolve();
    return Promise.all(need.map(function (n) {
      if (!LOADING[n]) {
        LOADING[n] = fetchJson(n).then(function (d) {
          DATA[n] = d;
          if (n === 'news' && d.articles) d.articles.forEach(function (a) { NEWS_BY_ID.set(a.id, a); });
          return d;
        });
      }
      return LOADING[n];
    }));
  }

  /* --------------------------------------------------------------- boot */
  document.addEventListener('DOMContentLoaded', boot);

  function boot() {
    var bootEl = $('#boot');
    // 메뉴는 데이터 로드와 무관하게 먼저 바인딩한다. meta/news fetch가 느리거나
    // 실패해도 탭 클릭으로 화면은 바뀌어야 한다.
    initTabs();
    activateView(viewFromHash(), true);
    ensure(['meta', 'news'])
      .then(function () {
        initHero();
        initRadar();
        initFooter();
        initWaitlist();
        initShortcuts();

        if (bootEl) bootEl.style.display = 'none';
        activateView(state.view, true);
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
    var sa = DATA.meta.shiftAudit || {};
    var items = [
      { n: fmtInt(c.articles), l: '수집 규제 뉴스', s: '101개 소스 · High ' + fmtInt(c.high) + ' · Med ' + fmtInt(c.med) },
      { n: fmtInt(c.orgs), l: '단체 DB (곳)', s: '검증 완료 ' + fmtInt(c.orgsVerifDone) + ' · 홈페이지 ' + fmtInt(c.orgsWithWebsite) },
      { n: fmtInt(c.portfolioCompanies), l: '기업 포트폴리오', s: '단체-기업 ' + fmtInt(c.portfolioPairs) + '쌍 · 뉴스 매칭 ' + c.companies + '곳' },
      { n: fmtInt(c.bills), l: '의안', s: '국회 ' + c.billAssembly + ' · 입법예고 ' + c.billNotice + ' · 시드 ' + c.billSeed },
      { n: fmtInt(c.stances), l: '입장 후보', s: '통합 원장 ' + fmtInt(c.ledgerMerged) + '행 · 4요소 누락 ' + c.stanceMissing4 },
      { n: fmtInt(sa.total || c.shifts), l: '입장 반전 검수', s: '확정 ' + (sa.confirmed || 0) + ' · 후보 ' + (sa.candidate || 0) + ' · 오탐 제외 ' + (sa.excluded || 0) }
    ];
    var hs = $('#hero-stats');
    if (hs) hs.innerHTML = items.map(function (it) {
      return '<div class="hs-item"><div class="hs-num">' + esc(it.n) + '</div><div class="hs-label">' + esc(it.l) + '</div><div class="hs-sub">' + esc(it.s) + '</div></div>';
    }).join('');
    var lt = $('#live-time'); if (lt) lt.textContent = DATA.meta.snapshotLabel;
    $all('.js-bills').forEach(function (el) { el.textContent = fmtInt(c.bills); });
    $all('.js-stances').forEach(function (el) { el.textContent = fmtInt(c.stances); });
    $all('.js-comps').forEach(function (el) { el.textContent = fmtInt(c.companies); });
    $all('.js-portcomps').forEach(function (el) { el.textContent = fmtInt(c.portfolioCompanies); });
  }

  function initFooter() {
    var c = DATA.meta.counts;
    var snap = $('#footer-snapshot');
    if (snap) snap.textContent = '스냅샷: ' + DATA.meta.snapshotLabel + ' · 뉴스 ' + fmtInt(c.articles) + '건 · 의안 ' + c.bills + ' · 입장 ' + c.stances + ' · 단체 ' + c.orgs + '곳';
    var inside = $('#footer-inside');
    if (inside) {
      var lines = [
        '규제 뉴스 ' + fmtInt(c.articles) + '건 (High ' + fmtInt(c.high) + ' · Med ' + fmtInt(c.med) + ' · Low ' + fmtInt(c.low) + ')',
        '단체 DB ' + fmtInt(c.orgs) + '곳 (검증 완료 ' + c.orgsVerifDone + ' · 홈페이지 ' + c.orgsWithWebsite + ' · 스냅샷 ' + c.orgsSnapshot + ' · 핵심 링크 ' + c.orgKeyLinks + ')',
        '단체 쟁점 원장 ' + fmtInt(c.orgIssueRows) + '행 (부모 쟁점 ' + c.orgIssueParents + ' · 찬반 공존 ' + c.orgIssueOpposing + ')',
        '기업 포트폴리오 ' + fmtInt(c.portfolioCompanies) + '곳 (단체-기업 ' + fmtInt(c.portfolioPairs) + '쌍) · 뉴스 매칭 ' + c.companies + '곳 (' + c.companyLinks + '링크)',
        '사람 ' + fmtInt(c.people) + '명 · 단체 기사·행사 ' + fmtInt(c.orgNews) + '건',
        '의안 ' + c.bills + '건 · 입장 후보 ' + c.stances + '건 (4요소 누락 ' + c.stanceMissing4 + ') · 반전 검수 9건 (확정 ' + (c.auditConfirmed || 0) + ' · 후보 ' + (c.auditCandidate || 0) + ' · 오탐 제외 ' + (c.auditExcluded || 0) + ')'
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
    if (window.PANSE_PROFILE && window.PANSE_PROFILE.parseHash()) return 'profile';
    var h = (location.hash || '').replace(/^#/, '');
    if (h.indexOf('entity/') === 0) return 'entity';
    return VIEWS.indexOf(h) >= 0 && h !== 'profile' ? h : 'brief';
  }

  function entitySlugFromHash() {
    var raw = (location.hash || '').replace(/^#entity\//, '');
    try { return decodeURIComponent(raw); } catch (e) { return raw; }
  }

  function initTabs() {
    if (INITED.tabs) return;
    INITED.tabs = true;
    $all('.vt').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var v = btn.getAttribute('data-view');
        if (location.hash !== '#' + v) location.hash = v;
        else activateView(v, false);
      });
    });
    // 6축 상단 내비게이션: 각 축의 기본 화면으로 이동
    $all('.ax').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var d = btn.getAttribute('data-default') || btn.getAttribute('data-axis');
        if (location.hash !== '#' + d) location.hash = d;
        else activateView(d, false);
      });
    });
    window.addEventListener('hashchange', function () { activateView(viewFromHash(), false); });
  }

  function activateView(v, initial) {
    if (VIEWS.indexOf(v) < 0) v = 'brief';
    state.view = v;
    var axis = AXIS_OF[v] || null;
    $all('.vt').forEach(function (btn) {
      var on = btn.getAttribute('data-view') === v;
      var sameAxis = !axis || btn.getAttribute('data-axis') === axis;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.tabIndex = on ? 0 : -1;
      btn.hidden = !sameAxis;
    });
    $all('.ax').forEach(function (btn) {
      var on = btn.getAttribute('data-axis') === axis;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-current', on ? 'page' : 'false');
    });
    var tabsEl = $('#viewtabs');
    if (tabsEl) tabsEl.style.visibility = axis ? '' : 'hidden';
    VIEWS.forEach(function (name) {
      var sec = document.getElementById('view-' + name);
      if (sec) sec.classList.toggle('active', name === v);
    });
    if (v === 'profile' && window.PANSE_PROFILE) window.PANSE_PROFILE.render();
    if (v === 'entity' && window.PANSE_FUSION) window.PANSE_FUSION.renderEntity(entitySlugFromHash());
    if (v === 'orgs') loadChannels();
    var need = TAB_DATA[v] || [];
    ensure(need).then(function () {
      if (state.view !== v) return;
      if (v === 'brief' && window.PANSE_BRIEF) window.PANSE_BRIEF.render();
      if (v === 'quad' && window.PANSE_QUAD) window.PANSE_QUAD.render();
      if (v === 'orgs' && !INITED.orgs) { INITED.orgs = true; initOrgs(); }
      if (v === 'bills' && !INITED.bills) { INITED.bills = true; initBills(); }
      if (v === 'shifts' && !INITED.shifts) { INITED.shifts = true; initShifts(); }
      if (v === 'companies' && !INITED.companies) { INITED.companies = true; initCompanies(); }
      if (v === 'insights' && !INITED.insights) { INITED.insights = true; initInsights(); }
      if (window.PANSE_MERGE && ['assembly','people','research','workspace'].indexOf(v) >= 0 && !INITED[v]) { INITED[v] = true; window.PANSE_MERGE[v](document.getElementById('merge-' + v)); }
      if (v === 'bgov' && window.PANSE_BGOV && !INITED.bgov) { INITED.bgov = true; window.PANSE_BGOV.render(document.getElementById('merge-bgov')); }
      if (v === 'cross' && window.PANSE_CROSS && !INITED.cross) { INITED.cross = true; window.PANSE_CROSS.render(document.getElementById('merge-cross')); }
      if (v === 'graph' && window.PANSE_GRAPH) window.PANSE_GRAPH.render();
    }).catch(function (err) { console.error('[panse] view load failed', v, err); });
    if (!initial) {
      // 랜딩으로 되돌아가지 않게 탭 바 바로 아래, 선택한 뷰 머리부터 보여준다.
      var y = tabsEl ? tabsEl.getBoundingClientRect().top + window.pageYOffset - 56 : 0;
      window.scrollTo(0, Math.max(0, y));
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
      { n: fmtInt(DATA.meta.counts.articles), l: '수집 뉴스', m: 'news.total' },
      { n: fmtInt(DATA.meta.counts.high), l: 'High 신호', m: 'news.high' },
      { n: DATA.meta.counts.companies + '곳', l: '기업 매칭', m: 'companies.news' },
      { n: DATA.meta.counts.sourcesOk + '/' + DATA.meta.counts.sources, l: '소스 정상', m: 'sources.ok' }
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

    // org x company co-mentions (graph.json 지연 로드)
    var oc = (DATA.graph ? DATA.graph.links.filter(function (l) { return l.k === 'org-company'; })
      .sort(function (a, b) { return b.w - a.w; }).slice(0, 6) : []);
    var nodeLabel = {}; if (DATA.graph) DATA.graph.nodes.forEach(function (n) { nodeLabel[n.id] = n.l; });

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
          '<span class="bar"><i style="width:' + Math.max(4, Math.round(c.feeds / run.sourcesConfigured * 100)) + '%;background:#787872"></i></span></div>';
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
        return '<li><span class="rn">' + esc(a) + ' <span style="color:#787872">×</span> ' + esc(b) + '</span><span class="rc">' + fmtInt(l.w) + '건</span></li>';
      }).join('') + '</ul>'
        : '<p class="card-lead">아직 동시 언급 사례가 없습니다.</p>') +
      '<p class="card-lead" style="margin:10px 0 0;color:var(--faint);font-size:11.5px">노란 테두리 단체 칩과 파란 기업 칩을 누르면 각 탭으로 이동합니다.</p></div>';

    hostEl.innerHTML = html;
    if (!DATA.graph) ensure(['graph']).then(function () { if (state.view === 'radar') renderRadarInsight(); }).catch(function () {});
  }

  function openCompany(name) {
    ensure(TAB_DATA.companies).then(function () {
      if (!INITED.companies) { INITED.companies = true; initCompanies(); }
      state.comp = { q: name, scope: 'all', sort: 'orgs', page: 1, size: 24 };
      var qi = $('#comp-q'); if (qi) qi.value = name;
      var sc = $('#comp-scope'); if (sc) sc.value = 'all';
      var so = $('#comp-sort'); if (so) so.value = 'orgs';
      renderCompanies();
      goView('companies');
    });
  }

  function openOrg(name) {
    ensure(TAB_DATA.orgs).then(function () {
      if (!INITED.orgs) { INITED.orgs = true; initOrgs(); }
      state.org = { q: name, cluster: '', scope: 'all', verif: 'all', sort: 'rank', page: 1, size: 30, netOnly: false };
      var qi = $('#org-q'); if (qi) qi.value = name;
      var sc = $('#org-scope'); if (sc) sc.value = 'all';
      var vf = $('#org-verif'); if (vf) vf.value = 'all';
      var so = $('#org-sort'); if (so) so.value = 'rank';
      var pills = $('#org-clusters');
      if (pills) $all('button', pills).forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-cluster') === ''); });
      var np = $('#org-net-filter button[data-netonly]'); if (np) np.classList.remove('active');
      renderOrgs();
      goView('orgs');
    });
  }

  function goView(v) {
    if (location.hash !== '#' + v) location.hash = v;
    else activateView(v, false);
  }

  /* =============================================================== 02 · ORGS */
  var ORG_VERIF_CLS = { '검증 완료': 'done', '부분 검증': 'partial' };

  function initOrgs() {
    var orgs = DATA.orgs.orgs;
    var netIdx = (DATA['orgnet-index'] && DATA['orgnet-index'].items) || {};
    var netCount = 0;
    orgs.forEach(function (o) {
      o._links = o.links || null;
      o._total = o._links ? Object.keys(KIND_KO).reduce(function (s, k) { return s + (o._links[k] ? o._links[k].length : 0); }, 0) : 0;
      o._members = Number(o.members || 0) || 0;
      o._net = netIdx[o.name] || null;
      o._netN = o._net ? Number(o._net.total || 0) : 0;
      if (o._netN > 0) netCount++;
      o._s = (o.name + ' ' + (o.aka || '') + ' ' + (o.cluster || '') + ' ' + (o.region || '') + ' ' + (o.website || '') + ' ' + (o.rep || '')).toLowerCase();
    });

    /* 12-26 로컬 6종 통합 — `네트워크 보유 N곳` 필터(기본 전체 보기 · 클릭 시 노드 ≥1 단체만) */
    var netHost = $('#org-net-filter');
    if (netHost) {
      netHost.innerHTML = '<button type="button" class="pill" data-netonly="1" aria-pressed="false" title="힘기반 그래프에 노드가 1개 이상 그려지는 단체만 표시 — 기업·의원·쟁점·인물·산하·연대·후원 (orgnet-index.json = buildOrgModel 과 동일 규칙)">네트워크 보유 <span class="n" data-metric="orgs.net" data-value="' + fmtInt(netCount) + '" title="지표 설명 보기 — 클릭하면 정의와 보유 단체 목록이 열립니다">' + fmtInt(netCount) + '</span>곳</button>';
      netHost.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-netonly]'); if (!b) return;
        state.org.netOnly = !state.org.netOnly;
        b.classList.toggle('active', state.org.netOnly);
        b.setAttribute('aria-pressed', state.org.netOnly ? 'true' : 'false');
        state.org.page = 1;
        renderOrgs();
      });
    }

    var clusterCount = {};
    orgs.forEach(function (o) { if (o.cluster) clusterCount[o.cluster] = (clusterCount[o.cluster] || 0) + 1; });
    var noneN = orgs.filter(function (o) { return !o.cluster; }).length;
    var order = Object.keys(clusterCount).sort(function (a, b) { return clusterCount[b] - clusterCount[a]; });
    var clusterHost = $('#org-clusters');
    clusterHost.innerHTML = ['<button type="button" class="pill active" data-cluster="">전체 분야<span class="n">' + orgs.length + '</span></button>'].concat(order.map(function (k) {
      return '<button type="button" class="pill" data-cluster="' + esc(k) + '">' + esc(k) + '<span class="n">' + clusterCount[k] + '</span></button>';
    })).concat(['<button type="button" class="pill" data-cluster="__none">미분류(심층)<span class="n">' + noneN + '</span></button>']).join('');
    clusterHost.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-cluster]'); if (!b) return;
      var v = b.getAttribute('data-cluster');
      state.org.cluster = (state.org.cluster === v) ? '' : v;
      state.org.page = 1;
      $all('button', clusterHost).forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-cluster') === state.org.cluster); });
      renderOrgs();
    });
    $('#org-q').addEventListener('input', function (e) { state.org.q = e.target.value; state.org.page = 1; renderOrgs(); });
    $('#org-scope').addEventListener('change', function (e) { state.org.scope = e.target.value; state.org.page = 1; renderOrgs(); });
    $('#org-verif').addEventListener('change', function (e) { state.org.verif = e.target.value; state.org.page = 1; renderOrgs(); });
    $('#org-sort').addEventListener('change', function (e) { state.org.sort = e.target.value; state.org.page = 1; renderOrgs(); });
    $('#org-more').addEventListener('click', function () { state.org.page++; renderOrgs(); });
    $('#org-list').addEventListener('toggle', function (e) {
      var d = e.target;
      if (d && d.tagName === 'DETAILS' && d.open) {
        var nm = d.getAttribute('data-orgname');
        var host = d.querySelector('[data-org-live]');
        if (nm && host && !host.getAttribute('data-loaded')) loadOrgLive(nm, host);
      }
    }, true);

    var c = DATA.meta.counts;
    $('#orgs-head-stats').innerHTML = statHtml([
      { n: fmtInt(c.orgs), l: '단체 DB', m: 'orgs.total' },
      { n: fmtInt(netCount) + '곳', l: '네트워크 보유(노드 ≥1)', m: 'orgs.net' },
      { n: fmtInt(c.orgsVerifDone), l: '검증 완료', m: 'orgs.verified' },
      { n: fmtInt(c.orgsWithWebsite), l: '홈페이지', m: 'orgs.website' },
      { n: fmtInt(c.orgsSnapshot), l: '스냅샷', m: 'orgs.snapshot' },
      { n: fmtInt(c.orgKeyLinks), l: '핵심 링크', m: 'orgs.keylinks' }
    ]);
    renderOrgs();
  }

  var channelsRequested = false;
  function loadChannels() {
    if (channelsRequested) return;
    channelsRequested = true;
    ensure(['orgs']).then(function(){ return fetchJson('channels'); }).then(function (ch) {
      DATA.channels = ch;
      var byOrg = {};
      (ch.channels || []).forEach(function (c) { (byOrg[c.org] = byOrg[c.org] || []).push(c); });
      DATA.orgs.orgs.forEach(function (o) { o._channels = byOrg[o.name] || []; });
      var host = $('#orgs-head-stats');
      if (host) host.innerHTML += statHtml([
        { n: fmtInt(ch.orgs) + '곳', l: '채널 전수조사 점검 (' + esc(ch.generatedAt || '') + ')', m: 'orgs.channelsOrg' },
        { n: fmtInt(ch.channelsConfirmed) + '칸', l: '채널 URL 확인', m: 'orgs.channelsUrl' },
        { n: fmtInt(ch.blanksCount != null ? ch.blanksCount : (ch.blanks || []).length) + '칸', l: '빈칸 · 사유 기록', m: 'orgs.channelsBlank' }
      ]);
      renderOrgs();
    }).catch(function (err) { console.error('[panse] channels load failed', err); });
  }

  function orgPass(o, f) {
    if (f.netOnly && !(o._netN > 0)) return false;
    if (f.scope === 'top100' && !o.top100) return false;
    if (f.scope === 'deep' && o.top100) return false;
    if (f.cluster === '__none') { if (o.cluster) return false; }
    else if (f.cluster && o.cluster !== f.cluster) return false;
    if (f.verif === 'done' && o.verif !== '검증 완료') return false;
    if (f.verif === 'partial' && o.verif !== '부분 검증') return false;
    if (f.verif === 'snap' && !(o.status === 'ok' || o.status === 'ok_minimal')) return false;
    if (f.verif === 'fail' && !(o.top100 && o.status && o.status !== 'ok' && o.status !== 'ok_minimal' && o.status !== 'no_website')) return false;
    if (f.verif === 'noweb' && o.website) return false;
    return true;
  }

  function filteredOrgs() {
    var f = state.org, q = f.q.trim().toLowerCase();
    var out = DATA.orgs.orgs.filter(function (o) {
      if (!orgPass(o, f)) return false;
      if (q && o._s.indexOf(q) === -1) return false;
      return true;
    });
    if (f.sort === 'links') out = out.slice().sort(function (a, b) { return (b._total - a._total) || (a.rank - b.rank); });
    else if (f.sort === 'name') out = out.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'ko'); });
    else if (f.sort === 'members') out = out.slice().sort(function (a, b) { return (b._members - a._members) || (a.rank - b.rank); });
    else out = out.slice().sort(function (a, b) { return a.rank - b.rank; });
    return out;
  }

  function orgVerifBadge(o) {
    if (!o.verif) return '';
    var cls = ORG_VERIF_CLS[o.verif] || 'partial';
    return '<span class="status ' + cls + '">' + esc(o.verif) + '</span>';
  }

  function orgRow(o) {
    var st = STATUS_KO[o.status] || null;
    var chips = [];
    if (o._netN) {
      var ni = o._net || {};
      chips.push('<span class="chip net" title="네트워크 노드 ' + o._netN + '개 — 기업 ' + (ni.co || 0) + ' · 의원 ' + (ni.lm || 0) + ' · 쟁점 ' + (ni.iss || 0) + ' · 인물 ' + (ni.psn || 0) + ' · 산하 ' + (ni.hier || 0) + ' · 연대 ' + (ni.stmt || 0) + ' · 후원 ' + (ni.spon || 0) + '">네트워크 ' + o._netN + '노드</span>');
    }
    if (o.top100) {
      Object.keys(KIND_KO).forEach(function (k) { if (o._links && o._links[k] && o._links[k].length) chips.push('<span class="chip plain">' + KIND_KO[k] + ' <b class="mono" style="font-weight:600">' + o._links[k].length + '</b></span>'); });
    } else {
      if (o.uniq) chips.push('<span class="chip plain">고유 기업 <b class="mono" style="font-weight:600">' + o.uniq + '</b></span>');
      if (o.issueN) chips.push('<span class="chip plain">쟁점 <b class="mono" style="font-weight:600">' + o.issueN + '</b></span>');
      if (o.peopleN) chips.push('<span class="chip plain">사람 <b class="mono" style="font-weight:600">' + o.peopleN + '</b></span>');
      if (o.newsN) chips.push('<span class="chip plain">기사 <b class="mono" style="font-weight:600">' + o.newsN + '</b></span>');
      if (o.eventN) chips.push('<span class="chip plain">행사 <b class="mono" style="font-weight:600">' + o.eventN + '</b></span>');
    }
    var metaBits = [];
    if (o.rep) metaBits.push('<span class="meta">대표 ' + esc(o.rep) + (o.repTitle ? ' ' + esc(o.repTitle) : '') + '</span>');
    if (o.members) metaBits.push('<span class="meta">회원 ' + esc(o.members) + '</span>');
    if (o.region) metaBits.push('<span class="meta">' + esc(o.region) + '</span>');

    var chan = o._channels || [];
    var chanHtml = chan.length ? '<div class="kl-group"><b>공홈 채널 ' + chan.length + '칸 확인</b>' + chan.map(function (c) { return '<a href="' + esc(safeUrl(c.url)) + '" target="_blank" rel="noopener noreferrer">' + esc(c.channel_type) + (c.total_count ? ' <span class="kl-anchor">' + esc(c.total_count) + '건</span>' : '') + ' <span class="kl-anchor">↗ ' + esc(host(c.url)) + '</span></a>'; }).join('') + '</div>' : '';
    var detail = '';
    if (o.top100) {
      var groups = [];
      Object.keys(KIND_KO).forEach(function (k) {
        if (o._links && o._links[k] && o._links[k].length) {
          groups.push('<div class="kl-group"><b>' + KIND_KO[k] + ' ' + o._links[k].length + '</b>' +
            o._links[k].slice(0, 14).map(function (l) {
              return '<a href="' + esc(safeUrl(l.url)) + '" target="_blank" rel="noopener noreferrer">' + esc(l.anchor || l.url) + ' <span class="kl-anchor">↗ ' + esc(host(l.url)) + '</span></a>';
            }).join('') + '</div>');
        }
      });
      detail = (o.desc ? '<p class="org-desc">' + esc(o.desc) + '</p>' : '') +
        (o.verifNote ? '<p class="org-desc"><b>검증 메모</b> · ' + esc(o.verifNote) + '</p>' : '') +
        (o.address ? '<p class="org-desc"><b>주소</b> · ' + esc(o.address) + '</p>' : '') +
        (groups.length ? groups.join('') : '<span class="org-desc">추출된 핵심 링크가 없습니다.</span>');
    } else {
      detail = (o.address ? '<p class="org-desc"><b>주소</b> · ' + esc(o.address) + '</p>' : '') +
        (o.registry ? '<p class="org-desc"><b>등록부</b> · ' + esc(o.registry) + '</p>' : '') +
        (o.entityStatus ? '<p class="org-desc"><b>상태</b> · ' + esc(o.entityStatus) + '</p>' : '') +
        (o.memberBasis ? '<p class="org-desc"><b>회원 기준</b> · ' + esc(o.memberBasis) + '</p>' : '') +
        (o.note ? '<p class="org-desc"><b>비고</b> · ' + esc(o.note) + '</p>' : '') +
        (o.srcs && o.srcs.length ? '<div class="kl-group"><b>출처 ' + o.srcs.length + '</b>' + o.srcs.map(function (u) {
          return '<a href="' + esc(safeUrl(u)) + '" target="_blank" rel="noopener noreferrer">' + esc(host(u) || u) + ' <span class="kl-anchor">↗ ' + esc(String(u).slice(0, 90)) + '</span></a>';
        }).join('') + '</div>' : '') +
        (o.jams ? '<p class="org-desc"><b>JAMS</b> · ' + esc(o.jams) + '</p>' : '');
    }

    return '<article class="org-row">' +
      '<div class="org-rank">' + pad2(o.rank) + '</div>' +
      '<div class="org-main">' +
      '<div class="org-head"><h3><a class="pf-link" href="#org/' + encodeURIComponent(o.oid || o.name) + '">' + esc(o.name) + '</a>' + (o.aka ? ' <span class="org-aka">(' + esc(o.aka) + ')</span>' : '') + '</h3>' +
      (o.cluster ? '<span class="tag cluster">' + esc(o.cluster) + '</span>' : '') +
      orgVerifBadge(o) +
      (st && o.top100 ? '<span class="status ' + st[1] + '">' + st[0] + '</span>' : '') +
      '</div>' +
      '<div class="org-links">' +
      (o.website ? '<a href="' + esc(safeUrl(o.website)) + '" target="_blank" rel="noopener noreferrer">' + esc(host(o.website)) + ' ↗</a>'
        : '<span class="meta">공식 홈페이지 미확인</span>') +
      metaBits.join('') +
      (o.top100 && o.http ? '<span class="meta">HTTP ' + o.http + (o.bytes ? ' · ' + fmtInt(o.bytes) + 'B' : '') + '</span>' : '') +
      (o.top100 && o.wayback ? '<a href="' + esc(safeUrl(o.wayback)) + '" target="_blank" rel="noopener noreferrer">Wayback ↗</a>' : '') +
      '<button type="button" class="og-openbtn" data-orgnet="' + esc(o.name) + '" title="' + esc(o.name) + ' 협회 네트워크(기업·의원·쟁점) 힘기반 그래프 열기">네트워크 분석 →</button>' +
      '</div>' +
      (chips.length ? '<div class="chips org-chips">' + chips.join('') + '</div>' : '') +
      '<details class="org-details" data-orgname="' + esc(o.name) + '"><summary>프로필 · 쟁점 · 포트폴리오 · 사람 · 기사 보기</summary>' +
      '<div class="org-detail-body">' + detail + chanHtml +
      '<div class="org-live" data-org-live><span class="org-desc">불러오는 중…</span></div>' +
      '</div></details>' +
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

  // ---- 단체 행 펼침: 단체 DB 원장·포트폴리오·사람·기사행사 지연 로드 ----
  var ORG_LIVE = { ready: false, ledger: {}, portfolio: {}, people: {}, news: {} };

  function buildOrgLiveIndex() {
    if (ORG_LIVE.ready) return;
    ORG_LIVE.ready = true;
    (DATA['org-issues'].rows || []).forEach(function (r) {
      (ORG_LIVE.ledger[r[0]] || (ORG_LIVE.ledger[r[0]] = [])).push(r);
    });
    var orgNames = DATA.portfolio.orgNames || [];
    (DATA.portfolio.companies || []).forEach(function (c) {
      var seen = {};
      c.o.forEach(function (r) {
        var nm = orgNames[r[0]];
        if (!nm || seen[nm + '|' + c.n]) return;
        seen[nm + '|' + c.n] = 1;
        (ORG_LIVE.portfolio[nm] || (ORG_LIVE.portfolio[nm] = [])).push([c.n, r]);
      });
    });
    (DATA.people.people || []).forEach(function (p) {
      (ORG_LIVE.people[p[0]] || (ORG_LIVE.people[p[0]] = [])).push(p);
    });
    (DATA['org-news'].rows || []).forEach(function (r) {
      (ORG_LIVE.news[r[0]] || (ORG_LIVE.news[r[0]] = [])).push(r);
    });
  }

  function loadOrgLive(name, hostEl) {
    hostEl.setAttribute('data-loaded', '1');
    ensure(['org-issues', 'portfolio', 'people', 'org-news']).then(function () {
      buildOrgLiveIndex();
      var lrows = ORG_LIVE.ledger[name] || [];
      var pcs = ORG_LIVE.portfolio[name] || [];
      var ppl = ORG_LIVE.people[name] || [];
      var nws = ORG_LIVE.news[name] || [];
      var html = '';

      if (lrows.length) {
        var cnt = {};
        lrows.forEach(function (r) { cnt[r[3]] = (cnt[r[3]] || 0) + 1; });
        var cntHtml = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; }).map(function (k) {
          var lb = STANCE_MAP[k] || 'concern';
          return '<span class="label-pill lp-' + lb + '">' + esc(k) + ' ' + cnt[k] + '</span>';
        }).join(' ');
        html += '<div class="ol-sec"><b>단체 DB 쟁점 원장 ' + lrows.length + '행</b> ' + cntHtml +
          '<div class="ol-list">' + lrows.slice(0, 8).map(function (r) {
            var p = DATA['org-issues'].parents[r[1]];
            var lb = STANCE_MAP[r[3]] || 'concern';
            return '<div class="ol-item"><span class="label-pill lp-' + lb + '">' + esc(r[3]) + '</span> ' +
              '<a href="' + esc(safeUrl(r[6])) + '" target="_blank" rel="noopener noreferrer">' + esc(r[2]) + '</a>' +
              '<span class="ol-meta">' + (p ? esc(p.name) + ' · ' : '') + esc(fmtDay(r[7])) + ' · ' + esc(r[8]) + '</span></div>';
          }).join('') + '</div>' + (lrows.length > 8 ? '<div class="ol-more">외 ' + (lrows.length - 8) + '행 — 입장 원장 탭에서 검색</div>' : '') + '</div>';
      }
      if (pcs.length) {
        html += '<div class="ol-sec"><b>포트폴리오 기업 ' + pcs.length + '건</b><div class="ol-list">' + pcs.slice(0, 10).map(function (x) {
          var r = x[1];
          return '<div class="ol-item"><button type="button" class="chip co" data-org-live-comp="' + esc(x[0]) + '">' + esc(x[0]) + '</button> ' +
            '<span class="ol-meta">' + esc(r[1]) + (r[2] ? ' · ' + esc(r[2]) : '') + ' · <a href="' + esc(safeUrl(r[5])) + '" target="_blank" rel="noopener noreferrer">' + esc(host(r[5]) || r[3]) + ' ↗</a> ' + esc(fmtDay(r[4])) + '</span></div>';
        }).join('') + '</div>' + (pcs.length > 10 ? '<div class="ol-more">외 ' + (pcs.length - 10) + '건 — 기업 포트폴리오 탭에서 전체 보기</div>' : '') + '</div>';
      }
      if (ppl.length) {
        html += '<div class="ol-sec"><b>사람 ' + ppl.length + '명</b><div class="ol-list">' + ppl.slice(0, 8).map(function (p) {
          return '<div class="ol-item"><span class="ol-strong">' + esc(p[1]) + '</span> <span class="ol-meta">' + esc(p[2]) + ' · ' + esc(p[3]) +
            (p[4] ? ' · 전 ' + esc(p[4]) : '') + (p[7] ? ' · <a href="' + esc(safeUrl(p[7])) + '" target="_blank" rel="noopener noreferrer">출처 ↗</a>' : '') + '</span></div>';
        }).join('') + '</div>' + (ppl.length > 8 ? '<div class="ol-more">외 ' + (ppl.length - 8) + '명</div>' : '') + '</div>';
      }
      if (nws.length) {
        html += '<div class="ol-sec"><b>기사·행사 ' + nws.length + '건</b><div class="ol-list">' + nws.slice(0, 8).map(function (r) {
          return '<div class="ol-item"><span class="tag">' + esc(r[1]) + '</span> <a href="' + esc(safeUrl(r[5])) + '" target="_blank" rel="noopener noreferrer">' + esc(r[2]) + '</a>' +
            '<span class="ol-meta">' + esc(fmtDay(r[4])) + (r[3] ? ' · ' + esc(r[3]) : '') + '</span></div>';
        }).join('') + '</div>' + (nws.length > 8 ? '<div class="ol-more">외 ' + (nws.length - 8) + '건</div>' : '') + '</div>';
      }
      if (!html) html = '<div class="org-desc">단체 DB에 연결된 쟁점·포트폴리오·사람·기사 기록이 아직 없습니다.</div>';
      hostEl.innerHTML = html;
      hostEl.addEventListener('click', function (e) {
        var b = e.target.closest('[data-org-live-comp]');
        if (b) { e.preventDefault(); openCompany(b.getAttribute('data-org-live-comp')); }
      });
    }).catch(function (err) { hostEl.innerHTML = '<span class="org-desc">추가 정보를 불러오지 못했습니다.</span>'; console.error(err); });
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
      { n: fmtInt(c.bills), l: '의안', m: 'bills.total' },
      { n: fmtInt(c.stageHistory), l: '단계 이력' },
      { n: fmtInt(c.stances), l: '입장 후보', m: 'stances.total' },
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
      '<h4><a class="pf-link" href="#bill/' + encodeURIComponent(b.id) + '">' + esc(b.title) + '</a> <a href="' + esc(safeUrl(b.url)) + '" target="_blank" rel="noopener noreferrer" title="원문">↗</a></h4>' +
      '<div class="bill-meta">' +
      (b.date ? '<span class="m"><span class="mono">' + esc(fmtDay(b.date)) + '</span></span>' : '') +
      (b.proposer ? '<span class="m">' + (b.src === 'legislative_notice' ? '소관 ' : '발의 ') + '<a class="pf-link" href="#lawmaker/' + encodeURIComponent(b.proposer) + '">' + esc(b.proposer) + '</a></span>' : '') +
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
      '<dt>근거</dt><dd>' + esc(s.basis) + ' <span class="mono" style="color:#787872">· 자동추출 ' + esc(s.conf) + ' · 검수 후보</span></dd>' +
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

  /* =============================================================== 04 · SHIFTS + STANCE LEDGER */
  var LEDGER = null;

  function buildLedger() {
    if (LEDGER) return LEDGER;
    LEDGER = [];
    (DATA.stances.stances || []).forEach(function (s) {
      LEDGER.push({
        src: 0, org: s.org, label: s.label, issue: s.issue, title: s.subject || s.quote,
        quote: s.quote, bill: s.billRef, url: s.url, date: s.date, srcType: s.src, note: s.basis
      });
    });
    (DATA['org-issues'].rows || []).forEach(function (r) {
      var p = DATA['org-issues'].parents[r[1]];
      LEDGER.push({
        src: 1, org: r[0], label: (STANCE_MAP[r[3]] || 'concern'), issue: p ? p.name : '',
        title: r[2], quote: '', bill: r[5], url: r[6], date: r[7], srcType: r[8], note: r[9]
      });
    });
    LEDGER.forEach(function (r) {
      r._s = (r.org + ' ' + r.title + ' ' + r.quote + ' ' + r.issue + ' ' + r.bill + ' ' + r.note).toLowerCase();
      r._t = Date.parse(r.date) || 0;
    });
    return LEDGER;
  }

  function initShifts() {
    var shifts = DATA.stances.shifts;
    var audit = DATA.stances.shiftAudit || {};


    var c = DATA.meta.counts;
    $('#shifts-head-stats').innerHTML = statHtml([
      { n: fmtInt(audit.total || shifts.length), l: '검수 대상', m: 'shifts.audit' },
      { n: (audit.confirmed || 0) + ' · ' + (audit.candidate || 0) + ' · ' + (audit.excluded || 0), l: '확정 · 후보 · 제외' },
      { n: fmtInt(c.ledgerMerged), l: '통합 입장 원장', m: 'ledger.merged' },
      { n: fmtInt(c.orgIssueParents), l: '부모 쟁점', m: 'ledger.parents' }
    ]);
    $('#shift-stats').innerHTML = [
      { n: audit.confirmed || 0, l: '확정 승격 (4조건 전부 통과)' },
      { n: audit.candidate || 0, l: '후보 유지 (배지 유지 · 수동 검수)' },
      { n: audit.excluded || 0, l: '오탐 제외 (후보 목록에서 제거)' },
      { n: audit.total || shifts.length, l: '전수 검수 · extreme flip ' + (audit.extremeChecked || 0) + '건 통과 ' + (audit.extremePassed || 0) }
    ].map(function (it) { return '<div class="ss-item"><b>' + it.n + '</b><span>' + esc(it.l) + '</span></div>'; }).join('');
    $('#audit-note').innerHTML = '<p><b>표기 규칙</b> · 항상 <b>확정 · 후보 · 오탐 제외</b> 3단으로만 적습니다. "반전 9건" 같은 단독 표현은 쓰지 않습니다.</p>' +
      (audit.recommendation ? '<p>' + esc(audit.recommendation) + '</p>' : '') +
      (audit.auditedAt ? '<p class="audit-when">전수 검수: ' + esc(audit.auditedAt.slice(0, 16).replace('T', ' ')) + ' KST</p>' : '');

    $('#shift-cards').innerHTML = shifts.length ? shifts.map(shiftCard).join('') : '<div class="empty">감수된 입장 반전이 없습니다.</div>';

    // ---- 1층 · 통합 입장 원장 ----
    var lead = buildLedger();
    var lHost = $('#ledger-labels');
    var lCount = {};
    lead.forEach(function (r) { lCount[r.label] = (lCount[r.label] || 0) + 1; });
    lHost.innerHTML = ['<button type="button" class="pill active" data-label="">전체<span class="n">' + lead.length + '</span></button>'].concat(LEDGER_ORDER.map(function (k) {
      return '<button type="button" class="pill" data-label="' + k + '">' + esc(LEDGER_LABEL[k]) + '<span class="n">' + (lCount[k] || 0) + '</span></button>';
    })).join('');
    lHost.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-label]'); if (!b) return;
      var v = b.getAttribute('data-label');
      state.ledger.label = (state.ledger.label === v) ? '' : v;
      state.ledger.page = 1;
      $all('button', lHost).forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-label') === state.ledger.label); });
      renderLedger();
    });
    $('#ledger-q').addEventListener('input', function (e) { state.ledger.q = e.target.value; state.ledger.page = 1; renderLedger(); });
    $('#ledger-src').addEventListener('change', function (e) { state.ledger.src = e.target.value; state.ledger.page = 1; renderLedger(); });
    $('#ledger-sort').addEventListener('change', function (e) { state.ledger.sort = e.target.value; state.ledger.page = 1; renderLedger(); });
    $('#ledger-more').addEventListener('click', function () { state.ledger.page++; renderLedger(); });
    renderLedger();

    // ---- 단체 DB 부모 쟁점 ----
    renderParents();

  }

  function filteredLedger() {
    var f = state.ledger, q = f.q.trim().toLowerCase();
    var out = LEDGER.filter(function (r) {
      if (f.src === 'pipe' && r.src !== 0) return false;
      if (f.src === 'db' && r.src !== 1) return false;
      if (f.label && r.label !== f.label) return false;
      if (q && r._s.indexOf(q) === -1) return false;
      return true;
    });
    if (f.sort === 'org') out.sort(function (a, b) { return (a.org.localeCompare(b.org, 'ko')) || (b._t - a._t); });
    else out.sort(function (a, b) { return (b._t - a._t) || a.org.localeCompare(b.org, 'ko'); });
    return out;
  }

  function ledgerRow(r) {
    var srcBadge = r.src === 0 ? '<span class="src-badge pipe">파이프라인 4요소</span>' : '<span class="src-badge db">단체 DB</span>';
    return '<article class="ledger-row">' +
      '<div class="lg-top">' + srcBadge + '<span class="st-org">' + esc(r.org) + '</span>' +
      '<span class="label-pill lp-' + esc(r.label) + '">' + esc(LEDGER_LABEL[r.label] || r.label) + '</span>' +
      (r.issue ? '<span class="chip issue">' + esc(r.issue) + '</span>' : '') +
      (r.bill ? '<span class="chip tag plain">' + esc(r.bill) + '</span>' : '') +
      '<span class="st-date">' + esc(fmtDay(r.date)) + '</span></div>' +
      (r.quote ? '<p class="st-quote">' + esc(r.quote) + '</p>' : '') +
      (r.title ? '<p class="lg-title">' + esc(r.title) + '</p>' : '') +
      '<div class="lg-meta"><a href="' + esc(safeUrl(r.url)) + '" target="_blank" rel="noopener noreferrer">' + esc(host(r.url) || '출처') + ' ↗</a>' +
      (r.srcType ? ' · ' + esc(r.srcType) : '') + (r.note ? ' · ' + esc(r.note) : '') + '</div>' +
      '</article>';
  }

  function renderLedger() {
    var f = state.ledger;
    var list = filteredLedger();
    var shown = Math.min(list.length, f.page * f.size);
    $('#ledger-list').innerHTML = shown ? list.slice(0, shown).map(ledgerRow).join('') : '<div class="empty">조건에 맞는 입장이 없습니다.</div>';
    $('#ledger-count').innerHTML = '<b>' + fmtInt(list.length) + '</b>행 대상 · ' + fmtInt(shown) + '행 표시 · 통합 원장 ' + fmtInt(LEDGER.length) + '행';
    var more = $('#ledger-more');
    if (list.length > shown) { more.hidden = false; more.textContent = '더 보기 — ' + fmtInt(list.length - shown) + '행 남음'; }
    else more.hidden = true;
  }

  function renderParents() {
    var parents = DATA['org-issues'].parents || [];
    var sorted = parents.slice().sort(function (a, b) { return (b.orgN - a.orgN) || (b.evN - a.evN); }).slice(0, 30);
    $('#parent-legend').innerHTML = [['for', '찬성'], ['against', '반대'], ['concern', '수정요구'], ['propose', '건의'], ['monitor', '모니터링·동향']].map(function (x) {
      return '<span><i style="background:' + LEDGER_COLOR[x[0]] + '"></i>' + x[1] + '</span>';
    }).join('') + '<span style="color:var(--accent)">찬반 = 찬성과 반대가 같은 부모 쟁점에 공존</span>';
    var mx = $('#parent-list');
    mx.innerHTML = sorted.map(function (p, idx) {
      var total = (p.for + p.against + p.concern + p.propose + p.monitor) || 1;
      var bar = [['for', p.for], ['against', p.against], ['concern', p.concern], ['propose', p.propose], ['monitor', p.monitor]].filter(function (x) { return x[1]; }).map(function (x) {
        return '<i style="width:' + (x[1] / total * 100).toFixed(1) + '%;background:' + LEDGER_COLOR[x[0]] + '" title="' + x[0] + ' ' + x[1] + '"></i>';
      }).join('');
      var detail = '<div class="mx-group"><span class="mx-orgs">' + (p.law ? '<b>근거 법령</b> · ' + esc(p.law) + ' · ' : '') +
        '입장 ' + (p.for + p.against + p.concern + p.propose) + ' · 모니터링 ' + p.monitor + ' · 근거 ' + p.evN + '행 · 자식 과제 ' + p.kidN + '</span></div>' +
        '<div class="mx-group"><span class="mx-orgs">' + (p.orgs || []).map(esc).join(' · ') + '</span></div>';
      return '<div class="matrix-row" data-idx="' + idx + '">' +
        '<button type="button" class="matrix-btn" aria-expanded="false">' +
        '<span class="matrix-name">' + esc(p.name) + (p.split ? '<span class="split-flag">찬반</span>' : '') + '</span>' +
        '<span class="matrix-bar">' + bar + '</span>' +
        '<span class="matrix-total">' + p.orgN + '곳</span></button>' +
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
    var a = sh.audit || null;
    var isCand = a && a.verdict.indexOf('후보') >= 0;
    var badge = a ? '<span class="verdict ' + (isCand ? 'cand' : 'excl') + '">' + (isCand ? '후보 유지' : '오탐 제외') + '</span>' : '<span class="verdict">미검수</span>';
    var auditHtml = '';
    if (a) {
      auditHtml = '<details class="audit-detail"><summary>4조건 검수 · 통과 ' + a.passes + '/4' + (a.extreme ? ' · EXTREME FLIP' : '') + '</summary>' +
        '<ol class="audit-conds">' + a.c.map(function (c) {
          return '<li class="' + (c.p ? 'ok' : 'no') + '"><b>' + esc(c.k.toUpperCase()) + (c.p ? ' ✓' : ' ✗') + '</b> ' + esc(c.r) + '</li>';
        }).join('') + '</ol>' +
        (a.sub ? '<p class="audit-sub"><b>실질 점검</b> · ' + esc(a.sub) + '</p>' : '') +
        (a.srcs && a.srcs.length ? '<div class="audit-srcs">' + a.srcs.map(function (s) { return '<div>' + esc(s) + '</div>'; }).join('') + '</div>' : '') +
        '</details>';
    }
    return '<article class="shift-card">' +
      '<div class="shift-head"><span class="shift-org">' + esc(sh.org) + '</span>' +
      '<span class="shift-meta">' + badge + '<span class="chip issue">' + esc(sh.issue) + '</span><span class="shift-days">' + sh.days + '일</span></span></div>' +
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
      '</div>' + auditHtml + '</article>';
  }

  /* =============================================================== 05 · COMPANIES (unified: portfolio + news) */
  var COMP_ALL = null;
  var FEE_BY_NAME = null;

  function fmtWon(w) {
    w = Number(w || 0);
    if (!w) return '-';
    if (w >= 100000000) return (w / 100000000).toFixed(2).replace(/\.?0+$/, '') + '억';
    if (w >= 10000) return Math.round(w / 10000).toLocaleString('en-US') + '만';
    return w.toLocaleString('en-US');
  }

  function buildCompanies() {
    if (COMP_ALL) return COMP_ALL;
    var newsByName = {};
    (DATA.companies.companies || []).forEach(function (c) { newsByName[c.name] = c; });
    FEE_BY_NAME = {};
    (DATA.portfolio.feeRank || []).forEach(function (f) { FEE_BY_NAME[f.n] = f; });
    var out = [];
    var seen = {};
    (DATA.portfolio.companies || []).forEach(function (pc) {
      var uniq = {}; pc.o.forEach(function (r) { uniq[r[0]] = 1; });
      out.push({ n: pc.n, o: pc.o, orgN: Object.keys(uniq).length, news: newsByName[pc.n] || null });
      seen[pc.n] = 1;
    });
    (DATA.companies.companies || []).forEach(function (c) {
      if (seen[c.name]) return;
      seen[c.name] = 1;
      out.push({ n: c.name, o: [], orgN: 0, news: c });
    });
    out.forEach(function (c) {
      c._s = (c.n + ' ' + (c.news && c.news.issues ? c.news.issues.join(' ') : '') + ' ' + (c.news && c.news.orgs ? c.news.orgs.join(' ') : '')).toLowerCase();
      c._arts = (c.news && c.news.arts ? c.news.arts : []).map(function (i) { return DATA.news.articles[i]; }).filter(Boolean);
      if (c._arts.length) c._arts.sort(function (a, b) { return (Date.parse(b.ts) || 0) - (Date.parse(a.ts) || 0); });
    });
    COMP_ALL = out;
    return out;
  }

  function initCompanies() {
    var all = buildCompanies();
    $('#comp-q').addEventListener('input', function (e) { state.comp.q = e.target.value; state.comp.page = 1; renderCompanies(); });
    $('#comp-scope').addEventListener('change', function (e) { state.comp.scope = e.target.value; state.comp.page = 1; renderCompanies(); });
    $('#comp-sort').addEventListener('change', function (e) { state.comp.sort = e.target.value; state.comp.page = 1; renderCompanies(); });
    $('#comp-more').addEventListener('click', function () { state.comp.page++; renderCompanies(); });

    var c = DATA.meta.counts, ps = DATA.meta.portfolioStats || {};
    $('#comp-head-stats').innerHTML = statHtml([
      { n: fmtInt(all.length), l: '기업 (포트폴리오+뉴스)', m: 'companies.all' },
      { n: fmtInt(c.portfolioCompanies), l: '포트폴리오 기업', m: 'portfolio.companies' },
      { n: fmtInt(ps.multi2 || 0), l: '2개 이상 단체', m: 'companies.multi2' },
      { n: fmtInt(c.companies), l: '뉴스 매칭', m: 'companies.news' },
      { n: fmtInt(c.portfolioPairs), l: '단체-기업 쌍', m: 'portfolio.pairs' }
    ]);
    renderCompanies();
  }

  function filteredCompanies() {
    var f = state.comp, q = f.q.trim().toLowerCase();
    var out = COMP_ALL.filter(function (c) {
      var nn = c.news ? c.news.n : 0;
      if (f.scope === 'news' && !nn) return false;
      if (f.scope === 'multi2' && c.orgN < 2) return false;
      if (f.scope === 'single' && c.orgN !== 1) return false;
      if (q && c._s.indexOf(q) === -1) return false;
      return true;
    });
    if (f.sort === 'name') out.sort(function (a, b) { return a.n.localeCompare(b.n, 'ko'); });
    else if (f.sort === 'news') out.sort(function (a, b) { return ((b.news ? b.news.n : 0) - (a.news ? a.news.n : 0)) || (b.orgN - a.orgN) || a.n.localeCompare(b.n, 'ko'); });
    else out.sort(function (a, b) { return (b.orgN - a.orgN) || ((b.news ? b.news.n : 0) - (a.news ? a.news.n : 0)) || a.n.localeCompare(b.n, 'ko'); });
    return out;
  }

  function companyCard(c) {
    var n = c.news;
    var orgNames = DATA.portfolio.orgNames || [];
    var orgIdx = {}; c.o.forEach(function (r) { orgIdx[r[0]] = 1; });
    var chips = Object.keys(orgIdx).slice(0, 4).map(function (i) {
      var nm = orgNames[i];
      return nm ? '<button type="button" class="chip org" data-org="' + esc(nm) + '">' + esc(nm) + '</button>' : '';
    }).join('');
    var moreN = Object.keys(orgIdx).length - 4;
    var fee = FEE_BY_NAME[c.n] || null;
    var detail = '';
    if (c.o.length) {
      detail += '<div class="cp-sec"><b>단체 연결 ' + c.o.length + '건 · ' + c.orgN + '곳</b><div class="cp-orgs">' + c.o.map(function (r) {
        var nm = orgNames[r[0]] || '';
        return '<div class="cp-org-row"><button type="button" class="chip org" data-org="' + esc(nm) + '">' + esc(nm) + '</button>' +
          '<span class="cp-rel">' + esc(r[1]) + (r[2] ? ' · ' + esc(r[2]) : '') + '</span>' +
          '<a href="' + esc(safeUrl(r[5])) + '" target="_blank" rel="noopener noreferrer">' + esc(host(r[5]) || '출처') + ' ↗</a>' +
          '<span class="cp-date">' + esc(fmtDay(r[4])) + ' · ' + esc(r[3]) + '</span>' +
          (r[6] ? '<span class="cp-note">' + esc(r[6]) + '</span>' : '') + '</div>';
      }).join('') + '</div></div>';
    }
    if (fee) {
      detail += '<div class="cp-sec"><b>회비 추정 (간선 데이터 · 추정치)</b> · 가입 ' + fee.k + '단체 · ' + fmtWon(fee.lo) + (fee.hi && fee.hi !== fee.lo ? ' ~ ' + fmtWon(fee.hi) : '') +
        (fee.est ? ' · ' + esc(fee.est) : '') + (fee.part ? ' · ' + esc(fee.part) : '') +
        (fee.t && fee.t.length ? ' · ' + fee.t.map(function (t) { return esc(t[0]) + ' ' + t[1]; }).join(', ') : '') +
        (fee.orgs ? '<div class="cp-note">' + esc(fee.orgs) + '</div>' : '') + '</div>';
    }
    if (c._arts.length) {
      detail += '<div class="cp-sec"><b>뉴스 매칭 기사 ' + c._arts.length + '건</b><div class="comp-arts">' + c._arts.slice(0, 20).map(function (a) {
        return '<div class="comp-art"><a href="' + esc(safeUrl(a.url)) + '" target="_blank" rel="noopener noreferrer">' + esc(a.t) + '</a>' +
          '<span class="ca-meta">' + esc(fmtTs(a.ts)) + ' · ' + esc(a.u) + '</span></div>';
      }).join('') + '</div></div>';
    }
    if (!detail) detail = '<div class="cp-note">연결된 단체·기사·회비 정보가 아직 없습니다.</div>';
    return '<article class="comp-card">' +
      '<div class="comp-head"><span class="comp-name"><a class="pf-link" href="#company/' + encodeURIComponent(c.n) + '">' + esc(c.n) + '</a></span>' +
      (n ? '<span class="tier">뉴스 ' + n.n + '건' + (n.high ? ' · HIGH ' + n.high : '') + '</span>' : '') + '</div>' +
      '<div class="comp-stats"><span class="comp-count">' + c.orgN + '<small>단체 연결</small></span>' +
      (n ? '<span class="comp-high">' + n.n + '건 매칭</span>' : '') + '</div>' +
      (chips ? '<div class="chips">' + chips + (moreN > 0 ? '<span class="chip plain">+' + moreN + '</span>' : '') + '</div>' : '') +
      '<details class="comp-details"><summary>' + (c.o.length ? '연결 · 관계 · 출처 보기' : '뉴스 매칭 기사 보기') + '</summary><div class="cp-body">' + detail + '</div></details>' +
      '</article>';
  }

  function renderCompanies() {
    var f = state.comp;
    var list = filteredCompanies();
    var shown = Math.min(list.length, f.page * f.size);
    $('#company-grid').innerHTML = shown ? list.slice(0, shown).map(companyCard).join('') : '<div class="empty">조건에 맞는 기업이 없습니다.</div>';
    $('#comp-count').innerHTML = '<b>' + fmtInt(list.length) + '</b>곳 대상 · ' + fmtInt(shown) + '곳 표시 · 전체 ' + COMP_ALL.length + '곳';
    var more = $('#comp-more');
    if (list.length > shown) { more.hidden = false; more.textContent = '더 보기 — ' + fmtInt(list.length - shown) + '곳 남음'; }
    else more.hidden = true;
  }

  document.addEventListener('click', function (e) {
    var org = e.target.closest('#company-grid [data-org]');
    if (org) { e.preventDefault(); openOrg(org.getAttribute('data-org')); }
  });

  /* =============================================================== 07 · INSIGHTS */
  function initInsights() {
    var ins = DATA.insights;
    var c = DATA.meta.counts;
    $('#insights-head-stats').innerHTML = statHtml([
      { n: fmtInt(ins.meta.currentArticles), l: '뉴스', m: 'news.total' },
      { n: fmtInt(ins.meta.currentBills), l: '의안', m: 'bills.total' },
      { n: fmtInt(ins.meta.currentStances), l: '입장 후보', m: 'stances.total' },
      { n: fmtInt(c.portfolioCompanies), l: '기업 포트폴리오', m: 'portfolio.companies' }
    ]);

    var h = '';
    h += '<div class="ins-note"><b>기준</b> · ' + esc(ins.meta.basis) + ' · ' + esc(ins.meta.note) + '</div>';

    h += '<div class="ins-kpis">' + ins.kpis.map(function (k) {
      return '<div class="ins-kpi"><b>' + esc(k.v) + '</b><span>' + esc(k.l) + '</span><small>' + esc(k.s) + '</small></div>';
    }).join('') + '</div>';

    var maxAll = 1; ins.trend.forEach(function (t) { if (t.all > maxAll) maxAll = t.all; });
    h += '<section class="ins-sec"><h3>1 · 규제 트렌드 — 최신 런 점유율 배수</h3>' +
      '<p class="ins-lead">전체 3,406건 점유율 ÷ 최신 런(' + fmtInt(ins.latestRun.articles) + '건) 점유율. 1.2배 이상이면 급증 신호, 0.6배 이하면 감소. (태그는 자동 추출 · 근사 대응)</p>' +
      '<div class="ins-bars">' + ins.trend.map(function (t) {
        var w = Math.max(4, Math.round(t.all / maxAll * 100));
        var hot = t.ratio >= 1.2 ? ' hot' : (t.ratio <= 0.6 ? ' cold' : '');
        return '<div class="ins-bar-row' + hot + '"><span class="ib-name">' + esc(t.ko) + '</span>' +
          '<span class="ib-n">' + fmtInt(t.all) + '건 · 최신 ' + fmtInt(t.latest) + '</span>' +
          '<span class="ib-x">×' + t.ratio.toFixed(2) + '</span>' +
          '<span class="ib-bar"><i style="width:' + w + '%"></i></span></div>';
      }).join('') + '</div>' +
      '<div class="ins-chips">' + Object.keys(ins.latestRun.issues || {}).sort(function (a, b) { return ins.latestRun.issues[b] - ins.latestRun.issues[a]; }).slice(0, 5).map(function (k) {
        return '<span class="chip issue">최신 런 ' + esc(k) + ' ' + ins.latestRun.issues[k] + '건</span>';
      }).join('') + '</div></section>';

    var sg = ins.bills.stageGroup || {};
    var pr = ins.bills.procResults || {};
    h += '<section class="ins-sec"><h3>2 · 입법 교착 — 계류 78.6%</h3>' +
      '<div class="ins-grid4">' + Object.keys(sg).map(function (k) {
        return '<div class="ins-box"><b>' + fmtInt(sg[k]) + '</b><span>' + esc(k) + '</span></div>';
      }).join('') + '</div>' +
      '<p class="ins-lead">처리 678건의 내역 — 대안반영폐기 ' + fmtInt(pr['대안반영폐기'] || 0) + ' · 수정가결 ' + fmtInt(pr['수정가결'] || 0) + ' · 원안가결 ' + fmtInt(pr['원안가결'] || 0) + ' · 철회 ' + fmtInt(pr['철회'] || 0) + '. 의안 이슈 태그 공백 ' + fmtInt(ins.bills.noIssueTags) + '건 / ' + fmtInt(ins.bills.total) + '건 (' + (ins.bills.noIssueTags / ins.bills.total * 100).toFixed(1) + '%).</p>' +
      '<div class="ins-table"><div class="ins-tr ins-th"><span>위원회</span><span>의안</span><span>계류</span></div>' + ins.bills.committees.map(function (x) {
        return '<div class="ins-tr"><span>' + esc(x.name) + '</span><span>' + fmtInt(x.total) + '</span><span>' + fmtInt(x.pending) + '</span></div>';
      }).join('') + '</div></section>';

    h += '<section class="ins-sec"><h3>3 · 단체 허브 — 뉴스 × 입장 × 쟁점</h3>' +
      '<div class="ins-table"><div class="ins-tr ins-th"><span>단체</span><span>뉴스</span><span>입장</span><span>쟁점</span></div>' + ins.hubs.map(function (x) {
        return '<div class="ins-tr"><span>' + esc(x.org) + '</span><span>' + fmtInt(x.news) + '</span><span>' + fmtInt(x.stance) + '</span><span>' + x.issues + '</span></div>';
      }).join('') + '</div>' +
      '<p class="ins-lead">3개 이상 쟁점에 입장을 낸 단체 ' + (ins.stances.orgsSpanning3plus || 0) + '곳 · 서로 다른 쟁점에서 찬반을 함께 낸 단체 ' + esc((ins.stances.orgsBothSides || []).join(', ')) + '</p></section>';

    h += '<section class="ins-sec"><h3>4 · 기업 집중 — 상위 4곳이 24.4%</h3>' +
      '<div class="ins-table"><div class="ins-tr ins-th"><span>기업</span><span>링크</span><span>쟁점 수</span></div>' + (ins.companies.top20 || []).slice(0, 15).map(function (x) {
        return '<div class="ins-tr"><span>' + esc(x.company) + '</span><span>' + fmtInt(x.links) + '</span><span>' + (x.n_issues || 0) + '</span></div>';
      }).join('') + '</div>' +
      '<p class="ins-lead">링크 분포: ' + ins.companies.hist.map(function (x) { return x.links + '건 ' + x.count + '곳'; }).join(' · ') + ' — 114곳 중 87곳(76.3%)이 링크 2건 이하.</p></section>';

    h += '<section class="ins-sec"><h3>5 · 태그 매핑 공백 — 자동 조인 키가 없다</h3>' +
      '<p class="ins-lead">뉴스 한글 15태그 ↔ 의안·입장 영문 17/18태그. 뉴스만 있고 의안·입장 태그가 없는 항목: <b>' + esc((ins.tagmapGaps.newsOnly || []).join(', ') || '없음') + '</b> · 의안·입장에만 있는 태그: <b>' + esc((ins.tagmapGaps.billsStanceOnly || []).join(', ') || '없음') + '</b> · 어느 쪽에도 없는 태그: <b>' + esc((ins.tagmapGaps.neverTagged || []).join(', ') || '없음') + '</b>.</p>' +
      '<div class="ins-table ins-tagmap"><div class="ins-tr ins-th"><span>태그</span><span>뉴스</span><span>의안</span><span>입장</span></div>' + (ins.tagmap || []).map(function (t) {
        var gap = (!t.news && (t.bills || t.stances)) || (!t.bills && !t.stances && t.news) ? ' gap' : '';
        return '<div class="ins-tr' + gap + '"><span>' + esc(t.ko) + ' <code>' + esc(t.slug) + '</code></span><span>' + fmtInt(t.news) + '</span><span>' + fmtInt(t.bills) + '</span><span>' + fmtInt(t.stances) + '</span></div>';
      }).join('') + '</div>' +
      '<p class="ins-lead">단체 DB 부모 쟁점 373개는 뉴스·의안·입장 어느 태그와도 아직 매핑되지 않았습니다 — 횡단 수치는 근사 대응입니다.</p></section>';

    h += '<section class="ins-sec"><h3>6 · 사각지대 8</h3><ol class="ins-list">' + (ins.gaps || []).map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('') + '</ol></section>';
    h += '<section class="ins-sec"><h3>7 · 에디토리얼 훅</h3><ol class="ins-list">' + (ins.reading || []).map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('') + '</ol></section>';
    h += '<section class="ins-sec"><h3>주의 · 한계</h3><ul class="ins-list">' + (ins.caveats || []).map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('') + '</ul></section>';

    $('#insights-body').innerHTML = h;
  }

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
      var rgb = LINK_RGB[l.k] || '124,122,116';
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
      ctx.fillStyle = TYPE_COLOR[n.t] || '#111111';
      ctx.fill();
      if (n.id === G.selected) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 3 / k, 0, Math.PI * 2);
        ctx.strokeStyle = '#111111';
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
        ctx.fillStyle = '#111111';
        ctx.fillText(label, nn.x, ty);
      } else {
        ctx.textAlign = 'left';
        var tx = nn.x + nn.r + 4 / k, ly = nn.y + 0.5 / k;
        ctx.lineWidth = 3 / k; ctx.strokeStyle = 'rgba(251,249,243,0.92)';
        ctx.strokeText(label, tx, ly);
        ctx.fillStyle = isFocus ? '#111111' : (nn.t === 'org' ? '#111111' : (nn.t === 'company' ? '#4F3DC8' : '#057A39'));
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
      detailEl.innerHTML = '<div class="gd-empty">노드를 클릭하면 여기에 정보와 연결이 표시됩니다.<br><br>굵은 원일수록 연결이 많은 쟁점, 라벤더는 단체, 에메랄드는 기업, 짙은 초록은 의안입니다.</div>';
      return;
    }
    var m = n.m || {};
    var html = '<div class="gd-type" style="color:' + (TYPE_COLOR[n.t] || '#111111') + '">' + TYPE_KO[n.t] + '</div>';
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
          return '<button type="button" data-node="' + esc(x.n.id) + '"><span><i class="gd-dot" style="background:' + (TYPE_COLOR[x.n.t] || '#787872') + '"></i>' + esc(x.n.l) + '</span><span class="w">' + x.w + '</span></button>';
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
