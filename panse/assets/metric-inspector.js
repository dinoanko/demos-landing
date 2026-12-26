/* 판세 지표 인스펙터 (Metric Inspector)
   텔레그램 Pansé #111 "모든 숫자들은 클릭했을 때 어떤 의미인지 알 수 있는 페이지들이 떠야해" (2026-12-26)
   window.PANSE_METRIC.open(metricKey, ctx) — 데스크톱 드로어 · 모바일 바텀시트
   지표명 · 현재 값 · 정의 · 산출식(분자/분모) · 원본 데이터 파일 · 기준 시각 · 한계/제외 범위
   · 실제 샘플 최대 20건(클릭 → 단체/의원/의안/뉴스 프로파일·드로어로 즉시 이동) · 원본 탭 바로 가기
   원칙: 공개 데이터 스냅샷만. 0·빈칸은 "없음"이 아니라 "미수집"일 수 있음을 정직하게 표기. */
(function () {
  'use strict';
  var V = window.PANSE_V || '';
  var CACHE = {};
  function get(name) {
    if (!CACHE[name]) {
      CACHE[name] = fetch('data/' + name + '.json' + (V ? '?v=' + V : ''), { cache: 'no-cache' })
        .then(function (r) { if (!r.ok) throw new Error(name + ' HTTP ' + r.status); return r.json(); })
        .catch(function (e) { delete CACHE[name]; throw e; });
    }
    return CACHE[name];
  }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(n) { return Number(n || 0).toLocaleString('en-US'); }
  function enc(s) { return encodeURIComponent(String(s)); }
  function shortTs(ts) { ts = String(ts || ''); return ts.length >= 16 ? ts.slice(5, 10).replace('-', '.') + ' ' + ts.slice(11, 16) : ts.slice(0, 10); }
  function day(d) { return String(d || '').slice(0, 10).replace(/-/g, '.'); }
  function uRank(u) { return u === 'High' ? 0 : (u === 'Med' ? 1 : 2); }
  function byTsDesc(a, b) { return String(b.ts || b.date || '').localeCompare(String(a.ts || a.date || '')); }

  /* ------------------------------------------------------------ 샘플 형식
     { t: 제목, s: 부제, k: 종류, id: 대상 }
     k: org | company | lawmaker | person | bill | issue | event | net | netgroups | pair | url | trend | none */
  function sNews(a) { return { t: a.t || '', s: [a.o, shortTs(a.ts), a.u].filter(Boolean).join(' · '), k: 'event', id: a.id }; }
  function sBill(b) { return { t: b.title || '', s: [b.stage, b.proposer, String(b.date || '').slice(0, 10)].filter(Boolean).join(' · '), k: 'bill', id: b.id }; }
  function sOrg(o, sub) { return { t: o.name || '', s: sub || '', k: 'org', id: o.oid || o.name }; }

  function sortedNews(d) {
    var arts = (d.news && d.news.articles || []).slice();
    arts.sort(function (a, b) { return (uRank(a.u) - uRank(b.u)) || String(b.ts || '').localeCompare(String(a.ts || '')); });
    return arts;
  }
  function sortedBills(d) {
    return (d.bills && d.bills.bills || []).slice().sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
  }
  function billCount(d, kind) {
    var b = (d.bills && d.bills.bills) || [], n = 0;
    b.forEach(function (x) { if (billKind(x) === kind) n++; });
    return n;
  }
  function orgCount(d, fn) {
    var o = (d.orgs && d.orgs.orgs) || [], n = 0;
    o.forEach(function (x) { if (fn(x)) n++; });
    return n;
  }
  function billKind(b) {
    var s = b.stage || '';
    if (s.indexOf('대안반영폐기') >= 0) return 'daan';
    if (s.indexOf('계류') === 0) return 'pending';
    if (s.indexOf('본회의') === 0) return 'plenary';
    if (s.indexOf('처리') === 0) return 'other';
    if (s.indexOf('입법예고') === 0) return 'notice';
    return 'seed';
  }
  function orgsSorted(d) {
    return ((d.orgs && d.orgs.orgs) || []).slice().sort(function (a, b) { return (a.rank || 99999) - (b.rank || 99999); });
  }
  function orgSub(o) { return [o.cluster, o.region, o.verif].filter(Boolean).join(' · '); }
  function portfolioCos(d) {
    var p = d.portfolio || {};
    var list = (p.companies || []).map(function (c) {
      var u = {}; (c.o || []).forEach(function (r) { u[r[0]] = 1; });
      return { n: c.n, orgN: Object.keys(u).length, rows: (c.o || []).length, o: c.o || [] };
    });
    list.sort(function (a, b) { return (b.orgN - a.orgN) || (b.rows - a.rows) || a.n.localeCompare(b.n, 'ko'); });
    return list;
  }
  function newsCompList(d) {
    return ((d.companies && d.companies.companies) || []).slice().sort(function (a, b) { return (b.n - a.n) || String(a.name).localeCompare(String(b.name), 'ko'); });
  }
  /* allmembers.js buildRows 와 같은 규칙 — 의원별 세미나 접점·연구단체/모임·2홉 여부 */
  function peopleRows(d) {
    var internal = d.internal || {}, sl = d['seminar-lobby'] || {}, lg = d['lawmaker-groups'] || {}, br = d['org-company-branches'] || {}, lxp = d.lawmakers || {};
    var lobby = sl.lawmakers || {};
    var persons = {}; (lxp.persons || []).forEach(function (p) { persons[p.name] = p; });
    var gcat = {}; (lg.groups || []).forEach(function (g) { gcat[g.id] = g.category || 'other'; });
    var grpBy = {};
    (lg.memberships || []).forEach(function (m) {
      var q = grpBy[m.name] || (grpBy[m.name] = { rg: 0, pc: 0, ex: 0, total: 0 });
      var c = gcat[m.gid] || 'other';
      if (c === 'research_group') q.rg++; else if (c === 'party_committee' || c === 'party_tf') q.pc++; else q.ex++;
      q.total++;
    });
    var BO = br.orgs || {}, BAL = (br.meta && br.meta.alias) || {};
    function hasBranch(n) { if (BO[n]) return true; var a = BAL[n]; return !!(a && BO[a]); }
    var twoBy = {};
    Object.keys(lobby).forEach(function (nm) {
      var ps = (lobby[nm] && lobby[nm].partners) || [];
      if (ps.some(function (p) { return p && p.k !== '의원' && hasBranch(p.n); })) twoBy[nm] = 1;
    });
    return (internal.lawmakers || []).map(function (m) {
      var nm = m.name, lob = lobby[nm] || null, per = persons[nm] || null;
      var sem = Number((lob && lob.host_total) || (per && per.seminar_host_edges) || 0);
      var g = grpBy[nm] || { rg: 0, pc: 0, ex: 0, total: 0 };
      return {
        name: nm, party: m.party || '', committee: m.committee || '', sem: sem,
        semSrc: lob && lob.host_total ? 'lobby' : (per && per.seminar_host_edges ? 'person' : 'none'),
        partnerN: (lob && lob.partners) ? lob.partners.length : 0,
        grp: g.total, rg: g.rg, pc: g.pc, ex: g.ex, two: !!twoBy[nm]
      };
    });
  }
  function findOrgNameIn(d, name) {
    /* 별칭(org-company-branches.meta.alias) 기준으로 이름 집합 만들기 */
    var names = [name];
    var br = d['org-company-branches']; var AL = (br && br.meta && br.meta.alias) || {};
    if (AL[name] && names.indexOf(AL[name]) < 0) names.push(AL[name]);
    Object.keys(AL).forEach(function (k) { if (AL[k] === name && names.indexOf(k) < 0) names.push(k); });
    return names;
  }
  function inNames(names, v) { return names.indexOf(String(v || '').trim()) >= 0; }

  /* ------------------------------------------------------------ 지표 사전 */
  var TAB_BRIEF = { hash: 'brief', label: '브리핑 탭으로 이동' };
  var SPECS = {

    /* ============ 브리핑 상단 요약 스트립 ============ */
    'news.total': {
      title: '규제 뉴스', unit: '건', deps: ['news', 'meta'],
      def: '101개 공개 소스(정부·공공 공식 15 · 언론사 RSS 43 · 구글뉴스 36 · 해외 규제 7)에서 자동 수집해 노이즈·무신호를 걸러내고 남은 규제 뉴스 스냅샷의 총 건수입니다. 한 기사가 여러 쟁점·단체·기업 태그를 가질 수 있고, 태그는 자동 추출입니다.',
      formula: '규제 뉴스 = news.json articles 길이(누적 스냅샷). 최신 회차: 수집 6,484건 → 노이즈·무신호 3,979건 제거 → 신규 통과 139건(H28 · M73 · L38).',
      frac: function (ctx, d) { var c = (d.meta || {}).counts || {}; return [['분자', '스냅샷에 남은 규제 뉴스 ' + num(c.articles) + '건'], ['분모', '없음 — 전수 스냅샷(표본 아님)']]; },
      sources: ['news.json', 'meta.json'],
      asOf: '2026-12-25 08:38 KST 스냅샷 (latestRun 종료 08:36 KST)',
      limits: [
        '노이즈·무신호 제거는 규칙 기반 자동 필터입니다 — 비규제 PR·MOU 기사 187건은 network_only로 Low 보존합니다.',
        '신호 등급 High·Med·Low는 자동 점수(sc) 기준 추정 분류입니다.',
        '단체·기업 엔티티 매칭은 자동이며 매칭이 비어 있는 기사가 있습니다.'
      ],
      value: function (ctx, d) { var c = (d.meta || {}).counts || {}; return { n: num(c.articles), unit: '건', sub: 'High ' + num(c.high) + ' · Med ' + num(c.med) + ' · Low ' + num(c.low) }; },
      samples: function (ctx, d) { return sortedNews(d).slice(0, 20).map(sNews); },
      tab: { hash: 'radar', label: '오늘의 쟁점 레이더 탭으로 이동' }
    },
    'news.high': {
      title: '규제 뉴스 High 신호', unit: '건', deps: ['news', 'meta'],
      def: '규제 뉴스 중 신호 등급이 High인 기사 수. 자동 점수·이벤트 유형(제재/조사·입법/시행령 등)이 높은 고신호로, 지금 움직이는 규제·입법 신호를 먼저 봅니다.',
      formula: 'High = news.json articles 중 u === "High"인 기사 수.',
      frac: function (ctx, d) { var c = (d.meta || {}).counts || {}; return [['분자', 'High 기사 ' + num(c.high) + '건'], ['분모', '규제 뉴스 전체 ' + num(c.articles) + '건']]; },
      sources: ['news.json', 'meta.json'], asOf: '2026-12-25 08:38 KST 스냅샷',
      limits: ['신호 등급은 자동 점수 규칙에 따른 추정 분류입니다.', 'High라도 규제 확정이 아니라 "신호"이며, 원문 출처 확인이 기준입니다.'],
      value: function (ctx, d) { var c = (d.meta || {}).counts || {}; return { n: num(c.high), unit: '건', sub: '전체 ' + num(c.articles) + '건 중 ' + (c.articles ? (c.high / c.articles * 100).toFixed(1) : 0) + '%' }; },
      samples: function (ctx, d) { return ((d.news || {}).articles || []).filter(function (a) { return a.u === 'High'; }).sort(byTsDesc).slice(0, 20).map(sNews); },
      tab: { hash: 'radar', label: '오늘의 쟁점 레이더 탭으로 이동' }
    },
    'news.med': {
      title: '규제 뉴스 Med 신호', unit: '건', deps: ['news', 'meta'],
      def: '신호 등급 Med 기사 수 — 규제 흐름에 닿지만 즉시 제재·입법 단계로 보기는 어려운 중간 신호입니다.',
      formula: 'Med = news.json articles 중 u === "Med"인 기사 수.',
      frac: function (ctx, d) { var c = (d.meta || {}).counts || {}; return [['분자', 'Med 기사 ' + num(c.med) + '건'], ['분모', '규제 뉴스 전체 ' + num(c.articles) + '건']]; },
      sources: ['news.json', 'meta.json'], asOf: '2026-12-25 08:38 KST 스냅샷',
      limits: ['신호 등급은 자동 점수 규칙에 따른 추정 분류입니다.'],
      value: function (ctx, d) { var c = (d.meta || {}).counts || {}; return { n: num(c.med), unit: '건', sub: '전체 ' + num(c.articles) + '건 중' }; },
      samples: function (ctx, d) { return ((d.news || {}).articles || []).filter(function (a) { return a.u === 'Med'; }).sort(byTsDesc).slice(0, 20).map(sNews); },
      tab: { hash: 'radar', label: '오늘의 쟁점 레이더 탭으로 이동' }
    },
    'news.low': {
      title: '규제 뉴스 Low 신호', unit: '건', deps: ['news', 'meta'],
      def: '신호 등급 Low 기사 수 — 일반 보도·행사 알림 등 규제 우선순위가 낮아 보존만 하는 기사입니다(네트워크 전용 PR·MOU 포함).',
      formula: 'Low = news.json articles 중 u === "Low"인 기사 수 (network_only 187건 포함).',
      frac: function (ctx, d) { var c = (d.meta || {}).counts || {}; return [['분자', 'Low 기사 ' + num(c.low) + '건'], ['분모', '규제 뉴스 전체 ' + num(c.articles) + '건']]; },
      sources: ['news.json', 'meta.json'], asOf: '2026-12-25 08:38 KST 스냅샷',
      limits: ['Low는 삭제하지 않고 네트워크 엣지 보존용으로 남긴 층입니다 — "무의미"의 판정이 아닙니다.'],
      value: function (ctx, d) { var c = (d.meta || {}).counts || {}; return { n: num(c.low), unit: '건', sub: 'network_only 187건 포함' }; },
      samples: function (ctx, d) { return ((d.news || {}).articles || []).filter(function (a) { return a.u === 'Low'; }).sort(byTsDesc).slice(0, 20).map(sNews); },
      tab: { hash: 'radar', label: '오늘의 쟁점 레이더 탭으로 이동' }
    },

    'bills.total': {
      title: '의안·입법', unit: '건', deps: ['bills', 'meta'],
      def: '국회 의안정보시스템(발의·접수 의안), 법제처 입법예고, 과거 이력 시드를 합친 의안 건수입니다. 단계별로 계류 2,812 · 본회의 135 · 대안반영폐기(흡수) 422 · 입법예고 51 · 그 외 처리 122 · 시드 16건입니다.',
      formula: '의안 = 의안정보시스템 3,491 + 입법예고 51 + 과거 이력 시드 16 = 3,558건 (bills.json bills 길이).',
      frac: function (ctx, d) { var c = (d.meta || {}).counts || {}; return [['분자', '의안 ' + num(c.bills) + '건 (' + num(c.billAssembly) + ' + ' + num(c.billNotice) + ' + ' + num(c.billSeed) + ')'], ['분모', '없음 — 전수 스냅샷']]; },
      sources: ['bills.json', 'meta.json'], asOf: '2026-12-25 08:38 KST 스냅샷',
      limits: [
        '의안 이슈 태그는 1,327건(37.3%)에만 붙어 있습니다 — 태그 없는 의안은 쟁점별 집계에서 빠집니다.',
        '단계(stage)는 수집 시점의 의안정보시스템 값입니다. 대안반영폐기(흡수)는 교착이 아니라 다른 대안에 반영되어 폐기된 것을 뜻합니다.',
        '과거 이력 시드 16건은 참고용 과거 의안입니다.'
      ],
      value: function (ctx, d) { var c = (d.meta || {}).counts || {}; return { n: num(c.bills), unit: '건', sub: '계류 2,812 · 본회의 135 · 대안반영폐기(흡수) 422' }; },
      samples: function (ctx, d) { return sortedBills(d).slice(0, 20).map(sBill); },
      tab: { hash: 'bills', label: '의안 & 입장 탭으로 이동' }
    },
    'bills.pending': {
      title: '계류 의안', unit: '건', deps: ['bills', 'meta'],
      def: '단계가 계류(계류의안·계류)인 의안 수 — 상임위·본회의 심사를 기다리는 법안입니다.',
      formula: function (ctx, d) { return 'stage가 "계류"로 시작하는 의안 ' + num(billCount(d, 'pending')) + '건 / 전체 의안 ' + num(((d.bills || {}).bills || []).length) + '건.'; },
      frac: function (ctx, d) { return [['분자', '계류 의안 ' + num(billCount(d, 'pending')) + '건'], ['분모', '전체 의안 ' + num(((d.bills || {}).bills || []).length) + '건']]; },
      sources: ['bills.json'], asOf: '2026-12-25 08:38 KST 스냅샷',
      limits: ['계류 기간이 길수록 임기 만료로 자동 폐기될 수 있습니다(22대 임기 종료 전 미처리).', '단계 값은 수집 시점 기준입니다.'],
      value: function (ctx, d) { return { n: num(billCount(d, 'pending')), unit: '건', sub: '전체 의안 중 계류' }; },
      samples: function (ctx, d) { return sortedBills(d).filter(function (b) { return billKind(b) === 'pending'; }).slice(0, 20).map(sBill); },
      tab: { hash: 'bills', label: '의안 & 입장 탭으로 이동' }
    },
    'bills.plenary': {
      title: '본회의 단계 의안', unit: '건', deps: ['bills', 'meta'],
      def: '단계가 본회의(본회의 상정·의결 등)에 있는 의안 수입니다.',
      formula: function (ctx, d) { return 'stage가 "본회의"로 시작하는 의안 ' + num(billCount(d, 'plenary')) + '건 / 전체 의안 ' + num(((d.bills || {}).bills || []).length) + '건.'; },
      frac: function (ctx, d) { return [['분자', '본회의 단계 ' + num(billCount(d, 'plenary')) + '건'], ['분모', '전체 의안 ' + num(((d.bills || {}).bills || []).length) + '건']]; },
      sources: ['bills.json'], asOf: '2026-12-25 08:38 KST 스냅샷',
      limits: ['본회의 단계 값은 수집 시점 기준이며 이후 처리 결과로 바뀔 수 있습니다.'],
      value: function (ctx, d) { return { n: num(billCount(d, 'plenary')), unit: '건', sub: '전체 의안 중 본회의 단계' }; },
      samples: function (ctx, d) { return sortedBills(d).filter(function (b) { return billKind(b) === 'plenary'; }).slice(0, 20).map(sBill); },
      tab: { hash: 'bills', label: '의안 & 입장 탭으로 이동' }
    },
    'bills.daan': {
      title: '대안반영폐기(흡수)', unit: '건', deps: ['bills', 'meta'],
      def: '대안반영폐기(흡수) — 다른 대안에 내용이 반영되어 원안이 폐기된 의안 수. 교착이 아니라 흡수로 읽습니다. 위원회 단계·처리 단계를 합친 한 줄 통합 값입니다.',
      formula: function (ctx, d) { return 'stage에 "대안반영폐기"가 포함된 의안 ' + num(billCount(d, 'daan')) + '건(위원회 단계 + 처리 단계) / 전체 의안 ' + num(((d.bills || {}).bills || []).length) + '건.'; },
      frac: function (ctx, d) { return [['분자', '대안반영폐기 ' + num(billCount(d, 'daan')) + '건'], ['분모', '전체 의안 ' + num(((d.bills || {}).bills || []).length) + '건']]; },
      sources: ['bills.json'], asOf: '2026-12-25 08:38 KST 스냅샷',
      limits: ['"흡수"는 다른 대안에 반영됐다는 뜻이며 해당 내용이 그대로 법이 됐다는 보장이 아닙니다.'],
      value: function (ctx, d) { return { n: num(billCount(d, 'daan')), unit: '건', sub: '위원회·처리 단계 대안반영폐기 합' }; },
      samples: function (ctx, d) { return sortedBills(d).filter(function (b) { return billKind(b) === 'daan'; }).slice(0, 20).map(sBill); },
      tab: { hash: 'bills', label: '의안 & 입장 탭으로 이동' }
    },

    'orgs.total': {
      title: '단체 DB', unit: '곳', deps: ['orgs', 'meta'],
      def: '등록부·협회 공홈·정부 자료에서 모은 협회·단체 마스터. 상위 100곳 실체 검증(대표자·회원수·주소·홈페이지·검증 출처) + 심층 1,270곳 프로파일 + 등록부 8,439곳을 합친 9,809곳입니다.',
      formula: '단체 DB = 상위 100 + 심층 1,270 + 등록부 8,439 = 9,809곳 (orgs.json orgs 길이).',
      frac: function (ctx, d) { var c = (d.meta || {}).counts || {}; return [['분자', '단체 ' + num(c.orgs) + '곳'], ['분모', '없음 — 전수 목록']]; },
      sources: ['orgs.json', 'meta.json'], asOf: '2026-12-25 스냅샷 (등록부 병합 8,439곳 포함)',
      limits: [
        '등록부 8,439곳은 이름·분야 중심이고 대표자·회원수·홈페이지 검증은 미완입니다.',
        '검증 완료 260곳 · 부분 검증 1,110곳 · 등록부 8,439곳 — "검증 완료"는 공개 출처로 대조했다는 뜻이며 회원 전체 명단 실사가 아닙니다.'
      ],
      value: function (ctx, d) { var c = (d.meta || {}).counts || {}; return { n: num(c.orgs), unit: '곳', sub: '상위 100 · 심층 1,270 · 등록부 8,439' }; },
      samples: function (ctx, d) { return orgsSorted(d).slice(0, 20).map(function (o) { return sOrg(o, orgSub(o)); }); },
      tab: { hash: 'orgs', label: '단체 DB 탭으로 이동' }
    },
    'orgs.net': {
      title: '네트워크 보유 단체', unit: '곳', deps: ['orgnet-index', 'orgs'],
      def: '단체 DB 9,809곳 중 힘기반 공유노드 그래프(ORGNET)에 노드가 1개 이상 그려지는 단체 수. 노드 7종 = 기업(회원사·소속) · 접점 의원 · 쟁점 · 인물 · 산하·연계 단체 · 연대 단체 · 후원·MOU.',
      formula: '네트워크 보유 = orgnet-index.json items 중 total ≥ 1인 단체. 6종 통합 전(기업·의원·쟁점 3층) 106곳 → 통합 후 496곳.',
      frac: function (ctx, d) { var o = d['orgnet-index'] || {}; return [['분자', '노드 ≥1 단체 ' + num(o.covered) + '곳'], ['분모', '단체 DB ' + num(o.totalOrgs || 9809) + '곳']]; },
      sources: ['orgnet-index.json', 'orgs.json', 'portfolio.json', 'org-issues.json', 'seminar-lobby.json', 'people.json', 'org-hierarchy.json', 'statement-edges.json', 'sponsor-edges.json', 'org-company-branches.json'],
      asOf: 'orgnet-index.json generatedAt 2026-12-26',
      limits: [
        '공개 수집분만 셉니다 — 기업 포트폴리오는 상위 100개 단체, 쟁점 원장은 100개 단체, 인물은 487개 단체, 위계 647간선·연대 46간선·후원·MOU 9건은 표본입니다.',
        '노드 0은 "연결 없음"이 아니라 "공개 수집분 없음(미수집)"일 수 있습니다.',
        '계열 클러스터는 명칭 기반 추정이며 공식 계열 편입 자료가 아닙니다.'
      ],
      value: function (ctx, d) { var o = d['orgnet-index'] || {}; return { n: num(o.covered), unit: '곳', sub: '단체 DB ' + num(o.totalOrgs || 9809) + '곳 중 · 노드 7종(기업·의원·쟁점·인물·산하·연대·후원)' }; },
      samples: function (ctx, d) {
        var it = (d['orgnet-index'] || {}).items || {};
        return Object.keys(it).map(function (k) { var v = it[k] || {}; return { name: k, v: v }; })
          .filter(function (x) { return Number(x.v.total || 0) > 0; })
          .sort(function (a, b) { return (b.v.total - a.v.total) || a.name.localeCompare(b.name, 'ko'); })
          .slice(0, 20).map(function (x) {
            var v = x.v;
            return { t: x.name, s: '노드 ' + num(v.total) + ' (기업 ' + num(v.co) + ' · 의원 ' + num(v.lm) + ' · 쟁점 ' + num(v.iss) + ' · 인물 ' + num(v.psn) + ' · 산하 ' + num(v.hier) + ' · 연대 ' + num(v.stmt) + ' · 후원 ' + num(v.spon) + ')', k: 'org', id: x.name };
          });
      },
      tab: { hash: 'orgs', label: '단체 DB — 네트워크 보유 필터 켜고 보기', act: 'netonly' }
    },
    'orgs.verified': {
      title: '검증 완료 단체', unit: '곳', deps: ['orgs', 'meta'],
      def: '대표자·회원수·주소·홈페이지·검증 출처를 공개 자료로 대조해 "검증 완료"로 표시된 단체 수입니다.',
      formula: function (ctx, d) { return 'orgs.json orgs 중 verif === "검증 완료" ' + num(orgCount(d, function (o) { return o.verif === '검증 완료'; })) + '곳 / 전체 ' + num(((d.orgs || {}).orgs || []).length) + '곳 (부분 검증 1,110곳 · 등록부 8,439곳).'; },
      frac: function (ctx, d) { return [['분자', '검증 완료 ' + num(orgCount(d, function (o) { return o.verif === '검증 완료'; })) + '곳'], ['분모', '단체 DB ' + num(((d.orgs || {}).orgs || []).length) + '곳']]; },
      sources: ['orgs.json'], asOf: '2026-12-25 스냅샷',
      limits: ['검증 완료는 공개 출처 대조 완료를 뜻하며, 회원 전체 명단의 실사나 회비 검증이 아닙니다.', '검증은 상위 100곳·심층 1,270곳 중심으로 진행 중이며 등록부 8,439곳은 미검증입니다.'],
      value: function (ctx, d) { return { n: num(orgCount(d, function (o) { return o.verif === '검증 완료'; })), unit: '곳', sub: '단체 DB ' + num(((d.orgs || {}).orgs || []).length) + '곳 중' }; },
      samples: function (ctx, d) { return orgsSorted(d).filter(function (o) { return o.verif === '검증 완료'; }).slice(0, 20).map(function (o) { return sOrg(o, orgSub(o)); }); },
      tab: { hash: 'orgs', label: '단체 DB 탭으로 이동' }
    },
    'orgs.website': {
      title: '홈페이지 보유 단체', unit: '곳', deps: ['orgs', 'meta'],
      def: '단체 DB에 공식 홈페이지 URL이 확인된 단체 수입니다. 화면 요약 값(496곳)은 스냅샷 카운트(meta.counts.orgsWithWebsite) 기준이고, 이후 홈페이지 주소 발굴로 orgs.json 기준 URL 보유 단체는 1,915곳(등록부 포함)으로 늘었습니다.',
      formula: '요약 값 496 = meta.counts.orgsWithWebsite(스냅샷 시점). orgs.json 현재 website 필드 보유 1,915곳 = 상위·심층 515곳 + 등록부 1,400곳.',
      frac: [['화면 요약 값', '496곳 — 스냅샷 카운트(구값)'], ['현재 orgs.json', '1,915곳 — 주소 발굴 1,307곳 추가 후']],
      sources: ['orgs.json', 'meta.json'], asOf: 'meta 스냅샷 2026-12-25 08:38 KST · orgs.json 2026-12-25 주소 발굴 반영',
      limits: [
        '요약 스트립·단체 DB 헤드의 "홈페이지 496"은 스냅샷 시점 카운트로, 최신 orgs.json(1,915곳)과 차이가 있습니다 — 다음 스냅샷 빌드에서 갱신 대상입니다.',
        '주소발굴 1,307곳은 학술단체 디렉토리 대조로 얻은 URL이며, JAMS robots 차단 단체는 채널 확인 빈칸으로 남습니다.'
      ],
      value: function (ctx, d) { var o = (d.orgs && d.orgs.orgs) || []; var n = 0; o.forEach(function (x) { if (x.website) n++; }); return { n: ctx.value != null ? ctx.value : '496', unit: '곳', sub: 'orgs.json 현재 홈페이지 URL 보유 ' + num(n) + '곳' }; },
      samples: function (ctx, d) { return orgsSorted(d).filter(function (o) { return o.website; }).slice(0, 20).map(function (o) { return sOrg(o, (o.website ? String(o.website).replace(/^https?:\/\//, '') + ' · ' : '') + [o.cluster, o.verif].filter(Boolean).join(' · ')); }); },
      tab: { hash: 'orgs', label: '단체 DB 탭으로 이동' }
    },
    'orgs.snapshot': {
      title: '홈페이지 스냅샷 확보', unit: '곳', deps: ['orgs'],
      def: '공식 홈페이지 스냅샷 수집에 성공(ok·ok_minimal)한 단체 수입니다.',
      formula: function (ctx, d) { var n = orgCount(d, function (o) { return o.status === 'ok' || o.status === 'ok_minimal'; }); return 'orgs.json 중 status가 ok 또는 ok_minimal인 단체 ' + num(n) + '곳 / 스냅샷 시도 상위 100곳.'; },
      frac: function (ctx, d) { return [['분자', '스냅샷 성공 ' + num(orgCount(d, function (o) { return o.status === 'ok' || o.status === 'ok_minimal'; })) + '곳 (ok 69 · ok_minimal 2)'], ['분모', '스냅샷 시도 상위 100곳']]; },
      sources: ['orgs.json'], asOf: '2026-12-25 스냅샷',
      limits: ['실패 사유: timeout 9 · WAF 차단 8 · robots 거부 6 · TLS 오류 2 · 연결 리셋 1 · HTTP 4xx 1 · HTTP 403 1 · 홈페이지 미확인 1 — 실패는 "스냅샷 없음"이며 내용 부재가 아닙니다.'],
      value: function (ctx, d) { return { n: num(orgCount(d, function (o) { return o.status === 'ok' || o.status === 'ok_minimal'; })), unit: '곳', sub: '스냅샷 성공(ok·ok_minimal)' }; },
      samples: function (ctx, d) { return orgsSorted(d).filter(function (o) { return o.status === 'ok' || o.status === 'ok_minimal'; }).slice(0, 20).map(function (o) { return sOrg(o, (o.status || '') + ' · ' + (o.http ? 'HTTP ' + o.http : '') + (o.bytes ? ' · ' + num(o.bytes) + 'B' : '')); }); },
      tab: { hash: 'orgs', label: '단체 DB 탭으로 이동' }
    },
    'orgs.keylinks': {
      title: '핵심 링크', unit: '개', deps: ['orgs'],
      def: '상위 100곳 검증 과정에서 홈페이지 안 핵심 링크(회원사·보도자료·인사·정관)를 추출한 링크 총 수입니다.',
      formula: function (ctx, d) {
        var tot = 0, n = 0;
        ((d.orgs || {}).orgs || []).forEach(function (o) { var L = o.links || {}, k = 0; ['members', 'press', 'greeting', 'bylaws'].forEach(function (x) { k += (L[x] || []).length; }); tot += k; if (k) n++; });
        return 'orgs.json links 합계 ' + num(tot) + '개 (회원사 110 · 보도자료 102 · 인사 66 · 정관 13) — 링크를 1개 이상 가진 단체 ' + num(n) + '곳.';
      },
      frac: function (ctx, d) {
        var tot = 0, n = 0;
        ((d.orgs || {}).orgs || []).forEach(function (o) { var L = o.links || {}, k = 0; ['members', 'press', 'greeting', 'bylaws'].forEach(function (x) { k += (L[x] || []).length; }); tot += k; if (k) n++; });
        return [['분자', '핵심 링크 ' + num(tot) + '개'], ['분모', '상위 100곳 중 링크 보유 ' + num(n) + '곳']];
      },
      sources: ['orgs.json'], asOf: '2026-12-25 스냅샷',
      limits: ['링크 추출은 상위 100곳 검증 대상의 홈페이지 게시판 표본에서 자동 추출한 것입니다.'],
      value: function (ctx, d) {
        var tot = 0, n = 0;
        ((d.orgs || {}).orgs || []).forEach(function (o) { var L = o.links || {}, k = 0; ['members', 'press', 'greeting', 'bylaws'].forEach(function (x) { k += (L[x] || []).length; }); tot += k; if (k) n++; });
        return { n: num(tot), unit: '개', sub: '링크 보유 ' + num(n) + '곳' };
      },
      samples: function (ctx, d) {
        return orgsSorted(d).filter(function (o) { return o.links && (o.links.members || o.links.press || o.links.greeting || o.links.bylaws); }).slice(0, 20).map(function (o) {
          var L = o.links, bits = [];
          if (L.members && L.members.length) bits.push('회원사 ' + L.members.length);
          if (L.press && L.press.length) bits.push('보도자료 ' + L.press.length);
          if (L.greeting && L.greeting.length) bits.push('인사 ' + L.greeting.length);
          if (L.bylaws && L.bylaws.length) bits.push('정관 ' + L.bylaws.length);
          return sOrg(o, bits.join(' · '));
        });
      },
      tab: { hash: 'orgs', label: '단체 DB 탭으로 이동' }
    },
    'orgs.channelsOrg': {
      title: '채널 전수조사 점검 단체', unit: '곳', deps: ['channels', 'channels-blanks', 'org-directions'],
      def: '단체 공홈 게시판 9종(보도자료·성명·주간브리핑·위원회 명단·산하단체·지부·회원 명단·임원진·행사·세미나·채용)을 직접 확인해 채널 URL 또는 빈칸 사유를 기록한 단체 수입니다.',
      formula: 'channels.json orgs = 점검 단체 1,818곳 · 점검 칸 19,791 = URL 확인 1,122 + 빈칸 사유 17,995 + 기존 빈칸 674(org-directions).',
      frac: [['분자', '점검 단체 1,818곳'], ['분모', '단체 DB 9,809곳 (전수조사 진행 중)']],
      sources: ['channels.json', 'channels-blanks.json', 'org-directions.json'], asOf: 'channels.json generatedAt 2026-12-25',
      limits: [
        '전수조사는 진행 중입니다 — 1,818곳은 주소 보유 단체 기준이며, JAMS robots 차단 14,377칸은 빈칸 사유로 기록됩니다.',
        '점검 1,818곳 중 URL 확인이 있는 단체는 303곳이고 나머지는 빈칸 사유 기록 상태입니다.',
        '빈칸은 "채널 없음"이 아니라 "확인 못 함(사유 기록됨)"입니다.'
      ],
      value: function (ctx, d) { var c = d.channels || {}; return { n: num(c.orgs), unit: '곳', sub: '점검 칸 ' + num(c.channelsChecked) + ' · URL 확인 ' + num(c.channelsConfirmed) + ' · 빈칸 ' + num(c.blanksCount) }; },
      samples: function (ctx, d) {
        var cnt = {};
        ((d.channels || {}).channels || []).forEach(function (c) { cnt[c.org] = (cnt[c.org] || 0) + 1; });
        return Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a] || a.localeCompare(b, 'ko'); }).slice(0, 20).map(function (k) {
          return { t: k, s: '확인 채널 ' + num(cnt[k]) + '칸', k: 'org', id: k };
        });
      },
      tab: { hash: 'orgs', label: '단체 DB 탭으로 이동' }
    },
    'orgs.channelsUrl': {
      title: '채널 URL 확인', unit: '칸', deps: ['channels'],
      def: '공홈 채널 9종 중 URL이 실제로 확인된 칸 수입니다.',
      formula: 'channels.json channelsConfirmed = channels 행 1,122칸 / 점검 칸 19,791.',
      frac: [['분자', 'URL 확인 1,122칸'], ['분모', '점검 칸 19,791']],
      sources: ['channels.json'], asOf: 'channels.json generatedAt 2026-12-25',
      limits: ['확인된 URL은 단체 공홈 게시판 링크이며, 내용 검증(게시물 전수 확인)은 별개입니다.'],
      value: function (ctx, d) { var c = d.channels || {}; return { n: num(c.channelsConfirmed), unit: '칸', sub: '점검 칸 ' + num(c.channelsChecked) + ' 중' }; },
      samples: function (ctx, d) { return ((d.channels || {}).channels || []).slice(0, 20).map(function (c) { return { t: c.org + ' · ' + c.channel_type, s: [c.total_count ? '총 ' + c.total_count + '건' : '', c.period || '', c.checked_date || ''].filter(Boolean).join(' · '), k: 'org', id: c.org }; }); },
      tab: { hash: 'orgs', label: '단체 DB 탭으로 이동' }
    },
    'orgs.channelsBlank': {
      title: '채널 빈칸 · 사유 기록', unit: '칸', deps: ['channels-blanks'],
      def: '공홈 채널 9종 중 확인하지 못한 칸 수 — 빈칸마다 사유 코드(NOT_FOUND·robots 차단 등)를 기록합니다.',
      formula: 'channels.json blanksCount 17,995칸 / 점검 칸 19,791.',
      frac: [['분자', '빈칸 17,995칸'], ['분모', '점검 칸 19,791']],
      sources: ['channels-blanks.json', 'channels.json'], asOf: 'channels.json generatedAt 2026-12-25',
      limits: ['빈칸은 "없음"이 아니라 "확인 못 함"이며 사유를 함께 기록합니다. JAMS robots 차단 14,377칸이 큰 부분을 차지합니다.'],
      value: function (ctx, d) { var b = d['channels-blanks'] || {}; return { n: num((b.blanks || []).length), unit: '칸', sub: '사유 코드와 함께 기록' }; },
      samples: function (ctx, d) { return ((d['channels-blanks'] || {}).blanks || []).slice(0, 20).map(function (b) { return { t: b.org + ' · ' + b.channel_type + ' · 빈칸', s: (b.reason_code || '') + (b.note ? ' · ' + String(b.note).slice(0, 70) : ''), k: 'org', id: b.org }; }); },
      tab: { hash: 'orgs', label: '단체 DB 탭으로 이동' }
    },

    'portfolio.companies': {
      title: '기업 포트폴리오', unit: '곳', deps: ['portfolio', 'meta'],
      def: '단체 공식 홈페이지·공식 회원명단·보도자료·정부자료·기사에서 확인한 "단체-기업 관계 증거"로 연결된 고유 기업 수입니다. 기업을 펼치면 소속 단체·관계·출처, 뉴스 매칭, 추정 회비가 이어집니다.',
      formula: '기업 = portfolio.json companies 길이 4,377곳 · 근거 행 5,958행 → 고유 단체-기업 쌍 4,902쌍 (단체 100곳).',
      frac: function (ctx, d) { var s = (d.portfolio || {}).stats || {}; return [['분자', '고유 기업 ' + num(s.companies) + '곳'], ['분모', '공개 포트폴리오 수집 단체 ' + num(s.orgs) + '곳']]; },
      sources: ['portfolio.json', 'meta.json'], asOf: 'portfolio.json 2026-12-23 수집 · 스냅샷 2026-12-25 08:38 KST',
      limits: [
        '공개 포트폴리오는 상위 100개 단체만 수집합니다 — 100곳 밖 단체는 "미수집"이지 소속 기업이 없다는 뜻이 아닙니다.',
        '관계 증거(회원사·회장사·협의회·후원 등)이며 단체 입장은 기업 입장이 아닙니다.',
        '회비는 간선 데이터 기반 추정치입니다.'
      ],
      value: function (ctx, d) { var c = (d.meta || {}).counts || {}; return { n: num(c.portfolioCompanies), unit: '곳', sub: '단체-기업 ' + num(c.portfolioPairs) + '쌍 · 뉴스 매칭 ' + num(c.companies) + '곳' }; },
      samples: function (ctx, d) { return portfolioCos(d).slice(0, 20).map(function (c) { return { t: c.n, s: '단체 ' + num(c.orgN) + '곳 · 근거 ' + num(c.rows) + '행', k: 'company', id: c.n }; }); },
      tab: { hash: 'companies', label: '기업 포트폴리오 탭으로 이동' }
    },
    'portfolio.pairs': {
      title: '단체-기업 고유 쌍', unit: '쌍', deps: ['portfolio', 'meta'],
      def: '단체와 기업을 잇는 고유 쌍(단체 1곳 × 기업 1곳)의 수. 근거 행 5,958행을 단체·기업 쌍으로 중복 제거한 값입니다.',
      formula: '고유 쌍 4,902 = portfolio.json companies[].o 의 (단체, 기업) 고유 조합. 근거 행 5,958 − 중복 1,056.',
      frac: function (ctx, d) { var s = (d.portfolio || {}).stats || {}; return [['분자', '고유 쌍 ' + num(s.pairs) + '쌍'], ['분모', '근거 행 ' + num(s.rows) + '행 (중복 ' + num((s.rows || 0) - (s.pairs || 0)) + ' 제거)']]; },
      sources: ['portfolio.json', 'meta.json'], asOf: 'portfolio.json 2026-12-23 수집',
      limits: ['관계 증거 행 기준의 쌍이며, 관계 유형(회원사·회장사·협의회·후원 등)이 달라도 단체-기업 쌍이 같으면 1쌍으로 셉니다.', '상위 100개 단체만 수집.'],
      value: function (ctx, d) { var c = (d.meta || {}).counts || {}; return { n: num(c.portfolioPairs), unit: '쌍', sub: '근거 행 5,958행에서 중복 제거' }; },
      samples: function (ctx, d) { return portfolioCos(d).slice(0, 20).map(function (c) { return { t: c.n, s: '단체 ' + num(c.orgN) + '곳 연결 · 근거 ' + num(c.rows) + '행', k: 'company', id: c.n }; }); },
      tab: { hash: 'companies', label: '기업 포트폴리오 탭으로 이동' }
    },
    'companies.news': {
      title: '뉴스 매칭 기업', unit: '곳', deps: ['companies', 'meta'],
      def: '규제 뉴스에 등장해 뉴스 매칭이 있는 기업 수입니다(기업 마스터와 자동 대조).',
      formula: 'companies.json companies 길이 120곳 / 기업 매칭 링크 288건.',
      frac: [['분자', '뉴스 매칭 기업 120곳'], ['분모', '없음 — 매칭된 기업만 수록']],
      sources: ['companies.json', 'meta.json'], asOf: '2026-12-25 08:38 KST 스냅샷',
      limits: ['뉴스 본문·제목의 기업명 자동 매칭은 부분 커버리지(기업 매칭 7.0%)입니다 — 매칭 없는 기사·기업은 미수집일 수 있습니다.'],
      value: function (ctx, d) { var c = (d.meta || {}).counts || {}; return { n: num(c.companies), unit: '곳', sub: '기업 매칭 링크 ' + num(c.companyLinks) + '건' }; },
      samples: function (ctx, d) { return newsCompList(d).slice(0, 20).map(function (c) { return { t: c.name, s: '뉴스 ' + num(c.n) + '건 매칭' + (c.high ? ' · HIGH ' + num(c.high) : ''), k: 'company', id: c.name }; }); },
      tab: { hash: 'companies', label: '기업 포트폴리오 탭으로 이동' }
    },
    'companies.all': {
      title: '기업 (포트폴리오+뉴스)', unit: '곳', deps: ['portfolio', 'companies'],
      def: '단체-기업 관계 증거로 연결된 포트폴리오 기업 4,377곳과 규제 뉴스 매칭 기업 120곳의 합집합(이름 기준)입니다.',
      formula: '합집합 = portfolio.json 기업 4,377곳 ∪ companies.json 기업 120곳 (중복 이름 병합).',
      frac: [['분자', '합집합 기업 수 (화면 값)'], ['분모', '없음 — 목록']],
      sources: ['portfolio.json', 'companies.json'], asOf: '2026-12-25 08:38 KST 스냅샷',
      limits: ['두 원천의 이름 기준 병합입니다 — 별칭·그룹사는 완전 병합되지 않을 수 있습니다.'],
      value: function (ctx, d) {
        var seen = {}, n = 0;
        ((d.portfolio || {}).companies || []).forEach(function (c) { if (!seen[c.n]) { seen[c.n] = 1; n++; } });
        ((d.companies || {}).companies || []).forEach(function (c) { if (!seen[c.name]) { seen[c.name] = 1; n++; } });
        return { n: ctx.value != null ? ctx.value : num(n), unit: '곳', sub: '포트폴리오 4,377 ∪ 뉴스 매칭 120' };
      },
      samples: function (ctx, d) {
        var seen = {}, out = [];
        ((d.companies || {}).companies || []).forEach(function (c) { if (!seen[c.name]) { seen[c.name] = 1; out.push({ t: c.name, s: '뉴스 ' + num(c.n) + '건 매칭' + (c.high ? ' · HIGH ' + num(c.high) : ''), k: 'company', id: c.name }); } });
        portfolioCos(d).forEach(function (c) { if (!seen[c.n]) { seen[c.n] = 1; out.push({ t: c.n, s: '단체 ' + num(c.orgN) + '곳 · 근거 ' + num(c.rows) + '행', k: 'company', id: c.n }); } });
        return out.slice(0, 20);
      },
      tab: { hash: 'companies', label: '기업 포트폴리오 탭으로 이동' }
    },
    'companies.multi2': {
      title: '2개 이상 단체 연결 기업', unit: '곳', deps: ['portfolio', 'meta'],
      def: '2개 이상 단체에 연결된 기업 수 — 여러 협회·단체의 회원사·협의회에 걸친 기업입니다.',
      formula: 'portfolio.companies 중 고유 단체 수 ≥ 2인 기업 343곳 / 4,377곳 (3개 이상 102곳).',
      frac: [['분자', '2개 이상 단체 연결 343곳'], ['분모', '포트폴리오 기업 4,377곳']],
      sources: ['portfolio.json', 'meta.json'], asOf: 'portfolio.json 2026-12-23 수집',
      limits: ['공개 포트폴리오는 상위 100개 단체만 수집 — 단체가 늘면 이 값도 늘어납니다.', '관계 증거이며 입장·동의가 아닙니다.'],
      value: function (ctx, d) { var ps = (d.meta || {}).portfolioStats || {}; return { n: num(ps.multi2), unit: '곳', sub: '3개 이상 ' + num(ps.multi3) + '곳' }; },
      samples: function (ctx, d) { return portfolioCos(d).filter(function (c) { return c.orgN >= 2; }).slice(0, 20).map(function (c) { return { t: c.n, s: '단체 ' + num(c.orgN) + '곳 연결 · 근거 ' + num(c.rows) + '행', k: 'company', id: c.n }; }); },
      tab: { hash: 'companies', label: '기업 포트폴리오 탭으로 이동' }
    },

    'ledger.merged': {
      title: '입장 원장 (통합)', unit: '행', deps: ['stances', 'org-issues', 'meta'],
      def: '출처 URL·날짜·원문/요지·입장 4요소를 갖춘 파이프라인 입장 268건과 단체 DB 쟁점 원장 4,237행을 같은 단체·같은 출처 URL 기준으로 중복 정리한 1층 입장 원장 행 수입니다.',
      formula: '통합 원장 4,368 = 파이프라인 268 + 단체 DB 쟁점 4,237 − 중복 137. (단체 DB 원장 중 입장 3,886 · 모니터링 351)',
      frac: function (ctx, d) { var l = (d.meta || {}).ledger || {}; return [['분자', '파이프라인 ' + num(l.pipeline) + ' + 단체 DB ' + num(l.partner) + ' − 중복 ' + num(l.overlap)], ['분모', '없음 — 원장 행 전체']]; },
      sources: ['stances.json', 'org-issues.json', 'meta.json'], asOf: '2026-12-25 08:38 KST 스냅샷',
      limits: [
        '단체 DB 쟁점 원장은 상위 100개 단체 4,237행(입장 3,886·모니터링 351)만 수록 — 전 단체 전수조사 전입니다.',
        '입장 라벨(찬성·조건부 찬성·우려·반대·중립·건의·모니터링)은 원문 문구 기반 자동 분류를 포함하며 일부 오분류가 있을 수 있습니다.',
        '2층 입장 반전 검수는 별도(9건: 확정 0 · 후보 2 · 오탐 제외 7)입니다.'
      ],
      value: function (ctx, d) { var c = (d.meta || {}).counts || {}; return { n: num(c.ledgerMerged), unit: '행', sub: '반전 검수 9(확정 0 · 후보 2) · 중복 정리 137행' }; },
      samples: function (ctx, d) {
        var rows = ((d['org-issues'] || {}).rows || []).slice().sort(function (a, b) { return String(b[7] || '').localeCompare(String(a[7] || '')); });
        return rows.slice(0, 20).map(function (r) { return { t: r[0] + ' — ' + String(r[2] || '').slice(0, 48), s: [r[3], day(r[7]), r[5]].filter(Boolean).join(' · '), k: 'org', id: r[0] }; });
      },
      tab: { hash: 'shifts', label: '입장 원장 & 반전 검수 탭으로 이동' }
    },
    'ledger.parents': {
      title: '단체 DB 부모 쟁점', unit: '개', deps: ['org-issues'],
      def: '단체 DB 쟁점 원장 4,237행을 묶은 부모 쟁점(과제) 수 — 단체들이 어느 조항·과제에 찬성·반대·수정요구·건의 입장을 냈는지의 상위 묶음입니다. 이 중 같은 쟁점에 찬성과 반대가 공존하는 곳이 46개입니다.',
      formula: '부모 쟁점 373 = org-issues.json parents 길이. 근거 행 4,237행(입장 3,886 · 모니터링 351).',
      frac: function (ctx, d) { var p = (d['org-issues'] || {}).parents || []; var split = 0; p.forEach(function (x) { if (x.split) split++; }); return [['분자', '부모 쟁점 ' + num(p.length) + '개'], ['분모', '없음 — 원장 전체 묶음']]; },
      sources: ['org-issues.json'], asOf: '2026-12-25 스냅샷',
      limits: ['상위 100개 단체 쟁점 원장 기준 — 전 단체 전수조사 전입니다.', '입장 라벨은 원문 문구 기반 자동 분류를 포함하며 뉴스·의안·입장 태그와 아직 매핑되지 않았습니다.'],
      value: function (ctx, d) {
        var p = (d['org-issues'] || {}).parents || []; var split = 0; p.forEach(function (x) { if (x.split) split++; });
        return { n: num(p.length), unit: '개', sub: '찬반 공존 ' + num(split) + '개 · 근거 ' + num(((d['org-issues'] || {}).stats || {}).sourceRows || 0) + '행' };
      },
      samples: function (ctx, d) {
        return ((d['org-issues'] || {}).parents || []).slice().sort(function (a, b) { return (b.orgN - a.orgN) || (b.evN - a.evN); }).slice(0, 20).map(function (p) {
          return { t: p.name, s: '단체 ' + num(p.orgN) + '곳 · 입장 ' + num((p.for || 0) + (p.against || 0) + (p.concern || 0) + (p.propose || 0)) + ' · 모니터링 ' + num(p.monitor || 0) + ' · 근거 ' + num(p.evN) + '행', k: 'issue', id: p.id };
        });
      },
      tab: { hash: 'shifts', label: '입장 원장 & 반전 검수 탭으로 이동' }
    },
    'shifts.audit': {
      title: '입장 반전 검수', unit: '건', deps: ['stances', 'meta'],
      def: '입장 반전 후보를 4조건(동일 원자 쟁점 · 4요소 실재+화자 일치 · 시점·법안 버전 · 독립 교차 2출처)으로 전수 검수한 결과의 총 건수. 표기는 항상 확정 · 후보 · 오탐 제외 3단으로만 적습니다.',
      formula: '총 9건 = 확정 0 + 후보 2 + 오탐 제외 7 (EXTREME 검수 1건 · 통과 0).',
      frac: [['분자', '확정 0 · 후보 2 · 오탐 제외 7'], ['분모', '검수 9건 (후보 전수)']],
      sources: ['stances.json (shifts, shiftAudit)'], asOf: '검수 시각 2026-12-25 01:10 KST',
      limits: ['확정 승격은 0건 — 후보 2건(인기협 #7·#8)만 후보 배지 유지 + 수동 검수 플래그입니다.', '인기협 concern→against는 재라벨이며 실질 전환이 아닌 것으로 검수 메모에 적혀 있습니다.'],
      value: function (ctx, d) { var a = (d.meta || {}).shiftAudit || {}; return { n: num(a.total || 9), unit: '건', sub: '확정 ' + num(a.confirmed || 0) + ' · 후보 ' + num(a.candidate || 0) + ' · 오탐 제외 ' + num(a.excluded || 0) }; },
      samples: function (ctx, d) {
        return ((d.stances || {}).shifts || []).slice(0, 20).map(function (sh) {
          var a = sh.audit || {};
          return { t: sh.org + ' · ' + sh.issue, s: (sh.days || 0) + '일 간격 · ' + (a.verdict || '미검수') + (a.passes != null ? ' · 4조건 ' + a.passes + '/4' : ''), k: 'org', id: sh.org };
        });
      },
      tab: { hash: 'shifts', label: '입장 원장 & 반전 검수 탭으로 이동' }
    },
    'shifts.confirmed': {
      title: '입장 반전 확정', unit: '건', deps: ['stances', 'meta'],
      def: '4조건 전수 검수를 모두 통과해 "확정"으로 표기된 입장 반전 건수. 확정되지 않은 후보는 화면·집계에서 확정으로 세지 않습니다.',
      formula: '확정 = shifts 중 audit.verdict가 확정인 건 0 / 검수 9건.',
      frac: [['분자', '확정 0건'], ['분모', '검수 9건']],
      sources: ['stances.json (shiftAudit)'], asOf: '검수 시각 2026-12-25 01:10 KST',
      limits: ['확정 0건은 "반전이 없다"는 뜻이 아니라 승격 기준(4조건 전부 통과)을 만족한 사례가 아직 없다는 뜻입니다.'],
      emptyText: '확정 0건 — 4조건을 모두 통과한 입장 반전이 아직 없습니다.',
      value: function (ctx, d) { var a = (d.meta || {}).shiftAudit || {}; return { n: num(a.confirmed || 0), unit: '건', sub: '검수 9건 중' }; },
      samples: function (ctx, d) { return ((d.stances || {}).shifts || []).filter(function (sh) { return sh.audit && String(sh.audit.verdict || '').indexOf('확정') >= 0; }); },
      tab: { hash: 'shifts', label: '입장 원장 & 반전 검수 탭으로 이동' }
    },
    'shifts.candidate': {
      title: '입장 반전 후보', unit: '건', deps: ['stances', 'meta'],
      def: '4조건 검수에서 통과·후보 유지로 남은 입장 반전 후보 건수 — 확정이 아니므로 화면에서도 후보 배지로만 표기합니다.',
      formula: '후보 = shifts 중 audit.verdict에 "후보"가 포함된 건 2 / 검수 9건.',
      frac: [['분자', '후보 유지 2건'], ['분모', '검수 9건']],
      sources: ['stances.json (shifts)'], asOf: '검수 시각 2026-12-25 01:10 KST',
      limits: ['후보는 확정이 아닙니다 — 수동 검수 플래그가 붙어 있습니다.'],
      value: function (ctx, d) { var a = (d.meta || {}).shiftAudit || {}; return { n: num(a.candidate || 0), unit: '건', sub: '검수 9건 중' }; },
      samples: function (ctx, d) {
        return ((d.stances || {}).shifts || []).filter(function (sh) { return sh.audit && String(sh.audit.verdict || '').indexOf('후보') >= 0; }).map(function (sh) {
          return { t: sh.org + ' · ' + sh.issue, s: (sh.days || 0) + '일 간격 · 4조건 ' + (sh.audit.passes != null ? sh.audit.passes + '/4' : ''), k: 'org', id: sh.org };
        });
      },
      tab: { hash: 'shifts', label: '입장 원장 & 반전 검수 탭으로 이동' }
    },

    'quad.edges': {
      title: '4축 6쌍 간선 합', unit: '간선', deps: ['quad', 'internal'],
      def: '기업 × 단체 × 정부 × 의회 네 축의 여섯 쌍(4C2)에서 측정한 본간선 수의 합. 접촉·재정 후보층은 입장이 아니므로 본간선과 합산하지 않습니다.',
      formula: '본간선 합 7,903 = 기업↔단체 7,292 + 단체↔의회 236 + 정부↔의회 356 + 기업↔의회 19 + 단체↔정부 0 + 기업↔정부 0.',
      frac: function (ctx, d) {
        var p = (d.quad || {}).pairs || [];
        return [['분자', '6쌍 본간선 합 ' + num(p.reduce(function (s, x) { return s + Number(x.edges || 0); }, 0)) + ' 간선'], ['분모', '없음 — 6쌍 합산']];
      },
      sources: ['quad.json (pairs)', 'internal.json (network.pairKinds)'], asOf: 'quad.json generatedAt 2026-12-26 16:54 KST',
      limits: [
        '단체↔정부 · 기업↔정부 본간선은 0 — 입장 간선이 아직 없어 "미집계"이며, 세미나 동석 접촉 후보(본층 2,543/1,079쌍)와 재정 후보(609/2,303쌍)는 별도 층으로 분리 표기합니다(합산 금지).',
        '승격 후보층(단체↔의회 4,451 · 기업↔의회 1,083 · 정부↔의회 745쌍)은 라이브 간선이 아니므로 합산하지 않습니다.',
        '참석·공동발의·언급은 입장·동의가 아닙니다.'
      ],
      value: function (ctx, d) {
        var p = (d.quad || {}).pairs || []; var t = p.reduce(function (s, x) { return s + Number(x.edges || 0); }, 0);
        return { n: num(t), unit: '간선', sub: '여섯 쌍 본간선 합 · 후보층 별도' };
      },
      samples: function (ctx, d) {
        return ((d.quad || {}).pairs || []).map(function (p) { return { t: p.label, s: num(p.edges) + ' 간선 · ' + (p.status || ''), k: 'pair', id: p.id }; });
      },
      tab: { hash: 'quad', label: '4축 6쌍 맵 탭으로 이동' }
    },
    'quad.netNodes': {
      title: '내부 네트워크 노드', unit: '개', deps: ['internal'],
      def: '판세 내부 네트워크에 담긴 노드 수 — 사람·단체·기업·쟁점·KOL·의원·기관 7종. 공개 번들에는 집계만 공개됩니다.',
      formula: '노드 24,699 = 사람 9,526 + 단체 7,557 + 기업 5,629 + 쟁점 1,232 + KOL 374 + 의원 305 + 기관 76.',
      frac: [['분자', '노드 24,699개 (7종 합)'], ['분모', '없음 — 내부 네트워크 전수 집계']],
      sources: ['internal.json (network.nodeKinds)'], asOf: 'internal.json generatedAt 2026-12-25 KST',
      limits: ['노드별 간선 행 목록은 공개 번들에 포함되지 않았습니다(집계만 공개).', '발언 언급은 입장이 아니며 공동발의는 동의 확정이 아닙니다.'],
      value: function (ctx, d) { var nw = (d.internal || {}).network || {}; return { n: num(nw.nodes), unit: '개', sub: '7종: 사람·단체·기업·쟁점·KOL·의원·기관' }; },
      samples: function (ctx, d) { return (((d.internal || {}).network || {}).nodeKinds || []).map(function (r) { return { t: r[0], s: '노드 ' + num(r[1]) + '개', k: 'none' }; }); },
      tab: { hash: 'quad', label: '4축 6쌍 맵 탭으로 이동' }
    },
    'quad.netEdges': {
      title: '내부 네트워크 간선', unit: '개', deps: ['internal'],
      def: '내부 네트워크의 간선 수 — 11종 쌍(사람-단체·단체-기업·의원-쟁점 등)의 합입니다.',
      formula: '간선 21,137 = pairKinds 11종 합. 최대는 사람-단체 9,765 · 단체-기업 7,292.',
      frac: [['분자', '간선 21,137개 (11종 합)'], ['분모', '없음 — 내부 네트워크 전수 집계']],
      sources: ['internal.json (network.pairKinds)'], asOf: 'internal.json generatedAt 2026-12-25 KST',
      limits: ['간선별 행 목록은 공개 번들에 포함되지 않았습니다(집계만 공개).', '4C2 본간선(7,903)은 이 내부 네트워크의 네 축 쌍 부분집합입니다.'],
      value: function (ctx, d) { var nw = (d.internal || {}).network || {}; return { n: num(nw.edges), unit: '개', sub: '11종 쌍 합 · 최대 사람-단체 9,765' }; },
      samples: function (ctx, d) { return (((d.internal || {}).network || {}).pairKinds || []).map(function (r) { return { t: r[0], s: '간선 ' + num(r[1]) + '개', k: 'none' }; }); },
      tab: { hash: 'quad', label: '4축 6쌍 맵 탭으로 이동' }
    },
    'quad.pairkind': {
      title: function (ctx) { return '내부 네트워크 쌍 · ' + (ctx.kind || ''); }, unit: '개', deps: ['internal'],
      def: '내부 네트워크 pairKinds 중 해당 쌍의 간선 수입니다. 4C2 쌍(단체-기업 등)의 본간선 수와 같은 원천입니다.',
      formula: function (ctx, d) { return 'pairKinds "' + (ctx.kind || '') + '" = ' + (ctx.value || '') + ' 간선. 간선 21,137 = pairKinds 11종 합.'; },
      frac: [['분자', '해당 쌍 간선 수'], ['분모', '내부 네트워크 간선 21,137개']],
      sources: ['internal.json (network.pairKinds)'], asOf: 'internal.json generatedAt 2026-12-25 KST',
      limits: ['쌍별 간선의 행 단위 목록은 공개 번들에 없습니다(집계만 공개).'],
      emptyText: '행 단위 목록은 공개 번들에 없습니다 — 내부 네트워크 집계만 공개됩니다.',
      value: function (ctx, d) { return { n: ctx.value || '', unit: '개', sub: '내부 네트워크 pairKinds' }; },
      samples: function () { return []; },
      tab: { hash: 'quad', label: '4축 6쌍 맵 탭으로 이동' }
    },

    /* ============ 브리핑 본문 — 트렌드 · 오늘의 픽 ============ */
    'trend': {
      title: function (ctx) { return (ctx.ko || ctx.slug || '쟁점') + ' — 트렌드 키워드'; }, unit: '건', deps: ['insights', 'news', 'meta'],
      subject: function (ctx) { return '트렌드 키워드 · ' + (ctx.ko || ctx.slug || ''); },
      def: '최신 수집 회차(런)에서 이 쟁점 태그로 자동 분류된 규제 뉴스 건수입니다. 옆의 배수(×)는 전체 기간 점유율 대비 최신 런 점유율 비율로, 1.2배 이상이면 급증 신호, 0.6배 이하면 감소로 읽습니다.',
      formula: function (ctx) { return '배수 = (최신 런 건수 ÷ 최신 런 전체 732건) ÷ (전체 건수 ÷ 전체 3,504건). 예: 방송/미디어 (23÷732)/(57÷3,504) = ×1.88.'; },
      frac: function (ctx, d) {
        var tr = ((d.insights || {}).trend || []).filter(function (x) { return x.slug === ctx.slug; })[0] || {};
        return [['분자', '최신 런 해당 쟁점 ' + num(tr.latest) + '건'], ['분모', '최신 런 전체 732건 · 전체 3,504건']];
      },
      sources: ['insights.json (trend, latestRun)', 'news.json'], asOf: 'insights latestRun 2026-12-25 08:36 KST',
      limits: ['쟁점 태그는 자동 추출(근사 대응)입니다. 뉴스 한글 15태그 ↔ 의안·입장 영문 태그 매핑 공백이 있어 횡단 수치는 근사치입니다.', '태그가 없는 기사는 어느 쟁점으로도 집계되지 않습니다.'],
      value: function (ctx, d) {
        var tr = ((d.insights || {}).trend || []).filter(function (x) { return x.slug === ctx.slug; })[0] || {};
        return { n: ctx.value != null ? ctx.value : num(tr.latest), unit: '건', sub: '점유율 배수 ×' + (tr.ratio != null ? tr.ratio : '-') + ' · 전체 ' + num(tr.all) + '건' };
      },
      samples: function (ctx, d) {
        var ins = d.insights || {};
        var tr = (ins.trend || []).filter(function (x) { return x.slug === ctx.slug; })[0] || {};
        var m = (d.meta && d.meta.issues || []).filter(function (x) { return x.slug === ctx.slug; })[0] || {};
        var keys = [ctx.ko, tr.ko, m.ko].filter(function (k, i, a) { return k && a.indexOf(k) === i; });
        var arts = ((d.news || {}).articles || []).filter(function (a) {
          return (a.iss || []).some(function (i) { return keys.some(function (k) { return i === k || i.indexOf(k) === 0 || k.indexOf(i) === 0; }); });
        }).sort(byTsDesc);
        return arts.slice(0, 20).map(sNews);
      },
      tab: { hash: 'radar', label: '오늘의 쟁점 레이더 탭으로 이동' }
    },
    'trend.all': {
      title: '트렌드 키워드', unit: '종', deps: ['insights', 'meta'],
      def: '브리핑 상단 "트렌드 키워드로 좁히기"에 쓰는 뉴스 쟁점 태그 종수입니다(전체 점유율 대비 최신 런 점유율 배수와 함께 표시).',
      formula: '트렌드 키워드 15종 = insights.json trend 길이 (뉴스 한글 쟁점 태그 15종).',
      frac: [['분자', '트렌드 키워드 15종'], ['분모', '뉴스 쟁점 태그 전체 20종(meta.issues)']],
      sources: ['insights.json (trend)', 'meta.json (issues)'], asOf: 'insights latestRun 2026-12-25 08:36 KST',
      limits: ['배수는 자동 태그 기반 근사 지표입니다. 1.2배 이상 급증·0.6배 이하 감소로 읽습니다.'],
      value: function (ctx, d) { var t = (d.insights || {}).trend || []; return { n: num(t.length), unit: '종', sub: '쟁점 태그 20종 중 배수 표시 대상' }; },
      samples: function (ctx, d) {
        return ((d.insights || {}).trend || []).map(function (t) { return { t: t.ko, s: '최신 런 ' + num(t.latest) + '건 · ×' + t.ratio + ' · 전체 ' + num(t.all) + '건', k: 'trend', id: t.slug, ko: t.ko, v: String(t.latest), r: String(t.ratio) }; });
      },
      tab: { hash: 'radar', label: '오늘의 쟁점 레이더 탭으로 이동' }
    },
    'brief.picks': {
      title: '오늘의 픽', unit: '개', deps: ['meta'],
      def: '오늘의 픽 = 스냅샷 기준 최근 2~5일 사이 High 규제 뉴스(최대 12), 입법예고(부처별 1건·최대 4), 의안 발의(발의자별 1건·최대 4), 단체 반대/수정요구/건의 각 2건, 최신 단체 입장(최대 3)을 중복 사건 묶음 없이 한 줄 헤드라인으로 정리한 카드 수입니다.',
      formula: '카드 상한 29 = HIGH 뉴스 12 + 입법예고 4 + 의안 발의 4 + 단체 포인트 6(반대2·수정요구2·건의2) + 단체 입장 3. 실제 개수는 기간 내 후보가 없으면 줄어듭니다.',
      frac: [['분자', '선별된 픽 카드 수 (화면 값)'], ['분모', '범주별 상한 합 29개']],
      sources: ['news.json', 'bills.json', 'org-issues.json', 'stances.json'], asOf: '2026-12-25 08:38 KST 스냅샷',
      limits: ['최근 2~5일 후보 중 규칙(중복 사건 제거 · 기관/발의자별 1건)으로 고른 큐레이션입니다 — 전수가 아닙니다.', '카드를 누르면 원문 출처로 이동합니다.'],
      value: function (ctx, d) { return { n: ctx.value != null ? ctx.value : '', unit: '개', sub: '최근 2~5일 스냅샷 기준 · 범주별 상한 29' }; },
      samples: function () {
        var pk = (window.PANSE_BRIEF && window.PANSE_BRIEF.picks) ? window.PANSE_BRIEF.picks() : [];
        return (pk || []).map(function (p) { return { t: p.head, s: [p.cat, p.date, p.src].filter(Boolean).join(' · '), k: 'url', id: p.href }; });
      },
      tab: { hash: 'brief', label: '브리핑 탭으로 이동' }
    },
    'brief.pickscat': {
      title: function (ctx) { return '오늘의 픽 · ' + (PICK_CAT[ctx.cat] ? PICK_CAT[ctx.cat].label : ctx.cat); }, unit: '개', deps: ['meta'],
      subject: function (ctx) { return '오늘의 픽 범주 · ' + (PICK_CAT[ctx.cat] ? PICK_CAT[ctx.cat].label : (ctx.cat || '')); },
      def: function (ctx) { var c = PICK_CAT[ctx.cat]; return '오늘의 픽 카드 중 "' + (c ? c.label : ctx.cat) + '" 범주 카드 수입니다. ' + (c ? c.def : ''); },
      formula: function (ctx) { var c = PICK_CAT[ctx.cat]; return '카테고리 상한 ' + (c ? c.cap : '') + ' · 실제 ' + (ctx.value || '') + '건.'; },
      frac: function (ctx) { var c = PICK_CAT[ctx.cat]; return [['분자', '화면 값 ' + (ctx.value || '') + '건'], ['분모', '범주 상한 ' + (c ? c.cap : '') + '건']]; },
      sources: ['news.json', 'bills.json', 'org-issues.json', 'stances.json'], asOf: '2026-12-25 08:38 KST 스냅샷',
      limits: ['규칙 기반 큐레이션 범주이며 전수가 아닙니다. 카드를 누르면 원문 출처로 이동합니다.'],
      value: function (ctx, d) { var c = PICK_CAT[ctx.cat]; return { n: ctx.value != null ? ctx.value : '', unit: '개', sub: c ? c.def : '' }; },
      samples: function (ctx) {
        var pk = (window.PANSE_BRIEF && window.PANSE_BRIEF.picks) ? window.PANSE_BRIEF.picks() : [];
        return (pk || []).filter(function (p) { return p.cls === ctx.cat; }).map(function (p) { return { t: p.head, s: [p.cat, p.date, p.src].filter(Boolean).join(' · '), k: 'url', id: p.href }; });
      },
      tab: { hash: 'brief', label: '브리핑 탭으로 이동' }
    },

    /* ============ 5-3 전체 의원 디렉터리 ============ */
    'people.total': {
      title: '22대 현직 의원', unit: '명', deps: ['internal'],
      def: '22대 국회 현직 의원 전수(국회의장 포함)입니다. 이름·정당·상임위·지역구·선수와 대표발의·공동발의·세미나 접점·연구단체/모임 수를 붙였습니다.',
      formula: '현직 의원 301명 = internal.json lawmakers 길이 (국회의장 포함).',
      frac: [['분자', '22대 현직 의원 301명'], ['분모', '없음 — 전수']],
      sources: ['internal.json (lawmakers)', 'meta.json'], asOf: 'internal.json generatedAt 2026-12-25 KST',
      limits: ['정당·상임위가 "확인 중"으로 남은 의원은 공개 확인 전 값입니다.', '개인 연락처는 담지 않습니다.', '이름 기준 대조(동명이인 미분리)입니다.'],
      value: function (ctx, d) { var n = ((d.internal || {}).lawmakers || []).length; return { n: num(n), unit: '명', sub: '국회의장 포함 · 22대 현직 전수' }; },
      samples: function (ctx, d) { return peopleRows(d).sort(function (a, b) { return (b.sem - a.sem) || a.name.localeCompare(b.name, 'ko'); }).slice(0, 20).map(function (r) { return { t: r.name, s: [r.party, r.committee, r.district].filter(Boolean).join(' · '), k: 'net', id: r.name }; }); },
      tab: { hash: 'people', label: '사람·의원·정부 탭으로 이동' }
    },
    'people.sem': {
      title: '세미나 접점 보유 의원', unit: '명', deps: ['internal', 'seminar-lobby', 'lawmakers'],
      def: '세미나 접점(세미나 주최·단체 접점)이 1회 이상 공개 확인된 22대 의원 수입니다. 세미나 접점 = 세미나 주최 전수 집계(seminar-lobby.host_total), 없으면 lawmakers.json 15~22대 조인 합계(seminar_host_edges).',
      formula: '분자 = 세미나 접점 ≥1 의원 289명 / 분모 = 현직 의원 301명.',
      frac: function (ctx, d) { var rows = peopleRows(d); var n = rows.filter(function (r) { return r.sem > 0; }).length; return [['분자', '세미나 접점 ≥1 의원 ' + num(n) + '명'], ['분모', '현직 의원 ' + num(rows.length) + '명']]; },
      sources: ['seminar-lobby.json (lawmakers)', 'lawmakers.json (persons)', 'internal.json'],
      asOf: 'seminar-lobby.json generated 2026-12-26 · checked 2026-12-23 · lawmakers.json checked 2026-12-25',
      limits: [
        '공개 상세 세미나는 278건 표본(전수 23,483건)이라 접점 수는 과소집계일 수 있습니다.',
        '0은 "세미나 없음"이 아니라 "공개 집계 없음"일 수 있습니다.',
        '이름 기준 대조(동명이인 미분리) — 공동주최·접촉은 입장·동의가 아닙니다.'
      ],
      value: function (ctx, d) { var rows = peopleRows(d); var n = rows.filter(function (r) { return r.sem > 0; }).length; return { n: num(n), unit: '명', sub: '현직 의원 ' + num(rows.length) + '명 중' }; },
      samples: function (ctx, d) { return peopleRows(d).filter(function (r) { return r.sem > 0; }).sort(function (a, b) { return (b.sem - a.sem) || a.name.localeCompare(b.name, 'ko'); }).slice(0, 20).map(function (r) { return { t: r.name, s: '세미나 접점 ' + num(r.sem) + '회 · ' + (r.semSrc === 'lobby' ? 'seminar-lobby 주최 집계' : (r.semSrc === 'person' ? 'lawmakers.json 15~22대 조인 합계' : '공개 집계 없음')), k: 'net', id: r.name }; }); },
      tab: { hash: 'people', label: '사람·의원·정부 탭으로 이동' }
    },
    'people.grp': {
      title: '연구단체·모임 소속 의원', unit: '명', deps: ['internal', 'lawmaker-groups'],
      def: '연구단체·당 위원회/TF·원내외 모임 188곳 중 1곳 이상에 소속된 것으로 공개 확인된 22대 의원 수. 연구단체 72 · 당 위원회 64 · 당 TF 30 · 원내외 모임 14 · 기타 8곳입니다.',
      formula: '분자 = lawmaker-groups.json memberships 1,041행에서 의원별 소속 수 ≥1인 의원 296명 / 분모 301명.',
      frac: function (ctx, d) { var rows = peopleRows(d); var n = rows.filter(function (r) { return r.grp > 0; }).length; return [['분자', '소속 ≥1 의원 ' + num(n) + '명'], ['분모', '현직 의원 ' + num(rows.length) + '명']]; },
      sources: ['lawmaker-groups.json', 'internal.json'], asOf: 'lawmaker-groups.json as_of 2026-12-26',
      limits: [
        '증거 등급: 공식(official) 833행 · 보도(press) 208행.',
        '공식 페이지에서 확인되지 않은 낡은 API 107건 · 참석만 있는 11건 · 별칭 중복 3건은 제외했습니다.',
        '이름 기준 대조(동명이인 미분리) — 소속은 입장·동의가 아닙니다.'
      ],
      value: function (ctx, d) { var rows = peopleRows(d); var n = rows.filter(function (r) { return r.grp > 0; }).length; return { n: num(n), unit: '명', sub: '연구단체·당 위원회·모임 188곳 기준' }; },
      samples: function (ctx, d) { return peopleRows(d).filter(function (r) { return r.grp > 0; }).sort(function (a, b) { return (b.grp - a.grp) || (b.sem - a.sem) || a.name.localeCompare(b.name, 'ko'); }).slice(0, 20).map(function (r) { return { t: r.name, s: num(r.grp) + '곳 (연구 ' + r.rg + ' · 당 ' + r.pc + ' · 모임 ' + r.ex + ')', k: 'netgroups', id: r.name }; }); },
      tab: { hash: 'people', label: '사람·의원·정부 탭으로 이동' }
    },
    'people.two': {
      title: '2홉 기업 연결 의원', unit: '명', deps: ['internal', 'seminar-lobby', 'org-company-branches', 'lawmaker-groups', 'lawmakers'],
      def: '22대 현직 의원 중, 단체 접점 상대(협회·단체) 가운데 공개 기업 포트폴리오(상위 100개 단체의 회원사·소속 근거)를 보유한 단체가 1곳 이상 있는 의원 수입니다. "의원 → 단체 → 기업" 2홉 경로가 공개 데이터로 확인되는 의원입니다.',
      formula: '분자 = seminar-lobby.lawmakers[이름].partners(의원 제외) 중 org-company-branches.orgs(별칭 포함)에 있는 단체가 ≥1인 의원 50명 / 분모 = 현직 의원 301명.',
      frac: function (ctx, d) { var rows = peopleRows(d); var n = rows.filter(function (r) { return r.two; }).length; return [['분자', '2홉 기업 연결 의원 ' + num(n) + '명'], ['분모', '현직 의원 ' + num(rows.length) + '명 (internal.json)']]; },
      sources: ['seminar-lobby.json (lawmakers[].partners)', 'org-company-branches.json', 'internal.json'],
      asOf: 'seminar-lobby generated 2026-12-26 · org-company-branches generated 2026-12-26 · internal 2026-12-25 KST',
      limits: [
        '기업 포트폴리오는 상위 100개 단체만 공개 수집(포함 단체 11곳 · 598링크) — 100곳 밖 단체를 통한 2홉은 미수집입니다(0이 아니라 미확인).',
        '접점·공동주최는 입장·동의가 아닙니다.',
        '이름 기준 대조(동명이인 미분리) · 단체 별칭은 org-company-branches.meta.alias 기준입니다.'
      ],
      value: function (ctx, d) { var rows = peopleRows(d); var n = rows.filter(function (r) { return r.two; }).length; return { n: num(n), unit: '명', sub: '/ ' + num(rows.length) + '명 현직 의원' }; },
      samples: function (ctx, d) { return peopleRows(d).filter(function (r) { return r.two; }).sort(function (a, b) { return (b.sem - a.sem) || a.name.localeCompare(b.name, 'ko'); }).slice(0, 20).map(function (r) { return { t: r.name, s: '2홉 기업 연결 · 단체 접점 ' + num(r.partnerN) + ' · 세미나 접점 ' + num(r.sem) + '회', k: 'net', id: r.name }; }); },
      tab: { hash: 'people', label: '사람·의원·정부 탭으로 이동' }
    },

    'stances.total': {
      title: '입장 후보 (파이프라인 4요소)', unit: '건', deps: ['stances', 'meta'],
      def: '파이프라인 입장 후보 — 출처 URL·날짜·원문 인용·근거 4요소가 모두 채워진 단체·기업 입장 268건입니다.',
      formula: 'stances.json stances 길이 268건 (4요소 누락 0건).',
      frac: [['분자', '4요소 입장 268건'], ['분모', '없음 — 4요소 충족분만 수록']],
      sources: ['stances.json', 'meta.json'], asOf: '2026-12-25 08:38 KST 스냅샷',
      limits: ['자동 추출 입장으로 신뢰도(conf)가 붙고 일부 오분류가 있을 수 있습니다.', '이 중 9건을 입장 반전 후보로 검수(확정 0 · 후보 2 · 오탐 제외 7)했습니다.'],
      value: function (ctx, d) { var c = (d.meta || {}).counts || {}; return { n: num(c.stances), unit: '건', sub: '4요소 누락 ' + num(c.stanceMissing4) + '건' }; },
      samples: function (ctx, d) { return ((d.stances || {}).stances || []).slice().sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); }).slice(0, 20).map(function (s) { return { t: String(s.quote || s.subject || '').slice(0, 70), s: [s.org, s.issue, s.label, day(s.date)].filter(Boolean).join(' · '), k: 'org', id: s.org }; }); },
      tab: { hash: 'shifts', label: '입장 원장 & 반전 검수 탭으로 이동' }
    },

    'sources.ok': {
      title: '소스 정상 응답', unit: '', deps: ['meta'],
      def: '이번 수집 회차에 정상 응답한 소스 수 / 설정 소스 수. 소스는 정부·공공 공식 15 · 언론사 RSS 43 · 구글뉴스 36 · 해외 규제 7입니다.',
      formula: '소스 정상 = latestRun.sourcesOk 101 / sourcesConfigured 101. 이번 회차: 수집 6,484건 → 노이즈·무신호 3,979건 제거 → 신규 통과 139건(H28 · M73 · L38).',
      frac: [['분자', '정상 응답 101'], ['분모', '설정 소스 101']],
      sources: ['meta.json (latestRun)'], asOf: 'latestRun.finishedAt 2026-12-25 08:36 KST',
      limits: ['정상 응답은 HTTP 응답 성공을 뜻하며, 기사 내용의 정확성 검증이 아닙니다.'],
      value: function (ctx, d) { var r = (d.meta || {}).latestRun || {}; return { n: r.sourcesOk + '/' + r.sourcesConfigured, unit: '', sub: '수집 ' + num(r.collected) + '건 → 신규 통과 ' + num(r.newPassed) + '건' }; },
      samples: function (ctx, d) { var r = (d.meta || {}).latestRun || {}; return (r.byCategory || []).map(function (c) { return { t: c.ko, s: c.feeds + '피드 · ' + num(c.items) + '건 · 신규 통과 ' + num(c.newPassed) + '건', k: 'none' }; }); },
      tab: { hash: 'radar', label: '오늘의 쟁점 레이더 탭으로 이동' }
    },

    /* ============ 단체 프로파일 — og-sum KPI (ctx.org) ============ */
    'org.co': {
      title: '기업 (회원사·소속)', unit: '곳', deps: [], model: true,
      subject: function (ctx) { return '단체 프로파일 · ' + (ctx.org || ''); },
      def: '이 단체의 회원사·소속 기업으로 공개 근거(공홈 회원명단·보도자료·정부자료·기사)가 확인된 고유 기업 수. 같은 기업의 별칭·표기 차이는 정규화해 1개로 합칩니다.',
      formula: '분자 = portfolio.json에서 이 단체에 연결된 고유 기업 수(canonicalKey 정규화 병합). 분모 = 공개 기업 포트폴리오(상위 100개 단체).',
      frac: function (ctx, d) { var m = d._model || {}; return [['분자', '이 단체에 연결된 고유 기업 ' + num((m.cos || []).length) + '곳 (근거 ' + num(m.coRows) + '행)'], ['분모', '공개 포트폴리오 보유 단체 100곳']]; },
      sources: ['portfolio.json', 'org-company-branches.json', 'entity-aliases.json'], asOf: 'portfolio.json 2026-12-23 수집 · org-company-branches 2026-12-26',
      limits: [
        '공개 기업 포트폴리오는 상위 100개 단체만 수집 — 이 단체가 100곳 밖이면 0은 "회원사 없음"이 아니라 "미수집"입니다.',
        '관계(회원사·회장사·협의회·후원 등)이며 단체 입장은 기업 입장이 아닙니다.',
        '계열사는 명칭 기반 추정으로 묶습니다(공식 계열 편입 자료 아님).'
      ],
      value: function (ctx, d) { var m = d._model || {}; return { n: num((m.cos || []).length), unit: '곳', sub: '근거 ' + num(m.coRows) + '행 · 계열 클러스터 ' + num((m.groups || []).length) + '(추정)' }; },
      samples: function (ctx, d) { var m = d._model || {}; return (m.cos || []).slice(0, 20).map(function (c) { return { t: c.label, s: [(c.rels || []).join(' · '), c.subs && c.subs.length ? c.subs.join(' · ') : '', '근거 ' + c.r + '행', c.group ? '계열 ' + c.group.label + '(추정)' : ''].filter(Boolean).join(' · '), k: 'company', id: c.label }; }); },
      tab: { hash: 'companies', label: '기업 포트폴리오 탭으로 이동' }
    },
    'org.lm': {
      title: '접점 의원', unit: '명', deps: [], model: true,
      subject: function (ctx) { return '단체 프로파일 · ' + (ctx.org || ''); },
      def: '이 단체와 세미나 공동주최·단체 접점(간담회·행사참석·정책협의회·축사)이 공개 확인된 의원 수입니다.',
      formula: '분자 = seminar-lobby.json의 단체 접점 contacts + 세미나 공동주최 seminars(orgs)에서 이 단체가 걸린 고유 의원 수 — 단체 접점 N행 · 세미나 N행.',
      frac: function (ctx, d) { var m = d._model || {}; return [['분자', '접점 의원 ' + num((m.lms || []).length) + '명 (단체 접점 ' + num(m.conN) + '행 · 세미나 ' + num(m.semN) + '행)'], ['분모', '없음 — 공개 확인된 접점 의원만']]; },
      sources: ['seminar-lobby.json'], asOf: 'seminar-lobby.json generated 2026-12-26 · checked 2026-12-23',
      limits: [
        '접촉·공동주최는 입장·동의가 아닙니다.',
        '공개 상세 세미나 278건 · 단체 접점 158행 표본 기준 — 전수 23,483건의 나머지는 공개 export 대기로 미수집일 수 있습니다.',
        '이름 기준 대조(동명이인 미분리).'
      ],
      value: function (ctx, d) { var m = d._model || {}; return { n: num((m.lms || []).length), unit: '명', sub: '단체 접점 ' + num(m.conN) + '행 · 세미나 ' + num(m.semN) + '행' }; },
      samples: function (ctx, d) { var m = d._model || {}; return (m.lms || []).slice(0, 20).map(function (q) { var kinds = []; (q.contacts || []).forEach(function (ct) { if (ct.ty && kinds.indexOf(ct.ty) < 0) kinds.push(ct.ty); }); if (q.sems && q.sems.length) kinds.push('세미나'); return { t: q.name + (q.party ? ' (' + q.party + ')' : ''), s: '접점 ' + num(q.count) + '회 · ' + (kinds.join(' · ') || '공개 접점'), k: 'net', id: q.name }; }); },
      tab: { hash: 'people', label: '사람·의원·정부 탭으로 이동' }
    },
    'org.iss': {
      title: '쟁점', unit: '개', deps: [], model: true,
      subject: function (ctx) { return '단체 프로파일 · ' + (ctx.org || ''); },
      def: '이 단체가 입장·건의·모니터링을 낸 단체 DB 부모 쟁점 묶음 수. 원문 문구·입장·출처 URL이 있는 행을 쟁점별로 묶었습니다.',
      formula: '분자 = org-issues.json rows에서 이 단체의 행을 부모 쟁점(parent)별로 묶은 수 (입장·건의 N행). 분모 = 단체 DB 부모 쟁점 373개 전체.',
      frac: function (ctx, d) { var m = d._model || {}; return [['분자', '쟁점 ' + num((m.iss || []).length) + '개 묶음 (입장·건의 ' + num(m.issRows) + '행)'], ['분모', '단체 DB 부모 쟁점 373개']]; },
      sources: ['org-issues.json'], asOf: 'org-issues.json 스냅샷 2026-12-25',
      limits: ['단체 DB 쟁점 원장은 상위 100개 단체 4,237행(입장 3,886·모니터링 351)만 수록 — 전 단체 전수조사 전입니다.', '입장 라벨은 원문 문구 기반 자동 분류를 포함합니다.'],
      value: function (ctx, d) { var m = d._model || {}; return { n: num((m.iss || []).length), unit: '개', sub: '입장·건의 ' + num(m.issRows) + '행' }; },
      samples: function (ctx, d) { var m = d._model || {}; return (m.iss || []).slice(0, 20).map(function (p) { return { t: p.name, s: [p.stanceStr, p.law].filter(Boolean).join(' · ') + ' · ' + p.count + '행', k: 'issue', id: p.id || p.name }; }); },
      tab: { hash: 'shifts', label: '입장 원장 & 반전 검수 탭으로 이동' }
    },
    'org.psn': {
      title: '인물 (임원·사무국)', unit: '명', deps: [], model: true,
      subject: function (ctx) { return '단체 프로파일 · ' + (ctx.org || ''); },
      def: '이 단체의 임원·사무국 실무·전관·협의회 인물로 people.json에 공개 확인된 사람 수(이름 기준 묶음)입니다.',
      formula: '분자 = people.json people에서 이 단체 행의 고유 인물 수. 분모 = people.json 전체 1,666행 · 487개 단체.',
      frac: function (ctx, d) { var m = d._model || {}; return [['분자', '인물 ' + num((m.psn || []).length) + '명'], ['분모', 'people.json 1,666행 · 487개 단체']]; },
      sources: ['people.json'], asOf: 'people.json 스냅샷 (화면 확인 2026-12-26)',
      limits: ['people.json은 487개 단체 1,666행 공개 확인분만 수록 — 나머지 단체는 미수집입니다.', '개인 연락처는 담지 않습니다. 재임 여부는 확인일 기준입니다.'],
      value: function (ctx, d) { var m = d._model || {}; return { n: num((m.psn || []).length), unit: '명', sub: 'people.json 공개 확인분' }; },
      samples: function (ctx, d) { var m = d._model || {}; return (m.psn || []).slice(0, 20).map(function (q) { return { t: q.name, s: [q.role0, q.kind0, q.rows && q.rows[0] && q.rows[0].prevOrg ? '이전 ' + q.rows[0].prevOrg : ''].filter(Boolean).join(' · '), k: 'person', id: q.name }; }); },
      tab: { hash: 'people', label: '사람·의원·정부 탭으로 이동' }
    },
    'org.rel': {
      title: '연계·연대 단체', unit: '곳', deps: [], model: true,
      subject: function (ctx) { return '단체 프로파일 · ' + (ctx.org || ''); },
      def: '산하·연계 단체(org-hierarchy.json 위계 간선 — 산하·지부·위원회·상위 단체)와 연대 단체(statement-edges.json — 공동건의·공동성명·공동주최·연대참여)의 고유 단체 수를 합친 값입니다.',
      formula: '분자 = 산하·연계 N곳 + 연대 M곳. 분모 없음 — 공개 간선에서 확인된 단체만.',
      frac: function (ctx, d) { var m = d._model || {}; return [['분자', '산하·연계 ' + num((m.hier || []).length) + '곳 + 연대 ' + num((m.stmt || []).length) + '곳'], ['분모', '없음 — 공개 간선 확인분']]; },
      sources: ['org-hierarchy.json', 'statement-edges.json'], asOf: 'org-hierarchy checked 2026-12-25 · statement-edges checked 2026-12-25',
      limits: [
        '위계 647간선은 상위 100곳 중간 상태(대한간호협회 산하 표본 32행 등), 연대 46간선은 한경협 성명 게시판 표본 30건에서 뽑은 간선입니다.',
        '산하단체 입장을 모단체 입장으로 단정하지 않으며, 공동 참여는 입장 동일이 아닙니다.',
        '회원사 노드와 겹치는 간선은 기업 노드에 병기되어 여기서 빠집니다.'
      ],
      value: function (ctx, d) { var m = d._model || {}; return { n: num((m.hier || []).length + (m.stmt || []).length), unit: '곳', sub: '산하·연계 ' + num((m.hier || []).length) + ' · 연대 ' + num((m.stmt || []).length) }; },
      samples: function (ctx, d) {
        var m = d._model || {};
        var out = [];
        (m.hier || []).forEach(function (q) { var l = (q.links && q.links[0]) || {}; out.push({ t: q.label, s: ['산하·연계', l.rel, l.dir === 'in' ? '상위 단체' : '산하', l.region].filter(Boolean).join(' · '), k: 'org', id: q.label }); });
        (m.stmt || []).forEach(function (q) { var l = (q.links && q.links[0]) || {}; out.push({ t: q.label, s: ['연대', l.rel, l.issue].filter(Boolean).join(' · '), k: 'org', id: q.label }); });
        return out.slice(0, 20);
      },
      tab: { hash: 'research', label: '조사 층·네트워크 탭으로 이동' }
    },
    'org.spon': {
      title: '후원·MOU', unit: '곳', deps: [], model: true,
      subject: function (ctx) { return '단체 프로파일 · ' + (ctx.org || ''); },
      def: '이 단체에 후원·협찬·기부·MOU를 한 기업(상대방) 수 — sponsor-edges.json 공개 표본 기준입니다.',
      formula: '분자 = sponsor-edges.json edges 중 이 단체가 org인 행의 고유 상대방 수. 현재 표본은 대한간호협회 9건뿐입니다.',
      frac: function (ctx, d) { var m = d._model || {}; return [['분자', '후원·MOU 기업 ' + num((m.spon || []).length) + '곳'], ['분모', '없음 — 공개 표본만']]; },
      sources: ['sponsor-edges.json'], asOf: 'sponsor-edges generated_at 2026-12-25 · 표본: 대한간호협회',
      limits: ['대한간호협회 표본 9건뿐입니다 — 0은 "후원 없음"이 아니라 "공개 수집분 없음"입니다.', '금액은 공개된 것만(현물·현금 미합산), 후원 기업 입장을 단체 입장으로 단정하지 않습니다.'],
      value: function (ctx, d) { var m = d._model || {}; return { n: num((m.spon || []).length), unit: '곳', sub: 'sponsor-edges.json 공개 표본' }; },
      samples: function (ctx, d) { var m = d._model || {}; return (m.spon || []).slice(0, 20).map(function (q) { var l = (q.links && q.links[0]) || {}; return { t: q.label, s: [l.rel, l.event, l.amount ? num(l.amount) + '원 공개' : '금액 비공개'].filter(Boolean).join(' · '), k: 'company', id: q.label }; }); },
      tab: { hash: 'research', label: '조사 층·네트워크 탭으로 이동' }
    },
    'org.groups': {
      title: '계열 클러스터 (추정)', unit: '개', deps: [], model: true,
      subject: function (ctx) { return '단체 프로파일 · ' + (ctx.org || ''); },
      def: '이 단체 회원사·소속 기업 중 같은 계열(명칭 기반 추정)로 2곳 이상 묶이는 클러스터 수입니다. 공식 공정위 계열 편입 자료가 아니라 기업명 휴리스틱입니다.',
      formula: '분자 = 2곳 이상 묶인 계열 그룹 수. 예: 카카오 ↔ 카카오페이. 분모 없음.',
      frac: function (ctx, d) { var m = d._model || {}; return [['분자', '계열 클러스터 ' + num((m.groups || []).length) + '개'], ['분모', '없음 — 명칭 기반 추정']]; },
      sources: ['portfolio.json (엔티티 정규화 규칙: entity-aliases.json · network.js groupOf)'], asOf: 'portfolio.json 2026-12-23 수집',
      limits: ['명칭 기반 추정 — 다른 법인격은 노드를 합치지 않습니다.', '공식 계열 편입 자료가 아닙니다.'],
      value: function (ctx, d) { var m = d._model || {}; return { n: num((m.groups || []).length), unit: '개', sub: '명칭 기반 계열 추정' }; },
      samples: function (ctx, d) { var m = d._model || {}; return (m.groups || []).slice(0, 20).map(function (g) { return { t: g.group.label, s: '2홉 기업 ' + num(g.n) + '곳', k: 'none' }; }); },
      tab: { hash: 'companies', label: '기업 포트폴리오 탭으로 이동' }
    },

    /* ============ 단체 프로파일 — 상단 KPI (pf-stats) ============ */
    'org.port': {
      title: '포트폴리오 기업 연결', unit: '행', deps: ['portfolio', 'org-company-branches'],
      subject: function (ctx) { return '단체 프로파일 · ' + (ctx.org || ''); },
      def: '이 단체에 걸린 기업 포트폴리오 연결 행 수 — 같은 기업이 서로 다른 관계·출처로 여러 행을 가질 수 있습니다(고유 기업 수는 "기업" KPI 참고).',
      formula: '분자 = portfolio.json companies[].o 중 이 단체 인덱스에 해당하는 행 수. 고유 기업 수는 정규화 병합 후 별도.',
      frac: function (ctx, d) { var rows = orgPortRows(ctx, d); var u = {}; rows.forEach(function (r) { u[r.company] = 1; }); return [['분자', '연결 행 ' + num(rows.length) + '행'], ['분모', '고유 기업 ' + num(Object.keys(u).length) + '곳 (별칭 병합 전)']]; },
      sources: ['portfolio.json'], asOf: 'portfolio.json 2026-12-23 수집',
      limits: ['상위 100개 단체만 포트폴리오 수집 — 100곳 밖 단체는 0이 아니라 미수집.', '관계 증거이며 단체 입장은 기업 입장이 아닙니다.'],
      value: function (ctx, d) { var rows = orgPortRows(ctx, d); return { n: ctx.value != null ? ctx.value : num(rows.length), unit: '행', sub: '고유 기업 ' + num(uniq(rows.map(function (r) { return r.company; })).length) + '곳' }; },
      samples: function (ctx, d) { return orgPortRows(ctx, d).slice(0, 20).map(function (r) { return { t: r.company, s: [r.rel, r.detail, r.date, r.src].filter(Boolean).join(' · '), k: 'company', id: r.company }; }); },
      tab: { hash: 'companies', label: '기업 포트폴리오 탭으로 이동' }
    },
    'org.hier': {
      title: '위계 간선', unit: '간선', deps: ['org-hierarchy'],
      subject: function (ctx) { return '단체 프로파일 · ' + (ctx.org || ''); },
      def: 'org-hierarchy.json 위계 간선 중 이 단체가 상위(산하·지부·분회·위원회) 또는 하위(상위 단체)로 걸린 간선 수입니다.',
      formula: '분자 = 이 단체가 parent_org인 간선(자식 단체 있는 행) + child_org인 간선. 분모 = org-hierarchy 전체 647간선.',
      frac: function (ctx, d) { var x = orgHier(ctx, d); return [['분자', '산하 ' + num(x.out.length) + ' + 상위 ' + num(x.in.length) + ' = ' + num(x.out.length + x.in.length) + '간선'], ['분모', 'org-hierarchy 전체 647간선']]; },
      sources: ['org-hierarchy.json'], asOf: 'checked 2026-12-25',
      limits: ['상위 100곳 중간 상태 — 대한간호협회 산하 표본 32행 등 표본 위주이며 전 단체 공홈 전수조사가 원칙입니다.', '산하단체 입장을 모단체 입장으로 단정하지 않습니다. 개수 충돌은 병기합니다.'],
      value: function (ctx, d) { var x = orgHier(ctx, d); return { n: ctx.value != null ? ctx.value : num(x.out.length + x.in.length), unit: '간선', sub: '산하 ' + num(x.out.length) + ' · 상위 ' + num(x.in.length) }; },
      samples: function (ctx, d) { var x = orgHier(ctx, d); var out = x.out.map(function (e) { return { t: e.child_org, s: ['산하', e.hierarchy_type, e.region].filter(Boolean).join(' · '), k: 'org', id: e.child_org }; }); var inn = x.in.map(function (e) { return { t: e.parent_org, s: ['상위', e.hierarchy_type].filter(Boolean).join(' · '), k: 'org', id: e.parent_org }; }); return out.concat(inn).slice(0, 20); },
      tab: { hash: 'research', label: '조사 층·네트워크 탭으로 이동' }
    },
    'org.stmt': {
      title: '성명·브리핑 안건', unit: '건', deps: ['statement-edges', 'org-directions'],
      subject: function (ctx) { return '단체 프로파일 · ' + (ctx.org || ''); },
      def: '이 단체가 공동건의·공동성명·공동주최·연대참여한 입장 간선(statement-edges.json)과 주간브리핑 안건(org-directions.json)을 합친 수입니다.',
      formula: '분자 = statement-edges에서 이 단체가 from 또는 to인 간선 N건 + org-directions briefingIssues에서 이 단체인 안건 M건.',
      frac: function (ctx, d) { var x = orgStmt(ctx, d); return [['분자', '연대 간선 ' + num(x.edges.length) + '건 + 브리핑 안건 ' + num(x.briefs.length) + '건'], ['분모', '없음 — 공개 확인분']]; },
      sources: ['statement-edges.json', 'org-directions.json'], asOf: 'statement-edges checked 2026-12-25 · org-directions generatedAt 2026-12-25',
      limits: ['연대 간선은 한경협 성명 게시판 표본 30건에서 뽑은 46간선 — 표본 위주입니다.', '공동 참여는 입장 동일이 아닙니다.', '주간브리핑 안건은 협회 페이지별 방향 표본입니다.'],
      value: function (ctx, d) { var x = orgStmt(ctx, d); return { n: ctx.value != null ? ctx.value : num(x.edges.length + x.briefs.length), unit: '건', sub: '연대 간선 ' + num(x.edges.length) + ' · 브리핑 안건 ' + num(x.briefs.length) }; },
      samples: function (ctx, d) {
        var x = orgStmt(ctx, d); var out = [];
        x.edges.forEach(function (e) { var other = e.from_org === ctx.org || e.from_org === e._as ? e.to_org : e.from_org; out.push({ t: other + ' — ' + (e.edge_type || ''), s: [e.issue_bill, day(e.date)].filter(Boolean).join(' · '), k: 'org', id: other }); });
        x.briefs.forEach(function (b) { out.push({ t: b.title || '', s: [b.stance, b.issue, day(b.date)].filter(Boolean).join(' · '), k: 'url', id: b.source_url }); });
        return out.slice(0, 20);
      },
      tab: { hash: 'research', label: '조사 층·네트워크 탭으로 이동' }
    },
    'org.com': {
      title: '위원회', unit: '개', deps: ['org-directions', 'org-hierarchy'],
      subject: function (ctx) { return '단체 프로파일 · ' + (ctx.org || ''); },
      def: '이 단체의 위원회·협의회·분과·TF 수 — 위원장·위원 명단이 공개된 위원회(org-directions.json)와 위계 간선(org-hierarchy.json)에 잡힌 위원회를 합칩니다.',
      formula: '분자 = org-directions committees(이 단체) N개 + org-hierarchy 위계 간선 중 위원회·협의회·분과·TF M개.',
      frac: function (ctx, d) { var x = orgCom(ctx, d); return [['분자', '공개 위원회 ' + num(x.dir.length) + '개 + 위계 위원회 ' + num(x.hier.length) + '개'], ['분모', '없음 — 공개 확인분']]; },
      sources: ['org-directions.json', 'org-hierarchy.json'], asOf: '2026-12-25',
      limits: ['위원회 명단은 공개된 표본(23개 위원회 · 6개 단체)입니다.', '위원회 입장은 소속 기업 입장이 아닙니다.'],
      value: function (ctx, d) { var x = orgCom(ctx, d); return { n: ctx.value != null ? ctx.value : num(x.dir.length + x.hier.length), unit: '개', sub: '공개 위원회 ' + num(x.dir.length) + ' · 위계 위원회 ' + num(x.hier.length) }; },
      samples: function (ctx, d) {
        var x = orgCom(ctx, d); var out = [];
        x.dir.forEach(function (c) { out.push({ t: c['위원회'] || '', s: [c['분야'], c['위원장'] ? '위원장 ' + c['위원장'] + (c['위원장_소속'] ? '(' + c['위원장_소속'] + ')' : '') : '', c['소관팀']].filter(Boolean).join(' · '), k: 'url', id: c['출처URL'] }); });
        x.hier.forEach(function (e) { out.push({ t: e.child_org || ('(하위 단체명 미확인 — ' + (e.hierarchy_type || '위원회') + ')'), s: [e.hierarchy_type, '위계 간선', e.note ? String(e.note).slice(0, 44) : ''].filter(Boolean).join(' · '), k: e.child_org ? 'org' : 'url', id: e.child_org || e.evidence_url }); });
        return out.slice(0, 20);
      },
      tab: { hash: 'research', label: '조사 층·네트워크 탭으로 이동' }
    },
    'org.channels': {
      title: '확인 채널', unit: '칸', deps: ['channels', 'channels-blanks', 'org-directions'],
      subject: function (ctx) { return '단체 프로파일 · ' + (ctx.org || ''); },
      def: '이 단체 공홈 게시판 9종(보도자료·성명·주간브리핑·위원회 명단·산하단체·지부·회원 명단·임원진·행사·세미나·채용) 중 URL이 확인된 칸 수 / 점검한 칸 9. 빈칸은 사유를 기록합니다.',
      formula: '확인 채널 = channels.json channels(이 단체) N칸, 빈칸 사유 channels-blanks.json M칸 → 9칸 중 확인 N칸.',
      frac: function (ctx, d) { var x = orgChan(ctx, d); return [['분자', 'URL 확인 ' + num(x.chans.length) + '칸'], ['분모', '점검 9칸 (확인 ' + num(x.chans.length) + ' + 빈칸 ' + num(x.blanks.length) + ')']]; },
      sources: ['channels.json', 'channels-blanks.json', 'org-directions.json'], asOf: 'channels.json generatedAt 2026-12-25',
      limits: ['채널 전수조사는 1,818곳 중 303곳만 URL 확인이 있고 나머지는 빈칸 사유 기록 상태입니다.', '빈칸은 "채널 없음"이 아니라 "확인 못 함(사유 기록)"입니다.'],
      value: function (ctx, d) { var x = orgChan(ctx, d); return { n: ctx.value != null ? ctx.value : (x.chans.length + '/' + x.types.length), unit: '', sub: '점검 9칸 중 확인 ' + num(x.chans.length) + ' · 빈칸 ' + num(x.blanks.length) }; },
      samples: function (ctx, d) {
        var x = orgChan(ctx, d); var out = [];
        x.types.forEach(function (t) {
          var c = x.chans.filter(function (r) { return r.channel_type === t; })[0];
          if (c) { out.push({ t: t + ' · 확인', s: [c.total_count ? '총 ' + c.total_count + '건' : '', c.period, c.url ? String(c.url).replace(/^https?:\/\//, '').slice(0, 50) : ''].filter(Boolean).join(' · '), k: 'url', id: c.url }); return; }
          var b = x.blanks.filter(function (r) { return r.channel_type === t; })[0];
          out.push({ t: t + ' · 빈칸', s: b ? ((b.reason_code || '') + (b.note ? ' · ' + String(b.note).slice(0, 60) : '')) : '점검 기록 없음', k: 'none' });
        });
        return out;
      },
      tab: { hash: 'orgs', label: '단체 DB 탭으로 이동' }
    }
  };

  var PICK_CAT = {
    news: { label: 'HIGH 뉴스', cap: '12', def: '스냅샷 기준 최근 2일 High 규제 뉴스 중 쟁점 태그가 있고 중복 사건을 제거한 뒤 점수순으로 최대 12건.' },
    notice: { label: '입법예고', cap: '4', def: '최근 2일 입법예고 중 부처별 1건씩 최대 4건.' },
    bill: { label: '의안 발의', cap: '4', def: '최근 2일 계류 의안 발의 중 발의자별 1건씩 최대 4건.' },
    org: { label: '단체 포인트', cap: '6', def: '최근 5일 단체 DB 쟁점 원장 중 반대·수정요구·건의 각 2건(단체별 1건).' },
    stance: { label: '단체 입장', cap: '3', def: '최근 3일 파이프라인 4요소 입장 중 비중립·단체별 1건 최대 3건.' }
  };

  function uniq(arr) { var s = {}, o = []; arr.forEach(function (x) { if (!s[x]) { s[x] = 1; o.push(x); } }); return o; }

  /* 조직 프로파일 샘플 계산 헬퍼 (pf-stats) */
  function orgNamesOf(ctx, d) { return findOrgNameIn(d, ctx.org || ''); }
  function orgPortRows(ctx, d) {
    var p = d.portfolio || {}; var names = orgNamesOf(ctx, d);
    var idx = []; (p.orgNames || []).forEach(function (n, i) { if (inNames(names, n)) idx.push(i); });
    if (!idx.length) return [];
    var out = [];
    (p.companies || []).forEach(function (c) {
      (c.o || []).forEach(function (r) { if (idx.indexOf(r[0]) >= 0) out.push({ company: c.n, rel: r[1] || '', detail: r[2] || '', src: r[3] || '', date: r[4] || '', url: r[5] || '', note: r[6] || '' }); });
    });
    out.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    return out;
  }
  function orgHier(ctx, d) {
    var names = orgNamesOf(ctx, d); var out = [], inn = [];
    ((d['org-hierarchy'] || {}).edges || []).forEach(function (e) {
      if (inNames(names, e.parent_org) && e.child_org) out.push(e);
      else if (inNames(names, e.child_org)) inn.push(e);
    });
    return { out: out, in: inn };
  }
  function orgStmt(ctx, d) {
    var names = orgNamesOf(ctx, d); var edges = [], briefs = [];
    ((d['statement-edges'] || {}).edges || []).forEach(function (e) {
      if (inNames(names, e.from_org) || inNames(names, e.to_org)) { e._as = ctx.org; edges.push(e); }
    });
    ((d['org-directions'] || {}).briefingIssues || []).forEach(function (b) { if (inNames(names, b.org)) briefs.push(b); });
    return { edges: edges, briefs: briefs };
  }
  function orgCom(ctx, d) {
    var names = orgNamesOf(ctx, d); var dir = [], hier = [];
    ((d['org-directions'] || {}).committees || []).forEach(function (c) { if (inNames(names, c['단체'])) dir.push(c); });
    ((d['org-hierarchy'] || {}).edges || []).forEach(function (e) {
      if (!inNames(names, e.parent_org)) return;
      if (/위원회|협의회|분과|TF/.test(e.hierarchy_type || '') || /위원회|협의회/.test(e.child_org || '')) hier.push(e);
    });
    return { dir: dir, hier: hier };
  }
  function orgChan(ctx, d) {
    var names = orgNamesOf(ctx, d);
    var chans = ((d.channels || {}).channels || []).filter(function (c) { return inNames(names, c.org); });
    var blanks = ((d['channels-blanks'] || {}).blanks || []).filter(function (b) { return inNames(names, b.org); });
    var types = (d['org-directions'] || {}).channelTypes || ['보도자료', '성명·입장', '주간브리핑/정례브리핑', '위원회 명단', '산하단체·지부', '회원 명단', '임원진', '행사·세미나', '채용'];
    return { chans: chans, blanks: blanks, types: types };
  }

  /* ------------------------------------------------------------ DOM */
  var panel = null, backdrop = null, openToken = 0, cur = null, lastFocus = null;

  function ensureDom() {
    if (panel) return;
    backdrop = document.createElement('div'); backdrop.className = 'mi-backdrop'; backdrop.id = 'mi-backdrop';
    panel = document.createElement('aside'); panel.className = 'mi-panel'; panel.id = 'mi-panel';
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-labelledby', 'mi-title');
    panel.innerHTML = '<div class="mi-head"><div class="mi-head-main">' +
      '<div class="mi-eyebrow">METRIC INSPECTOR · 지표 설명</div>' +
      '<h2 class="mi-title" id="mi-title"></h2><div class="mi-subject" id="mi-subject"></div></div>' +
      '<button type="button" class="mi-close" id="mi-close" aria-label="닫기">×</button></div>' +
      '<div class="mi-body" id="mi-body"></div>';
    document.body.appendChild(backdrop); document.body.appendChild(panel);
    backdrop.addEventListener('click', close);
    panel.querySelector('#mi-close').addEventListener('click', close);
    panel.querySelector('#mi-body').addEventListener('click', onBodyClick);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && panel && panel.classList.contains('open')) { e.preventDefault(); e.stopPropagation(); close(); }
    }, true);
  }

  function isOpen() { return !!(panel && panel.classList.contains('open')); }

  function close() {
    if (!panel) return;
    openToken++;
    panel.classList.remove('open'); backdrop.classList.remove('open');
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (e) {} }
    lastFocus = null;
  }

  function goTab(t, ctx) {
    close();
    if (t.act === 'netonly') {
      if (location.hash !== '#' + t.hash) location.hash = t.hash;
      var tries = 0;
      (function tick() {
        var b = document.querySelector('#org-net-filter button[data-netonly]');
        if (b) { if (!b.classList.contains('active')) b.click(); return; }
        if (++tries < 80) setTimeout(tick, 100);
      })();
      return;
    }
    if (t.hash) { if (location.hash !== '#' + t.hash) location.hash = t.hash; }
  }

  function goSample(s) {
    if (!s) return;
    var k = s.k || 'none', id = s.id == null ? '' : String(s.id);
    if (k === 'none' || !id) return;
    if (k === 'url') { if (/^https?:\/\//i.test(id)) window.open(id, '_blank', 'noopener,noreferrer'); return; }
    if (k === 'trend') { open('trend', { slug: id, ko: s.ko, value: s.v, ratio: s.r }); return; }
    close();
    if (k === 'org') location.hash = 'org/' + enc(id);
    else if (k === 'company') location.hash = 'company/' + enc(id);
    else if (k === 'lawmaker') location.hash = 'lawmaker/' + enc(id);
    else if (k === 'person') location.hash = 'person/' + enc(id);
    else if (k === 'bill') location.hash = 'bill/' + enc(id);
    else if (k === 'issue') location.hash = 'issue/' + enc(id);
    else if (k === 'event') location.hash = 'event/' + enc(id);
    else if (k === 'net') { if (window.PANSE_NETWORK && window.PANSE_NETWORK.open) window.PANSE_NETWORK.open(id); }
    else if (k === 'netgroups') { if (window.PANSE_NETWORK && window.PANSE_NETWORK.open) window.PANSE_NETWORK.open(id, 'groups'); }
    else if (k === 'pair') { if (window.PANSE_QUAD && window.PANSE_QUAD.open) window.PANSE_QUAD.open(id); }
  }

  function onBodyClick(e) {
    var sb = e.target.closest ? e.target.closest('[data-mi-sample]') : null;
    if (sb) {
      var i = Number(sb.getAttribute('data-mi-sample'));
      if (cur && cur.samples && cur.samples[i]) goSample(cur.samples[i]);
      return;
    }
    var tb = e.target.closest ? e.target.closest('[data-mi-tab]') : null;
    if (tb && cur && cur.spec && cur.spec.tab) goTab(cur.spec.tab, cur.ctx);
  }

  /* ------------------------------------------------------------ 로딩·렌더 */
  function loadFor(spec, ctx) {
    var jobs = (spec.deps || []).map(function (n) {
      return get(n).then(function (d) { return [n, d]; }, function () { return [n, null]; });
    });
    if (spec.model) {
      jobs.push(new Promise(function (res) {
        if (ctx.org && window.PANSE_ORGNET && window.PANSE_ORGNET.model) {
          try { window.PANSE_ORGNET.model(ctx.org).then(function (m) { res(['_model', m]); }, function () { res(['_model', null]); }); }
          catch (e) { res(['_model', null]); }
        } else res(['_model', null]);
      }));
    }
    return Promise.all(jobs).then(function (pairs) { var d = {}; pairs.forEach(function (p) { d[p[0]] = p[1]; }); return d; });
  }

  function evalMaybe(v, ctx, d) { return typeof v === 'function' ? v(ctx, d) : v; }

  function renderSamples(host, list, failed) {
    if (!host) return;
    var cnt = document.getElementById('mi-sample-count');
    if (cnt) cnt.textContent = list.length ? ('실제 샘플 · 최대 20건 · ' + list.length + '건') : '최대 20건';
    if (failed) { host.innerHTML = '<div class="mi-empty">샘플을 불러오지 못했습니다.</div>'; return; }
    if (!list.length) {
      var msg = (cur && cur.spec && cur.spec.emptyText) || '표시할 샘플이 없습니다 — 공개 번들에 행 단위 목록이 없습니다(집계만 공개).';
      host.innerHTML = '<div class="mi-empty">' + esc(msg) + '</div>';
      return;
    }
    host.innerHTML = list.map(function (s, i) {
      var clickable = s.k && s.k !== 'none';
      var inner = '<span class="mi-s-main"><span class="mi-s-t">' + esc(s.t || '') + '</span>' + (s.s ? '<span class="mi-s-s">' + esc(s.s) + '</span>' : '') + '</span>';
      if (clickable) return '<button type="button" class="mi-sample" data-mi-sample="' + i + '">' + inner + '<span class="mi-s-go" aria-hidden="true">→</span></button>';
      return '<div class="mi-sample is-static">' + inner + '</div>';
    }).join('');
  }

  function buildBody(spec, ctx, d, key) {
    var v = (spec.value ? spec.value(ctx, d) : null) || {};
    if (ctx.value != null && ctx.value !== '') v.n = String(ctx.value);
    var nText = v.n != null && v.n !== '' ? String(v.n) : '—';
    var unit = v.unit != null && v.unit !== '' ? String(v.unit) : (spec.unit || '');
    if (unit && nText.length > unit.length && nText.slice(-unit.length) === unit) nText = nText.slice(0, -unit.length);
    var sub = v.sub || '';
    var def = evalMaybe(spec.def, ctx, d) || '';
    var formula = evalMaybe(spec.formula, ctx, d) || '';
    var frac = evalMaybe(spec.frac, ctx, d) || [];
    var sources = evalMaybe(spec.sources, ctx, d) || [];
    var asOf = evalMaybe(spec.asOf, ctx, d) || '';
    var limits = evalMaybe(spec.limits, ctx, d) || [];
    var subject = spec.subject ? spec.subject(ctx) : (ctx.org ? ('대상 · ' + ctx.org) : (ctx.ko ? ('대상 · ' + ctx.ko) : (ctx.kind ? ('대상 · ' + ctx.kind) : '')));
    var subjEl = document.getElementById('mi-subject');
    if (subjEl) { subjEl.textContent = subject; subjEl.hidden = !subject; }

    var h = '';
    h += '<div class="mi-value">' +
      '<div class="mi-value-row"><span class="mi-big" id="mi-big">' + esc(nText) + '</span>' + (unit ? '<span class="mi-unit">' + esc(unit) + '</span>' : '') + '</div>' +
      (sub ? '<div class="mi-value-sub">' + esc(sub) + '</div>' : '') + '</div>';
    h += '<p class="mi-def">' + esc(def) + '</p>';
    h += '<section class="mi-sec"><h4>산출식 · 분자/분모</h4>' +
      (formula ? '<p class="mi-formula">' + esc(formula) + '</p>' : '') +
      (frac && frac.length ? '<dl class="mi-frac">' + frac.map(function (f) { return '<div><dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd></div>'; }).join('') + '</dl>' : '') +
      '</section>';
    h += '<section class="mi-sec"><h4>원본 데이터 · 기준 시각</h4>' +
      '<div class="mi-files">' + (sources && sources.length ? sources.map(function (s) { return '<code class="mi-file">data/' + esc(s) + '</code>'; }).join('') : '<span class="mi-muted">—</span>') + '</div>' +
      (asOf ? '<div class="mi-asof"><span>as_of</span> ' + esc(asOf) + '</div>' : '') +
      '</section>';
    h += '<section class="mi-sec mi-limits"><h4>한계 · 제외 범위</h4>' +
      (limits && limits.length ? '<ul>' + limits.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' : '<p class="mi-muted">별도 한계 표기 없음.</p>') +
      '<p class="mi-honest">표기 원칙 — 0·빈칸은 "없음"이 아니라 "미수집·미확인"일 수 있습니다. 추정치는 문장에 "추정"으로 적습니다.</p></section>';
    h += '<section class="mi-sec"><h4>샘플 · 목록 <small id="mi-sample-count">최대 20건</small></h4>' +
      '<div class="mi-samples" id="mi-samples"><div class="mi-loading">샘플을 불러오는 중…</div></div></section>';
    if (spec.tab) h += '<div class="mi-foot"><button type="button" class="mi-tabbtn" data-mi-tab>' + esc(spec.tab.label || '원본 탭으로 이동') + ' →</button><span class="mi-kbd">Esc 닫기</span></div>';
    return h;
  }

  function open(key, ctx) {
    ensureDom();
    ctx = ctx || {};
    if (ctx.dataset && !ctx.value && ctx.dataset.value != null) ctx.value = ctx.dataset.value;
    var spec = SPECS[key];
    if (!spec) {
      spec = { title: key || '지표', unit: '', def: '이 지표의 설명은 아직 등록되지 않았습니다.', formula: '', frac: [], sources: [], asOf: '', limits: ['정의가 등록되지 않은 지표입니다 — 데이터 사전 갱신이 필요합니다.'], value: function (c) { return { n: c.value || '—', unit: '' }; }, samples: function () { return []; } };
    }
    if (spec.model && ctx.org == null && ctx.dataset && ctx.dataset.org) ctx.org = ctx.dataset.org;
    if (!lastFocus) { try { lastFocus = document.activeElement; } catch (e) {} }
    var tok = ++openToken;
    cur = { key: key, spec: spec, ctx: ctx, data: null, samples: [] };
    document.getElementById('mi-title').textContent = (typeof spec.title === 'function' ? spec.title(ctx) : spec.title) || key;
    var subjEl = document.getElementById('mi-subject'); if (subjEl) subjEl.textContent = '';
    var body = document.getElementById('mi-body');
    body.innerHTML = '<div class="mi-loading">지표 정의와 원본 데이터를 불러오는 중…</div>';
    body.scrollTop = 0;
    panel.classList.add('open'); backdrop.classList.add('open');
    document.body.style.overflow = 'hidden';
    try { document.getElementById('mi-close').focus({ preventScroll: true }); } catch (e) {}

    loadFor(spec, ctx).then(function (d) {
      if (tok !== openToken) return;
      cur.data = d;
      var html;
      try { html = buildBody(spec, ctx, d, key); }
      catch (err) { console.error('[panse metric]', err); body.innerHTML = '<div class="mi-loading">지표를 그리지 못했습니다.</div>'; return; }
      body.innerHTML = html; body.scrollTop = 0;
      var host = document.getElementById('mi-samples');
      var out;
      try { out = spec.samples ? spec.samples(ctx, d) : []; } catch (err2) { console.error('[panse metric samples]', err2); out = []; }
      Promise.resolve(out).then(function (list) {
        if (tok !== openToken) return;
        list = (list || []).slice(0, 20);
        cur.samples = list;
        renderSamples(host, list, false);
      }).catch(function (err3) {
        if (tok !== openToken) return;
        console.error('[panse metric samples]', err3);
        renderSamples(host, [], true);
      });
    });
  }

  /* 클릭 위임 — data-metric 이 있는 모든 숫자(캡처 단계에서 가로채 필터·드래그다운 충돌 방지) */
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-metric]') : null;
    if (!el) return;
    if (panel && panel.contains(el)) return;
    e.preventDefault(); e.stopPropagation();
    var ds = {};
    for (var i = 0; i < el.attributes.length; i++) {
      var a = el.attributes[i];
      if (a.name.indexOf('data-') === 0) ds[a.name.slice(5)] = a.value;
    }
    open(el.getAttribute('data-metric'), { dataset: ds, value: ds.value, slug: ds.slug, ko: ds.ko, org: ds.org, cat: ds.cat, kind: ds.kind, ratio: ds.ratio });
  }, true);

  window.PANSE_METRIC = {
    open: open, close: close, isOpen: isOpen,
    keys: function () { return Object.keys(SPECS); },
    has: function (k) { return !!SPECS[k]; }
  };
})();
