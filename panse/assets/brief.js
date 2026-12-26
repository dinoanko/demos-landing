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

  var state = { chip: '', urg: 'HM', q: '', page: 1, size: 10, pickOpen: false, wkLabel: '' };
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
    function mini(key, val) { return '<button type="button" class="mini-m" data-metric="' + key + '" data-value="' + esc(val) + '" title="지표 설명 보기">' + esc(val) + '</button>'; }
    var items = [
      { m: 'news.total', href: '#radar', n: num(c.articles), l: '규제 뉴스', sub: 'High ' + mini('news.high', num(c.high)) + ' · Med ' + mini('news.med', num(c.med)) + ' · Low ' + mini('news.low', num(c.low)) },
      { m: 'bills.total', href: '#bills', n: num(c.bills), l: '의안·입법', sub: '계류 ' + mini('bills.pending', num(pending)) + ' · 본회의 ' + mini('bills.plenary', num(plenary)) + ' · 대안반영폐기(흡수) ' + mini('bills.daan', num(daan)) },
      { m: 'orgs.total', href: '#orgs', n: num(c.orgs), l: '단체 DB', sub: '검증 완료 ' + mini('orgs.verified', num(c.orgsVerifDone)) + ' · 홈페이지 ' + mini('orgs.website', num(c.orgsWithWebsite)) },
      { m: 'portfolio.companies', href: '#companies', n: num(c.portfolioCompanies), l: '기업 포트폴리오', sub: '단체-기업 ' + mini('portfolio.pairs', num(c.portfolioPairs)) + '쌍 · 뉴스 매칭 ' + mini('companies.news', num(c.companies)) + '곳' },
      { m: 'ledger.merged', href: '#shifts', n: num(c.ledgerMerged), l: '입장 원장', sub: '반전 검수 ' + mini('shifts.audit', num(c.shifts || ((c.auditConfirmed || 0) + (c.auditCandidate || 0) + (c.auditExcluded || 0)))) + ' (확정 ' + mini('shifts.confirmed', num(c.auditConfirmed || 0)) + ' · 후보 ' + mini('shifts.candidate', num(c.auditCandidate || 0)) + ')' },
      { m: 'quad.edges', href: '#quad', n: num(edgeTotal), l: '4축 6쌍 간선', sub: '여섯 쌍 본간선 합 · 후보층 별도' }
    ];
    host.innerHTML = '<div class="summary-strip-inner">' + items.map(function (it) {
      return '<div class="ss-item"><button type="button" class="ss-n metric-num" data-metric="' + it.m + '" data-value="' + esc(it.n) + '" title="지표 설명 보기">' + esc(it.n) + '</button>' +
        '<a class="ss-l" href="' + it.href + '" title="' + esc(it.l) + ' 탭으로 이동">' + esc(it.l) + '</a>' +
        '<span class="ss-s">' + it.sub + '</span></div>';
    }).join('') + '</div>';
  }

  /* ---------------- 트렌드 키워드 칩 바 ---------------- */
  function renderChips() {
    var host = document.getElementById('brief-chips');
    if (!host) return;
    var trends = CTX.ins.trend || [];
    host.innerHTML = '<span class="bwk">트렌드 키워드로 좁히기</span>' +
      '<button type="button" class="bchip' + (state.chip === '' ? ' active' : '') + '" data-chip="">전체 <span class="c" data-metric="trend.all" data-value="' + trends.length + '" title="지표 설명 보기">' + trends.length + '</span></button>' +
      trends.map(function (t) {
        return '<button type="button" class="bchip' + (state.chip === t.slug ? ' active' : '') + '" data-chip="' + esc(t.slug) + '">' + esc(t.ko) +
          '<span class="r">×' + esc(t.ratio) + '</span><span class="c" data-metric="trend" data-slug="' + esc(t.slug) + '" data-ko="' + esc(t.ko) + '" data-value="' + esc(num(t.latest)) + '" data-ratio="' + esc(t.ratio) + '" title="지표 설명 보기 — 클릭하면 정의와 샘플">' + num(t.latest) + '건</span></button>';
      }).join('');
  }

  /* ---------------- 오늘의 픽 — 20~30개 흐르는 레일 (핵심 한 줄 헤드라인) ---------------- */
  var PICKS = [];
  var WEEKS = [];
  var SLBL = { for: '찬성', conditional_for: '조건부 찬성', concern: '우려', against: '반대', neutral: '중립' };
  var WLBL = { '찬성': 'for', '조건부 찬성': 'conditional_for', '수정요구': 'concern', '반대': 'against', '건의': 'propose', '모니터링': 'monitor', '동향': 'monitor' };
  var W_W = { '반대': 5, '수정요구': 4, '찬성': 3, '모니터링': 2, '건의': 1 };
  var STOPW = {};
  '정부 국회 기업 산업 시장 경제 내년 올해 오늘 이번 규제 법안 관련 대한 위한 통해 발의 대표발의 입법예고 개정 시행령 위원회 협회 기자 전체 뉴스 속보 종합 단독 사설 민생 정치 사회 국민'.split(' ').forEach(function (w) { STOPW[w] = 1; });
  var NEWS_NOISE = ['시의회', '구의회', '정례회', '인사청문', '특검', '탄핵', '사설', '특징주', '마켓톡스', '증시', '뉴스새벽배송', '오늘장', '여론조사', '칼럼', '구청장', '군수', '경찰서', '소방서', '대학교', '캠퍼스', '축제', '선거', '후보', '수상', '취업'];
  var NEWS_BOOST = ['규제', '개정', '시행령', '시행규칙', '과징금', '제재', '입법', '법안', '발의', '협회', '공정위', '개인정보', '반도체', '수출통제', '일몰', '행정예고', '고시', '처분', '위반', '불공정', '담합', '보호', '피해', '유출', '침해', '기준', '요건'];
  var BILL_WORDS = ['의료', '경찰', '출입국', '표시·광고', '방송', '건설', '항공', '주민등록', '형법', '소송', '재해', '보험', '노동', '개인정보', '디지털', '금융', '환경', '에너지', '교육', '보건', '아동', '장애', '고용'];

  function tidy(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function clip(s, n) { s = tidy(s); return s.length > n ? s.slice(0, n - 1).replace(/[\s,·…]+$/, '') + '…' : s; }
  function day2(iso) { return String(iso || '').slice(5, 10).replace('-', '.'); }
  function kstDay(ms) { return new Date(ms + 9 * 3600 * 1000).toISOString().slice(0, 10); }
  function addDay(iso, n) { return kstDay(Date.parse(iso + 'T00:00:00+09:00') + n * 86400000); }
  function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
  function contentTokens(t) {
    var out = {};
    tidy(t).replace(/[^0-9A-Za-z가-힣\s]/g, ' ').split(/\s+/).forEach(function (w) {
      if (w.length >= 2 && !STOPW[w]) out[w] = 1;
    });
    return out;
  }
  function shareTokens(a, b) { var n = 0; for (var k in a) if (b[k]) n++; return n; }

  var EVENT_W = { '제재/조사': 8, '입법/시행령': 4, '정책/보도자료': -6, '성명/의견서': -3, '세미나/토론회': -8, '일반뉴스': -4 };
  function newsScore(a) {
    var s = (Number(a.sc) || 0) * 10 + (EVENT_W[a.e] || 0), t = a.t || '';
    NEWS_BOOST.forEach(function (k) { if (t.indexOf(k) >= 0) s += 3; });
    NEWS_NOISE.forEach(function (k) { if (t.indexOf(k) >= 0) s -= 50; });
    if (t.indexOf('입법예고') >= 0) s -= 100;
    if ((a.iss || []).length) s += 15;
    return s;
  }
  function billSalience(b) {
    var t = b.title || '', s = 0;
    BILL_WORDS.forEach(function (k) { if (t.indexOf(k) >= 0) s += 10; });
    return s;
  }
  function billHeadline(b) {
    var t = tidy(b.title);
    if ((b.stage || '').indexOf('입법예고') === 0) {
      return (b.proposer || b.committee || '정부') + ', 「' + t.replace(/\s*재?입법예고\s*$/, '') + '」 입법예고';
    }
    var isAmend = /일부개정법률안\s*$/.test(t);
    var core = t.replace(/\s*일부개정법률안\s*$/, '').replace(/\s*법률안\s*$/, '');
    var kind = isAmend ? '개정안' : '법안';
    var who = b.proposer === '정부' ? '정부' : ((b.proposer || '') + ' 의원');
    return who + ', 「' + core + '」 ' + kind + ' 발의';
  }

  function buildPicks() {
    var snapMs = Date.parse(CTX.meta.snapshotIso || CTX.meta.generatedAt || '') || Date.now();
    var DAY0 = kstDay(snapMs);
    var snapKey = String(CTX.meta.snapshotIso || '').slice(0, 16);
    var from2 = addDay(DAY0, -1);
    var out = [];

    /* ① High 규제 뉴스 — 최근 2일, 쟁점 태그 있음, 점수순 · 같은 사건은 한 장만 */
    var news = CTX.news.filter(function (a) {
      var d = String(a.ts || '').slice(0, 10);
      if (a.u !== 'High') return false;
      if (d < from2 || d > DAY0) return false;
      if (snapKey && String(a.ts || '').slice(0, 16) > snapKey) return false;
      return (a.iss || []).length > 0;
    });
    news.sort(function (x, y) { return newsScore(y) - newsScore(x) || String(y.ts).localeCompare(String(x.ts)); });
    var taken = [];
    news.forEach(function (a) {
      if (taken.length >= 12) return;
      var A = contentTokens(a.t);
      if (taken.some(function (p) { return shareTokens(A, contentTokens(p.t)) >= 2; })) return;
      taken.push(a);
    });
    taken.forEach(function (a) {
      out.push({
        cls: 'news', cat: 'HIGH 뉴스', head: clip(a.t, 96),
        why: 'High 신호 · ' + (a.e || '뉴스') + ((a.iss || []).length ? ' · ' + a.iss.join(' · ') : ''),
        src: a.o || '', date: day2(a.ts), href: a.url, iss: a.iss || []
      });
    });

    /* ② 입법예고 — 부처별 1장 */
    var notices = CTX.bills.filter(function (b) { return (b.stage || '').indexOf('입법예고') === 0 && b.date >= from2; });
    notices.sort(function (x, y) {
      var sx = ((x.issues || []).length ? 20 : 0) + (x.title.indexOf('시행령') >= 0 ? 5 : 0);
      var sy = ((y.issues || []).length ? 20 : 0) + (y.title.indexOf('시행령') >= 0 ? 5 : 0);
      return sy - sx || String(y.date).localeCompare(String(x.date)) || String(x.no || '').localeCompare(String(y.no || ''));
    });
    var seenDept = {}, nNotice = 0;
    notices.forEach(function (b) {
      if (nNotice >= 4) return;
      var dept = b.proposer || b.committee || '';
      if (seenDept[dept]) return;
      seenDept[dept] = 1; nNotice++;
      out.push({
        cls: 'notice', cat: '입법예고', head: billHeadline(b),
        why: '정부 입법예고 의견 수렴 · ' + (b.no || '') + ' · 소관 ' + dept,
        src: dept, date: day2(b.date), href: b.url, iss: b.issues || []
      });
    });

    /* ③ 의안 발의 — 최근 발의, 발의자별 1장 */
    var sobi = CTX.bills.filter(function (b) { return b.stage === '계류의안' && b.date >= from2 && b.proposer && b.proposer !== '정부'; });
    sobi.sort(function (x, y) {
      return billSalience(y) - billSalience(x) || String(y.date).localeCompare(String(x.date)) || String(x.no || '').localeCompare(String(y.no || ''));
    });
    var seenProp = {}, nBill = 0;
    sobi.forEach(function (b) {
      if (nBill >= 4) return;
      if (seenProp[b.proposer]) return;
      seenProp[b.proposer] = 1; nBill++;
      out.push({
        cls: 'bill', cat: '의안 발의', head: billHeadline(b),
        why: '최신 발의 · 국회 의안정보시스템' + (b.no ? ' · 의안번호 ' + b.no : ''),
        src: (b.proposer || '') + ' 의원', date: day2(b.date), href: b.url, iss: b.issues || []
      });
    });

    /* ④ 단체 상세 포인트 — 반대 2 · 수정요구 2 · 건의 2 (단체별 1장) */
    var from5 = addDay(DAY0, -5);
    var orows = (CTX.orgIssues.rows || []).filter(function (r) { return r[7] && r[7] >= from5 && r[7] <= DAY0; });
    orows = orows.slice().sort(function (a, b) {
      return (W_W[b[3]] || 0) - (W_W[a[3]] || 0) || String(b[7]).localeCompare(String(a[7]));
    });
    var quota = { '반대': 2, '수정요구': 2, '건의': 2 };
    var usedOrg = {};
    Object.keys(quota).forEach(function (lab) {
      var c = 0;
      orows.forEach(function (r) {
        if (c >= quota[lab] || r[3] !== lab || usedOrg[r[0]]) return;
        usedOrg[r[0]] = 1; c++;
        var p = CTX.orgIssues.parents[r[1]];
        var parts = [];
        if (r[5]) parts.push('대상 ' + r[5]);
        if (p && p.name && p.name !== r[5]) parts.push('쟁점 ' + p.name);
        out.push({
          cls: 'org', cat: '단체 ' + r[3], head: r[0] + ', “' + clip(r[2], 42) + '” ' + r[3],
          why: parts.join(' · ') || '단체 DB 쟁점 원장',
          src: '단체 DB 쟁점 원장 · ' + (r[8] || '출처'), date: day2(r[7]), href: r[6], iss: []
        });
      });
    });

    /* ⑤ 최신 단체 입장 — 최근 3일, 비중립, 단체별 1장 */
    var from3 = addDay(DAY0, -2);
    var sts = (CTX.stances.stances || []).filter(function (s) {
      var q = tidy(s.quote);
      var orgHint = ['노조', '노총', '연맹', '지부', '조합'].some(function (k) { return (s.org || '').indexOf(k) >= 0; });
      if (q.indexOf('노조') >= 0 && !orgHint) return false;
      return s.date >= from3 && s.label !== 'neutral' && q.length <= 120 && q.indexOf('팟캐스트') < 0 && q.indexOf('유튜브') < 0;
    });
    sts = sts.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    var usedSt = {}, nSt = 0;
    sts.forEach(function (s) {
      if (nSt >= 3 || usedSt[s.org]) return;
      usedSt[s.org] = 1; nSt++;
      out.push({
        cls: 'stance', cat: '단체 입장 · ' + (SLBL[s.label] || s.label), head: clip(s.quote, 96),
        why: s.org + ' · ' + (s.issue || '') + (s.billRef ? ' · ' + s.billRef : ''),
        src: '파이프라인 4요소 입장 · ' + (hostOf(s.url) || '원문'), date: day2(s.date), href: s.url, iss: s.issue ? [s.issue] : []
      });
    });

    PICKS = out;
  }

  function pickMatchesChip(p, slug) {
    var tr = (CTX.ins.trend || []).filter(function (t) { return t.slug === slug; })[0];
    var ko = issueKoOf(slug) || (tr ? tr.ko : '');
    var keys = [ko, tr ? tr.ko : ''].filter(function (k, i, a) { return k && a.indexOf(k) === i; });
    return (p.iss || []).some(function (i) {
      return keys.some(function (k) { return i === k || i.indexOf(k) === 0 || k.indexOf(i) === 0; });
    });
  }

  function pickCardHTML(p, idx) {
    var ext = /^https?:\/\//i.test(p.href || '');
    return '<a class="pk-card pk-' + esc(p.cls) + '" href="' + esc(safeUrl(p.href)) + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' +
      '<div class="pk-top"><span class="pk-cat pk-cat-' + esc(p.cls) + '">' + esc(p.cat) + '</span><span class="pk-date">' + esc(p.date) + '</span></div>' +
      '<h3 class="pk-h">' + esc(p.head) + '</h3>' +
      '<p class="pk-why"><b>왜 지금</b>' + esc(p.why) + '</p>' +
      '<div class="pk-src"><span>' + esc(p.src) + '</span><span class="pk-no">' + (idx + 1 < 10 ? '0' : '') + (idx + 1) + '</span></div>' +
      '</a>';
  }

  function renderPicks() {
    var host = document.getElementById('brief-picks');
    if (!host) return;
    var list = state.chip ? PICKS.filter(function (p) { return pickMatchesChip(p, state.chip); }) : PICKS;
    host.className = 'pk-rail' + (state.pickOpen ? ' open' : '');
    host.innerHTML = list.length ? list.map(pickCardHTML).join('') : '<div class="empty">이 키워드에 해당하는 오늘의 픽이 없습니다. <button type="button" class="text-btn" data-chip="">전체 보기</button></div>';
    var count = document.getElementById('brief-pick-count');
    if (count) {
      if (state.chip) count.innerHTML = '<button type="button" class="metric-num" data-metric="brief.picks" data-value="' + list.length + '" title="지표 설명 보기">' + list.length + '</button> / ' + PICKS.length + '개 · 키워드 필터';
      else count.innerHTML = '<button type="button" class="metric-num" data-metric="brief.picks" data-value="' + PICKS.length + '" title="지표 설명 보기">' + PICKS.length + '</button>개 카드';
    }
    var tg = document.getElementById('pk-toggle');
    if (tg) { tg.hidden = list.length === 0; tg.textContent = state.pickOpen ? '레일로 접기' : '전체 펼치기'; }
  }

  /* ---------------- 주간 상세 포인트 — 3행 흐르는 그리드 ---------------- */
  function buildWeeks() {
    var snapMs = Date.parse(CTX.meta.snapshotIso || CTX.meta.generatedAt || '') || Date.now();
    var DAY0 = kstDay(snapMs);
    var from7 = addDay(DAY0, -7);
    var seen = {}, capped = {}, out = [];
    var rows = (CTX.orgIssues.rows || []).filter(function (r) { return r[7] && r[7] >= from7 && r[7] <= DAY0; });
    rows = rows.slice().sort(function (a, b) {
      return (W_W[b[3]] || 0) - (W_W[a[3]] || 0) || String(b[7]).localeCompare(String(a[7]));
    });
    for (var i = 0; i < rows.length && out.length < 36; i++) {
      var r = rows[i];
      var key = r[0] + '|' + tidy(r[2]).replace(/[\s·.,'"“”‘’()\-–—]/g, '');
      if (seen[key]) continue;
      seen[key] = 1;
      if ((capped[r[0]] || 0) >= 4) continue;
      capped[r[0]] = (capped[r[0]] || 0) + 1;
      var p = CTX.orgIssues.parents[r[1]];
      out.push({ label: r[3], org: r[0], point: tidy(r[2]), rule: r[5] || '', parent: p ? p.name : '', date: r[7], url: r[6], srcType: r[8] || '출처', law: p ? p.law : '' });
    }
    WEEKS = out;
  }

  function weekCardHTML(w) {
    var ext = /^https?:\/\//i.test(w.url || '');
    var lk = WLBL[w.label] || 'concern';
    return '<a class="wk-card wk-' + esc(lk) + '" href="' + esc(safeUrl(w.url)) + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' +
      '<div class="wk-top"><span class="label-pill lp-' + esc(lk) + '">' + esc(w.label) + '</span>' +
      (w.parent ? '<span class="wk-parent" title="' + esc(w.parent) + '">' + esc(clip(w.parent, 22)) + '</span>' : '') +
      '<span class="wk-date">' + esc(day2(w.date)) + '</span></div>' +
      '<h3 class="wk-h">' + esc(w.org) + ', “' + esc(clip(w.point, 44)) + '” ' + esc(w.label) + '</h3>' +
      '<p class="wk-why"><b>대상</b>' + esc(clip(w.rule || w.law || w.parent || '단체 DB 쟁점 원장', 44)) + '</p>' +
      '<div class="wk-src">' + esc(w.srcType) + ' · ' + esc((w.org || '').length > 14 ? w.org.slice(0, 13) + '…' : w.org) + '</div>' +
      '</a>';
  }

  function renderWeeks() {
    var host = document.getElementById('brief-weekly');
    if (!host) return;
    var list = state.wkLabel ? WEEKS.filter(function (w) { return w.label === state.wkLabel; }) : WEEKS;
    host.innerHTML = list.length ? list.map(weekCardHTML).join('') : '<div class="empty">해당하는 상세 포인트가 없습니다.</div>';
    var sub = document.getElementById('brief-week-sub');
    if (sub) sub.textContent = (state.wkLabel ? state.wkLabel + ' ' + list.length + '건' : '전체 ' + WEEKS.length + '개 포인트') + ' · 3행 흐르는 그리드 — 좌우로 스크롤';
    var chips = document.querySelectorAll('#brief-week-chips [data-wl]');
    for (var i = 0; i < chips.length; i++) chips[i].classList.toggle('active', (chips[i].getAttribute('data-wl') || '') === (state.wkLabel || ''));
  }

  function renderWeekChips() {
    var host = document.getElementById('brief-week-chips');
    if (!host) return;
    var order = ['반대', '수정요구', '찬성', '모니터링', '건의'];
    var cnt = {}; WEEKS.forEach(function (w) { cnt[w.label] = (cnt[w.label] || 0) + 1; });
    host.innerHTML = '<button type="button" class="wk-chip' + (state.wkLabel ? '' : ' active') + '" data-wl="">전체 ' + WEEKS.length + '</button>' +
      order.filter(function (k) { return cnt[k]; }).map(function (k) {
        return '<button type="button" class="wk-chip" data-wl="' + esc(k) + '">' + esc(k) + ' ' + cnt[k] + '</button>';
      }).join('');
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
      '<div class="rk"><button type="button" class="rk-num metric-num" data-metric="bills.total" data-value="' + num(CTX.bills.length) + '" title="지표 설명 보기">' + num(CTX.bills.length) + '</button><span>발의·접수</span></div>' +
      '<div class="rk"><button type="button" class="rk-num metric-num" data-metric="bills.pending" data-value="' + num(k.pending) + '" title="지표 설명 보기">' + num(k.pending) + '</button><span>계류</span></div>' +
      '<div class="rk"><button type="button" class="rk-num metric-num" data-metric="bills.plenary" data-value="' + num(k.plenary) + '" title="지표 설명 보기">' + num(k.plenary) + '</button><span>본회의</span></div>' +
      '<div class="rk acc"><button type="button" class="rk-num metric-num" data-metric="bills.daan" data-value="' + num(k.daan) + '" title="지표 설명 보기">' + num(k.daan) + '</button><span>대안반영폐기 (흡수)</span></div>' +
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
        return '<li><a href="#bill/' + enc(b.id) + '">' + esc(billHeadline(b)) + '</a><span class="rb-meta">' + [b.stage || '단계 미상', b.committee, day(b.date)].filter(Boolean).map(esc).join(' · ') + '</span></li>';
      }).join('') + '</ul></section>';
  }

  /* ---------------- 전체 렌더 ---------------- */
  function paintDynamic() {
    renderChips(); renderPicks(); state.page = 1; renderNews();
  }

  function build() {
    var root = document.getElementById('brief-root');
    if (!root) return;
    root.innerHTML =
      '<div class="brief-wrap">' +
      '<header class="brief-mast">' +
      '<div class="brief-eyebrow">PANSÉ BRIEF <span class="dot"></span> 오늘의 규제 픽 <span class="dot"></span> <span class="mut">스냅샷 <span id="brief-snap"></span></span></div>' +
      '<h1>오늘의 규제 픽 — <em>누가 · 무엇을 · 왜</em> 바꾸려는지, 한 줄로.</h1>' +
      '<p class="brief-sub">101개 공개 소스에서 자동 수집한 High 규제 뉴스 · 입법예고 · 의안 발의 · 단체 건의와 입장을 <b>누가 · 무엇을 · 왜 바꾸려는지</b> 한 줄 헤드라인으로 정리했습니다. 원문 법안명·기관·날짜·출처는 작은 글씨로 아래에 두었고, 모든 카드는 원문 출처 URL로 연결됩니다.</p>' +
      '</header>' +
      '<div class="brief-chips" id="brief-chips" role="group" aria-label="트렌드 키워드"></div>' +
      '<section aria-label="오늘의 픽"><div class="blk-head"><h2>오늘의 픽 — 지금 움직이는 규제·입법 신호</h2><span class="sub"><span id="brief-pick-count"></span> · 카드를 누르면 원문으로 이동</span></div>' +
      '<div class="pk-wrap"><div id="brief-picks" class="pk-rail"></div></div>' +
      '<div class="pk-foot"><span class="sub" id="pk-foot-sub"></span><button type="button" class="text-btn" id="pk-toggle">전체 펼치기</button></div></section>' +
      '<section aria-label="주간 상세 포인트"><div class="blk-head"><h2>주간 상세 포인트 — 이번 주 단체가 움직인 개별 조항</h2><span class="sub" id="brief-week-sub"></span></div>' +
      '<div class="brief-week-chips" id="brief-week-chips" role="group" aria-label="입장 라벨 필터"></div>' +
      '<div id="brief-weekly" class="wk-grid"></div></section>' +
      '<div class="bgov-layout"><section id="brief-news" aria-label="규제·입법 뉴스 피드"></section>' +
      '<aside class="brief-rail" id="brief-rail" aria-label="의안·입법 캘린더와 추적 스트립"></aside></div>' +
      '</div>';
    var snap = document.getElementById('brief-snap');
    if (snap) snap.textContent = CTX.meta.snapshotLabel || '';
    renderStrip();
    buildPicks();
    buildWeeks();
    var fc = { news: 0, notice: 0, bill: 0, org: 0, stance: 0 };
    PICKS.forEach(function (p) { fc[p.cls] = (fc[p.cls] || 0) + 1; });
    var foot = document.getElementById('pk-foot-sub');
    function pcat(cat, n) { return '<button type="button" class="mini-m" data-metric="brief.pickscat" data-cat="' + cat + '" data-value="' + n + '" title="지표 설명 보기">' + n + '</button>'; }
    if (foot) foot.innerHTML = 'HIGH 뉴스 ' + pcat('news', fc.news) + ' · 입법예고 ' + pcat('notice', fc.notice) + ' · 의안 발의 ' + pcat('bill', fc.bill) + ' · 단체 포인트 ' + pcat('org', fc.org) + ' · 단체 입장 ' + pcat('stance', fc.stance) + ' — 최근 2~5일 스냅샷 기준';
    renderWeekChips();
    paintDynamic();
    renderWeeks();
    renderRail();
  }

  function render() {
    if (BUILT) { return; }
    BUILT = true;
    Promise.all([get('meta'), get('news'), get('insights'), get('bills'), get('density'), get('quad'), get('org-issues'), get('stances')])
      .then(function (res) {
        CTX = {
          meta: res[0], ins: res[2], bills: res[3].bills || [], density: res[4], quad: res[5], orgIssues: res[6], stances: res[7],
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
    var tg = e.target.closest && e.target.closest('#pk-toggle');
    if (tg) { state.pickOpen = !state.pickOpen; renderPicks(); return; }
    var wl = e.target.closest && e.target.closest('#brief-week-chips [data-wl]');
    if (wl) { state.wkLabel = wl.getAttribute('data-wl') || ''; renderWeeks(); return; }
  });

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-chip]');
    if (!b) return;
    if (!document.getElementById('brief-root') || !b.closest('#brief-root')) return;
    var v = b.getAttribute('data-chip');
    state.chip = (state.chip === v) ? '' : v;
    paintDynamic();
  });

  window.PANSE_BRIEF = { render: render, picks: function () { return PICKS; } };
})();
