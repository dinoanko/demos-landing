/* ==========================================================================
   판세 PANSÉ — MASTER FUSION v1 · 프론트 v3 (2026-12-27)
   ① 첫화면 히어로 (#fusion-hero)
      H1 "누가 이 조항을 밀고, 누가 막는가" · 오늘의 마스터 숫자 4(클릭 → 분포 펼침)
      · 골든 3곳 실데이터 즉시 열기 · 교차 데이터셋 허브 Top 10 · 정직한 빈칸 영수증
   ② 엔티티 도시에 (#entity/<slug>) — 3초(Wow) → 30초(6축) → 3분(근거 영수증)
      데이터: data/fusion/fusion-summary.json
             data/fusion/golden/{samsung-electronics,kcci,coupang}.json
   ========================================================================== */
(function () {
  'use strict';

  var CACHE = {};
  var ENT = { slug: '', data: null, cat: '' };
  var HERO = { summary: null, open: '' };

  /* ------------------------------------------------------------- helpers */
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  function num(n) { var v = Number(n); return isFinite(v) ? v.toLocaleString('en-US') : '—'; }
  function pctOf(a, b) { return b ? (Number(a) / Number(b) * 100).toFixed(1) : '0.0'; }
  function clip(s, n) {
    s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n - 1).replace(/[\s,·]+$/, '') + '…' : s;
  }
  function dayStr(s) { return s ? String(s).slice(0, 10).replace(/-/g, '.') : '—'; }
  function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
  function safeUrl(u) { u = String(u || ''); return /^https?:\/\//i.test(u) ? u : ''; }
  function fmtKrw(n) {
    n = Number(n || 0);
    if (!n) return null;
    if (n >= 1e12) return (n / 1e12).toFixed(1) + '조 원';
    if (n >= 1e8) return (n / 1e8).toFixed(1) + '억 원';
    return num(n) + '원';
  }
  function fmtWeight(e) {
    if (!e) return '—';
    if (e.amount_krw) return fmtKrw(e.amount_krw);
    if (e.weight != null && e.weight !== '') return num(e.weight);
    return '—';
  }
  function getJson(path) {
    if (!CACHE[path]) {
      CACHE[path] = fetch(path + (window.PANSE_V ? '?v=' + window.PANSE_V : ''), { cache: 'no-cache' })
        .then(function (r) { if (!r.ok) throw new Error(path + ' HTTP ' + r.status); return r.json(); });
    }
    return CACHE[path];
  }
  function $all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  /* ------------------------------------------------------------- labels */
  var KIND_KO = {
    company: '기업', org: '단체', person: '인물', gov: '정부·기관', research: '연구기관',
    project: '정책연구과제', court: '법원', lawfirm: '로펌', group: '기업집단',
    party: '정당', issue: '쟁점'
  };
  var EDGE_KO = {
    ownership: '소유·출자', position: '직위·임원', membership: '가입·회원', hierarchy: '위계·계열',
    litigation: '소송·법원', counsel: '로펌', sanction: '제재', research_grant: '정책연구과제',
    regulation: '규제기관', revolving_door: '전관·인물이동', statement: '입장·성명', co_occurrence: '기사 동시출현'
  };
  var TIER_LABEL = { official: 'OFFICIAL', press_verified: 'PRESS_VERIFIED', press_single: 'PRESS_SINGLE', co_occurrence: 'CO_OCCURRENCE' };
  var TIER_KO = { official: '공식 문서', press_verified: '교차 보도', press_single: '단일 보도', co_occurrence: '같은 기사 동시출현' };
  var TIER_TONE = { official: 'lime', press_verified: 'violet', press_single: 'ink', co_occurrence: 'stone' };
  var CUR_KO = { 'true': ['현재 · 유효', 'cur-true'], 'false': ['과거 · 종료', 'cur-false'], 'unknown': ['시점 미상', 'cur-unknown'] };
  var DS_KO = {
    'dart-otr-cpr-invstmnt-20261226': 'DART 출자',
    'dart-hyslr-20261226': 'DART 최대주주',
    'dart-exctv-20261226': 'DART 임원',
    'ftc-designated-groups-20261226': '공정위 기업집단',
    'ftc-shareholders-20261226': '공정위 주주',
    'ftc-holding-hierarchy-20261226': '공정위 지주계층',
    'prism-projects-20261226': 'PRISM 정책연구',
    'bigkinds-lawsuits-20261226': '빅카인즈 소송',
    'canon:orgs.json': '단체 DB',
    'canon:org-hierarchy.json': '단체 위계',
    'canon:org-issues.json': '단체 쟁점',
    'canon:portfolio.json': '기업 포트폴리오',
    'canon:people.json': '인물',
    'canon:lawmakers.json': '의원',
    'canon:lawmaker-groups.json': '의원 모임',
    'canon:seminar-lobby.json': '세미나',
    'canon:statement-edges.json': '성명',
    'canon:sponsor-edges.json': '후원',
    'canon:stances.json': '입장',
    'canon:internal.json': '인물 이동'
  };
  function dsLabel(id) { return DS_KO[id] || id || '—'; }
  var SUBTYPE_KO = {
    largest_shareholder: '최대주주', affiliate_shareholder: '계열 주주', major_shareholder: '주요주주',
    equity_investment: '타법인 출자', business_group_member: '기업집단 계열',
    independent_director: '사외이사', registered_director: '등기임원', company_affiliation: '기업 겸직',
    council_participation: '협의회 참여', officer_member: '임원사', joined: '가입', member: '회원사',
    article_agency_mention: '규제기관 언급', article_court_mention: '법원 언급',
    article_lawfirm_mention: '로펌 언급', article_actor_cooccurrence: '행위자 동시출현',
    '연합회-지역상의/위원회': '연합회·지역상의', representative: '대표', officer: '임원',
    former_official: '전관', branch: '지부·산하', prism_project: 'PRISM 과제', neutral: '입장',
    joint_proposal: '공동발의', cohost: '공동주최', joint_statement: '공동성명', person_move: '인물이동'
  };
  var RECEIPT_KO = {
    equity_investment: '타법인 출자', shareholders: '주주', independent_directors: '사외이사',
    directors_officers: '등기임원', company_affiliation: '기업 겸직', people_positions: '인물·직책',
    law_firms: '로펌 동시출현', prism_research: 'PRISM 정책연구', litigation: '법원 동시출현',
    regulation: '규제기관 동시출현', membership: '협회·단체', hierarchy: '위계·계열',
    statements: '입장·성명', co_occurrence: '기사 동시출현', revolving_door: '전관·인물이동'
  };
  var AXES = [
    { key: 'ownership_hierarchy', no: '01', title: '소유 · 지배', en: 'OWNERSHIP · HIERARCHY' },
    { key: 'people_boards', no: '02', title: '임원 · 이사회', en: 'PEOPLE · BOARDS' },
    { key: 'associations', no: '03', title: '협회', en: 'ASSOCIATIONS · MEMBERSHIP' },
    { key: 'gov_research_regulation', no: '04', title: '정부연구 · 규제', en: 'GOV · RESEARCH · REGULATION' },
    { key: 'litigation_lawfirms', no: '05', title: '소송 · 로펌', en: 'LITIGATION · COUNSEL' },
    { key: 'co_occurrence', no: '06', title: '동시출현', en: 'CO-OCCURRENCE' }
  ];

  /* 골든 3곳 — 실데이터 즉시 열기 (수치는 golden/<slug>.json 에서 검증한 값) */
  var GOLDEN = [
    {
      slug: 'samsung-electronics', no: '01', name: '삼성전자', kind: '기업 · COMPANY', id: 'company:dart:00126380',
      stats: [['출자', '133곳 · 63.7조'], ['최대주주', '8.51%'], ['계열', '67개사']],
      line: 'DART 2025 사업보고서 — 133개 법인에 출자(장부가 63.7조 원), 최대주주 삼성생명 8.51%, 공정위 기업집단 삼성 67개사.'
    },
    {
      slug: 'kcci', no: '02', name: '대한상공회의소', kind: '단체 · ORG', id: 'org:대한상공회의소',
      stats: [['임원', '25명'], ['회원', '54곳'], ['법원 · 로펌', '30 · 18']],
      line: '교차 데이터셋 허브 1위 — 임원·직책 25명, 회원·소속 조직 54곳, 법원 30곳·로펌 18곳과 같은 기사 동시출현.'
    },
    {
      slug: 'coupang', no: '03', name: '쿠팡', kind: '기업 · COMPANY', id: 'company:dart:01019166',
      stats: [['계열', '16개사'], ['협회', '5곳'], ['공정위 · 대법원', '44 · 68']],
      line: '공정위 기업집단 쿠팡 16개사(동일인 김범석) · 5개 협회 가입 · 공정위 44·대법원 68 같은 기사 동시출현.',
      blank: 'DART 표본 외 · 미확인(표본 외)'
    }
  ];

  /* ------------------------------------------------------------- badges */
  function tierBadge(t) {
    var k = String(t || '').toLowerCase();
    if (!TIER_LABEL[k]) return '<span class="ent-nosrc">—</span>';
    return '<span class="ent-tier tier-' + esc(k) + '" title="evidence_tier — ' + esc(TIER_KO[k] || k) + '">' + esc(TIER_LABEL[k]) + '</span>';
  }
  function curBadge(c) {
    var k = String(c == null ? 'unknown' : c);
    var m = CUR_KO[k] || CUR_KO.unknown;
    return '<span class="ent-cur ' + m[1] + '" title="is_current=' + esc(k) + '">' + esc(m[0]) + '</span>';
  }

  /* ============================================================ ① HERO */
  function renderHero() {
    var host = document.getElementById('fusion-hero');
    if (!host) return;
    host.innerHTML = '<div class="fh-loading">마스터 융화 그래프를 불러오는 중…</div>';
    getJson('data/fusion/fusion-summary.json').then(function (S) {
      HERO.summary = S;
      host.innerHTML = heroHTML(S);
    }).catch(function (err) {
      console.error('[panse fusion hero]', err);
      host.innerHTML = '<div class="fh-loading">마스터 융화 데이터를 불러오지 못했습니다. (' + esc(err.message || err) + ')</div>';
    });
  }

  function heroHTML(S) {
    var T = S.totals || {};
    var E = T.entities || 0, ED = T.edges || 0;
    var tiers = T.evidence_tier_distribution || {};
    var official = tiers.official || 0;
    var officialPct = pctOf(official, ED);
    var hubs = S.cross_dataset_hubs_top30 || [];
    var hub1 = hubs[0] || {};
    var unsure = 0;
    if (S.resolver && S.resolver.unsure_total != null) unsure = S.resolver.unsure_total;
    var sanction = (T.edges_by_type && T.edges_by_type.sanction) || 0;
    var withEdges = T.entities_with_edges || 0;
    var asOf = dayStr((S.meta && S.meta.as_of) || '2026-12-27');
    var h = [];

    h.push('<div class="fh-shell">');
    /* top line */
    h.push('<div class="fh-topline">' +
      '<span class="fh-kicker"><i aria-hidden="true"></i>PANSÉ MASTER FUSION · v1</span>' +
      '<span class="fh-asof">12 RELATIONS × LINKER · AS OF ' + esc(asOf) + ' · 107,502 ENTITIES / 133,784 EDGES</span>' +
      '</div>');

    /* H1 */
    h.push('<h1 class="fh-title">누가 이 조항을 <span class="fh-hl">밀고</span>, 누가 <span class="fh-hl2">막는가</span></h1>');

    /* lead + golden jump */
    h.push('<div class="fh-subrow">' +
      '<p class="fh-lead"><b>' + num(E) + ' 엔티티 · ' + num(ED) + ' 관계.</b> DART 2,775사 출자·최대주주·임원, 공정위 기업집단 3종, PRISM 7,965개 정책연구과제, 빅카인즈 27,757행 소송·로펌, 판세 라이브 정본을 <b>12개 통제 관계 Statement와 Linker</b>로 하나의 그래프에 융화했습니다. 엔티티를 열면 <b>3초 → 30초 → 3분</b> 순서로 근거가 드러납니다.</p>' +
      '<div class="fh-jumprow"><span class="fh-jumpk">골든 3곳 바로 열기</span><div class="fh-golden-jump">' +
      GOLDEN.map(function (g) { return '<a class="fh-jump" href="#entity/' + g.slug + '"><span class="n">' + g.no + '</span>' + esc(g.name) + '</a>'; }).join('') +
      '</div></div>' +
      '</div>');

    /* master numbers — 4개 전부 클릭 가능 */
    h.push('<div class="fh-masters" role="group" aria-label="오늘의 마스터 숫자 4">');
    h.push('<button type="button" class="fh-master" data-fh-stat="entities" aria-expanded="false" aria-controls="fh-detail">' +
      '<span class="fm-k"><span>MASTER · 01</span><span class="fm-plus" aria-hidden="true">+</span></span>' +
      '<span class="fm-v">' + num(E) + '</span>' +
      '<span class="fm-l">엔티티</span>' +
      '<span class="fm-s">관계 보유 ' + num(withEdges) + ' · 11개 유형</span></button>');
    h.push('<button type="button" class="fh-master" data-fh-stat="edges" aria-expanded="false" aria-controls="fh-detail">' +
      '<span class="fm-k"><span>MASTER · 02</span><span class="fm-plus" aria-hidden="true">+</span></span>' +
      '<span class="fm-v">' + num(ED) + '</span>' +
      '<span class="fm-l">관계</span>' +
      '<span class="fm-s">12개 관계 유형 · 공식 ' + num(official) + '</span></button>');
    h.push('<button type="button" class="fh-master" data-fh-stat="official" aria-expanded="false" aria-controls="fh-detail">' +
      '<span class="fm-k"><span>MASTER · 03</span><span class="fm-plus" aria-hidden="true">+</span></span>' +
      '<span class="fm-v">' + officialPct + '%</span>' +
      '<span class="fm-l">공식 근거</span>' +
      '<span class="fm-s">' + num(official) + ' / ' + num(ED) + '</span></button>');
    h.push('<button type="button" class="fh-master fh-master-hub" data-fh-stat="hub" aria-expanded="false" aria-controls="fh-detail">' +
      '<span class="fm-k"><span>HUB · 04</span><span class="fm-plus" aria-hidden="true">+</span></span>' +
      '<span class="fm-v">대한상의</span>' +
      '<span class="fm-l">교차 허브 1위</span>' +
      '<span class="fm-s">DS ' + num(hub1.datasets) + ' · 관계 ' + num(hub1.edge_types) + ' · deg ' + num(hub1.degree) + '</span></button>');
    h.push('</div>');
    h.push('<div class="fh-detail" id="fh-detail" hidden></div>');

    /* golden 3 cards */
    h.push('<div class="fh-sec-head"><h2>골든 3곳 — 실데이터 즉시 열기</h2><span class="sub">3초 WOW → 30초 6축 → 3분 근거 영수증 · 카드를 누르면 엔티티 도시에로</span></div>');
    h.push('<div class="fh-golden-grid">');
    GOLDEN.forEach(function (g) {
      h.push('<a class="fh-gcard" href="#entity/' + g.slug + '" aria-label="' + esc(g.name) + ' 엔티티 도시에 열기">' +
        '<div class="fh-gtop"><span>GOLDEN ' + g.no + '</span><span>' + esc(g.kind) + '</span></div>' +
        '<div class="fh-gname">' + esc(g.name) + '</div>' +
        '<div class="fh-gid">' + esc(g.id) + '</div>' +
        '<div class="fh-gstats">' + g.stats.map(function (st) {
          return '<div class="fh-gstat"><span class="gl">' + esc(st[0]) + '</span><span class="gv">' + esc(st[1]) + '</span></div>';
        }).join('') + '</div>' +
        '<p class="fh-gline">' + esc(g.line) + '</p>' +
        '<div class="fh-gfoot">' + (g.blank ? '<span class="fh-gblank">' + esc(g.blank) + '</span>' : '<span class="fh-gtag">3단계 줌 열림</span>') + '<span class="go">엔티티 열기 →</span></div>' +
        '</a>');
    });
    h.push('</div>');

    /* cross dataset hubs top 10 */
    h.push('<div class="fh-sec-head"><h2>교차 데이터셋 허브 Top 10</h2><span class="sub">여러 데이터셋을 가로지르는 엔티티 · 골든 3곳만 카드로 열림</span></div>');
    h.push('<div class="fh-hubwrap"><div class="fh-hub-scroll"><table class="fh-hub"><thead><tr>' +
      '<th>#</th><th>엔티티</th><th>유형</th><th class="r">데이터셋</th><th class="r">관계 유형</th><th class="r">DEGREE</th><th>데이터셋 목록</th>' +
      '</tr></thead><tbody>');
    hubs.slice(0, 10).forEach(function (hb, i) {
      var goldenSlug = '';
      GOLDEN.forEach(function (g) { if (g.name === hb.name) goldenSlug = g.slug; });
      var dsList = hb.dataset_list || [];
      var tags = dsList.slice(0, 3).map(function (ds) { return '<span class="fh-tag' + (i === 0 ? ' lime' : '') + '" title="' + esc(ds) + '">' + esc(dsLabel(ds)) + '</span>'; }).join('') +
        (dsList.length > 3 ? '<span class="fh-tag" title="' + esc(dsList.slice(3).join(' · ')) + '">+' + (dsList.length - 3) + '</span>' : '');
      h.push('<tr' + (i === 0 ? ' class="fh-hub-top"' : '') + '>' +
        '<td class="rk">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</td>' +
        '<td>' + (goldenSlug ? '<a class="hn" href="#entity/' + goldenSlug + '">' + esc(hb.name) + '</a>' : '<span class="hn">' + esc(hb.name) + '</span>') + '</td>' +
        '<td><span class="ed-k">' + esc(KIND_KO[hb.kind] || hb.kind) + '</span></td>' +
        '<td class="r">' + num(hb.datasets) + '</td>' +
        '<td class="r">' + num(hb.edge_types) + '</td>' +
        '<td class="r">' + num(hb.degree) + '</td>' +
        '<td><div class="ds-tags">' + tags + '</div></td>' +
        '</tr>');
    });
    h.push('</tbody></table></div></div>');

    /* honest blank receipts */
    h.push('<div class="fh-honest">' +
      '<span class="hh-k">정직한 빈칸 영수증</span>' +
      '<span class="hh-i">UNSURE 대기 <b>' + num(unsure) + '</b></span>' +
      '<span class="hh-i">제재 원장 미통합 <b>(' + num(sanction) + ')</b></span>' +
      '<span class="hh-i">빅카인즈 = <b>같은 기사 동시출현</b> 기준</span>' +
      '<span class="hh-i hh-warn">DART 표본 외 = <b>미확인(표본 외)</b></span>' +
      '</div>');
    h.push('<div class="fh-dl"><span>원본 내려받기</span>' +
      '<a href="data/fusion/entities.parquet" download>entities.parquet · 3.1MB</a>' +
      '<a href="data/fusion/edges.parquet" download>edges.parquet · 8.0MB</a>' +
      '<a href="data/fusion/fusion-summary.json" download>fusion-summary.json · 109KB</a>' +
      '<span>· DuckDB-WASM 질의 준비 완료</span></div>');
    h.push('</div>');
    return h.join('');
  }

  function barsHTML(rows, total) {
    if (!rows.length) return '<div class="fh-detail-note">기록 없음 — 미확인.</div>';
    var max = rows.reduce(function (m, r) { return Math.max(m, Number(r[1]) || 0); }, 0) || 1;
    return '<div class="fh-bars">' + rows.map(function (r) {
      var v = Number(r[1]) || 0;
      var w = Math.max(1.5, (v / max) * 100);
      var tone = r[2] ? ' ' + r[2] : '';
      return '<div class="fh-bar"><span class="lb" title="' + esc(r[0]) + '">' + esc(r[0]) + '</span>' +
        '<span class="track"><span class="fill' + tone + '" style="width:' + w.toFixed(1) + '%"></span></span>' +
        '<span class="vv">' + num(v) + '<i> · ' + pctOf(v, total) + '%</i></span></div>';
    }).join('') + '</div>';
  }

  function statDetailHTML(kind) {
    var S = HERO.summary;
    if (!S) return '';
    var T = S.totals || {};
    var E = T.entities || 0, ED = T.edges || 0;
    var head = function (t, r) { return '<div class="fh-detail-h"><h3>' + esc(t) + '</h3><span>' + esc(r) + '</span></div>'; };
    if (kind === 'entities') {
      var kb = T.entities_by_kind || {};
      var rows = Object.keys(kb).map(function (k) { return [KIND_KO[k] || k, kb[k], '']; }).sort(function (a, b) { return b[1] - a[1]; });
      var R = S.resolver || {};
      var jud = R.judgments || {};
      return head('엔티티 ' + num(E) + ' — 유형 분포', 'entities_by_kind · 11개 유형') +
        barsHTML(rows, E) +
        '<p class="fh-detail-note">관계를 1개 이상 가진 엔티티 ' + num(T.entities_with_edges || 0) + '개 · 고립 노드 ' + num(Math.max(0, E - (T.entities_with_edges || 0))) + '개. Resolver 판정 — 병합 POSITIVE ' + num(jud.POSITIVE || 0) + ' · 비병합 NEGATIVE ' + num(jud.NEGATIVE || 0) + ' · UNSURE ' + num(jud.UNSURE || 0) + ' (큐 ' + num((R.unsure_total != null ? R.unsure_total : 0)) + '건, 병합 금지).</p>';
    }
    if (kind === 'edges') {
      var eb = T.edges_by_type || {};
      var order = ['ownership', 'position', 'co_occurrence', 'membership', 'research_grant', 'hierarchy', 'regulation', 'litigation', 'statement', 'counsel', 'revolving_door', 'sanction'];
      var erows = order.filter(function (k) { return eb[k] != null; }).map(function (k) { return [EDGE_KO[k] || k, eb[k], k === 'sanction' ? 'stone' : '']; });
      return head('관계 ' + num(ED) + ' — 관계 유형 분포', 'edges_by_type · 12개 유형') +
        barsHTML(erows, ED) +
        '<p class="fh-detail-note">sanction(제재) = 0 — 공정위 제재·처분 원장이 아직 융화에 미통합(v1). 빅카인즈 4종(litigation·counsel·regulation·co_occurrence)은 같은 기사 동시출현 근거로, 수임·당사자·제재 단정이 아닙니다.</p>';
    }
    if (kind === 'official') {
      var tr = T.evidence_tier_distribution || {};
      var trows = ['official', 'press_verified', 'press_single', 'co_occurrence'].filter(function (k) { return tr[k] != null; })
        .map(function (k) { return [TIER_LABEL[k] + ' · ' + TIER_KO[k], tr[k], TIER_TONE[k]]; });
      var ic = T.is_current_distribution || {};
      var irows = [['true', '현재 · 유효'], ['false', '과거 · 종료'], ['unknown', '시점 미상']].map(function (p) { return [p[1], ic[p[0]] || 0, p[0] === 'true' ? 'lime' : 'stone']; });
      return head('공식 근거 ' + pctOf(tr.official || 0, ED) + '% — evidence_tier 분포', 'evidence_tier_distribution · is_current_distribution') +
        barsHTML(trows, ED) +
        '<p class="fh-detail-note" style="margin-top:10px"><b>is_current 분포</b> — 현재 유효 ' + num(ic['true'] || 0) + ' · 과거 종료 ' + num(ic['false'] || 0) + ' · 시점 미상 ' + num(ic['unknown'] || 0) + '. OFFICIAL은 공시·공공 문서 원문, CO_OCCURRENCE는 같은 기사 동시출현(수임·당사자 아님)입니다.</p>' +
        barsHTML(irows, ED);
    }
    if (kind === 'hub') {
      var hubs = S.cross_dataset_hubs_top30 || [];
      var hb = hubs[0] || {};
      var dl = (hb.dataset_list || []).map(function (d) { return '<span class="fh-tag lime" title="' + esc(d) + '">' + esc(dsLabel(d)) + '</span>'; }).join('');
      var el = (hb.edge_type_list || []).map(function (e) { return '<span class="fh-tag" title="' + esc(e) + '">' + esc(EDGE_KO[e] || e) + '</span>'; }).join('');
      return head('교차 허브 1위 — ' + (hb.name || '') + ' (degree ' + num(hb.degree) + ')', (hb.id || '') + ' · 데이터셋 ' + num(hb.datasets) + ' · 관계 유형 ' + num(hb.edge_types)) +
        '<div class="fh-detail-tags"><span class="fh-detail-tk">데이터셋</span>' + dl + '</div>' +
        '<div class="fh-detail-tags"><span class="fh-detail-tk">관계 유형</span>' + el + '</div>' +
        '<p class="fh-detail-note">10개 데이터셋을 동시에 관통하는 유일한 노드 — 대한상공회의소의 엔티티 도시에(3초 → 30초 → 3분)에서 근거를 바로 엽니다.</p>' +
        '<p style="margin:8px 0 0"><a class="ent-btn primary" href="#entity/kcci">대한상공회의소 도시에 열기 →</a></p>';
    }
    return '';
  }

  /* ============================================================ ② ENTITY CITY */
  function renderEntity(slug) {
    var root = document.getElementById('entity-root');
    if (!root) return;
    var g = null;
    GOLDEN.forEach(function (x) { if (x.slug === slug) g = x; });
    if (!g) {
      root.innerHTML = '<div class="ent-wrap"><div class="ent-miss">' +
        '<div class="ent-miss-h">이 엔티티는 아직 골든 카드가 없습니다.</div>' +
        '<p>v1에서 3단계 줌(3초 → 30초 → 3분)이 열리는 곳은 골든 3곳뿐입니다. 2,775사 전수 카드는 융화 v1.1 인제스트 뒤에 열립니다.</p>' +
        '<div class="ent-switch">' + GOLDEN.map(function (x) { return '<a href="#entity/' + x.slug + '">' + esc(x.name) + ' 열기 →</a>'; }).join('') + '</div>' +
        '<p style="margin-top:12px"><a class="ent-btn" href="#brief">← 판세 브리핑으로</a></p>' +
        '</div></div>';
      return;
    }
    root.innerHTML = '<div class="ent-wrap"><div class="ent-loading">엔티티 도시에 — ' + esc(g.name) + '의 3단계 줌을 불러오는 중…</div></div>';
    getJson('data/fusion/golden/' + slug + '.json').then(function (d) {
      ENT.slug = slug; ENT.data = d; ENT.cat = '';
      root.innerHTML = entityHTML(d, g);
      window.scrollTo(0, 0);
    }).catch(function (err) {
      console.error('[panse entity]', err);
      root.innerHTML = '<div class="ent-wrap"><div class="ent-loading">엔티티 데이터를 불러오지 못했습니다. (' + esc(err.message || err) + ')</div></div>';
    });
  }

  function flattenReceipts(map) {
    var out = [];
    Object.keys(map || {}).forEach(function (cat) {
      (map[cat] || []).forEach(function (row) { out.push({ cat: cat, row: row }); });
    });
    return out;
  }

  function receiptRowsHTML(rows, cat) {
    var out = [];
    rows.forEach(function (r) {
      if (cat && r.cat !== cat) return;
      var row = r.row || {};
      var u = safeUrl(row.source_url);
      out.push('<tr data-receipt-cat="' + esc(r.cat) + '">' +
        '<td class="c-cat">' + esc(RECEIPT_KO[r.cat] || r.cat) + '</td>' +
        '<td class="c-cp">' + esc(row.counterpart || '—') + (row.counterpart_kind ? ' <span class="ent-cp-kind">' + esc(KIND_KO[row.counterpart_kind] || row.counterpart_kind) + '</span>' : '') + '</td>' +
        '<td class="c-label">' + esc(clip(row.label || '', 110)) + '<br><span class="ent-subtype">' + esc(SUBTYPE_KO[row.subtype] || row.subtype || '') + ' · ' + esc(dsLabel(row.source_dataset)) + '</span></td>' +
        '<td class="c-w">' + esc(fmtWeight(row)) + '</td>' +
        '<td>' + tierBadge(row.evidence_tier) + '</td>' +
        '<td>' + curBadge(row.is_current) + '</td>' +
        '<td class="c-date">' + esc(dayStr(row.as_of)) + '</td>' +
        '<td class="c-src">' + (u ? '<a class="ent-src" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(hostOf(u)) + ' ↗</a>' : '<span class="ent-nosrc">원문 없음</span>') + '</td>' +
        '</tr>');
    });
    return out.length ? out.join('') : '<tr><td colspan="8" class="ent-nosrc" style="padding:14px">해당 구분의 근거 영수증이 없습니다 — 미확인.</td></tr>';
  }

  function axisChips(key, a, dartCovered, kind) {
    var n = a.numbers || {}, top = a.top || [], chips = [];
    function push(label, value) { if (value != null && value !== '') chips.push({ label: label, value: String(value) }); }
    function blank(label, title) { chips.push({ label: label, blank: true, title: title || '표본 외 — 미확인' }); }
    var dartNote = kind === 'org'
      ? '단체(비영리) — DART 기업 공시 표본(2,775사) 밖 → 출자·주주·임원 미확인(표본 외)'
      : 'DART 정기보고서 표본(2,775사) 밖 — 비상장·미국상장 → 출자·주주·임원 미확인(표본 외)';

    if (key === 'ownership_hierarchy') {
      if (dartCovered) {
        push('타법인 출자', num(n.equity_out_targets || 0) + '곳');
        if (n.equity_out_book_amount_krw) push('출자 장부가', fmtKrw(n.equity_out_book_amount_krw));
        var ls = top.filter(function (t) { return t.subtype === 'largest_shareholder'; })[0];
        if (ls) push('최대주주', ls.counterpart + ' ' + num(ls.weight) + '%');
        if (n.shareholder_edges) push('주주 간선', num(n.shareholder_edges) + '건');
      } else {
        blank('DART 출자 · 최대주주', dartNote);
      }
      if (n.group_member_of) push('기업집단', "'" + n.group_member_of + "'" + (n.group_company_count ? ' ' + n.group_company_count + '개사' : '') + (n.group_owner ? ' · 동일인 ' + n.group_owner : ''));
      if (n.hierarchy_out) push('산하·계열', num(n.hierarchy_out) + '건');
      if (n.hierarchy_in) push('계열 편입', num(n.hierarchy_in) + '건');
      if (!dartCovered && !n.group_member_of && !n.hierarchy_out && !n.hierarchy_in) blank('소유·지배', '기록 없음');
    } else if (key === 'people_boards') {
      if (dartCovered) {
        push('사외이사', num(n.independent_directors || 0) + '명');
        push('등기임원', num(n.board_other_directors || 0) + '명');
      } else {
        blank('DART 사외이사 · 등기임원', dartNote);
      }
      if (n.company_affiliation) push('기업 겸직', num(n.company_affiliation) + '건');
      if (n.org_positions) push('단체 임원·직책', num(n.org_positions) + '건');
      if (n.positions_out) push('외부 직책', num(n.positions_out) + '건');
      if (n.revolving_door) push('전관·인물이동', num(n.revolving_door) + '건');
    } else if (key === 'associations') {
      if (n.membership_out) push('가입 단체', num(n.membership_out) + '곳');
      if (n.membership_in) push('회원사·소속', num(n.membership_in) + '곳');
      if (!n.membership_out && !n.membership_in) blank('가입·회원', '기록 없음');
    } else if (key === 'gov_research_regulation') {
      push('정책연구과제(PRISM)', num(n.research_grant_edges || 0) + '건');
      push('규제기관 동시출현', num(n.regulation_edges || 0) + '곳');
      push('입장·성명', num(n.statement_edges || 0) + '건');
    } else if (key === 'litigation_lawfirms') {
      push('법원 동시출현', num(n.litigation_edges || 0) + '곳' + (n.litigation_total_article_mentions ? ' · 기사 ' + num(n.litigation_total_article_mentions) + '회' : ''));
      push('로펌 동시출현', num(n.counsel_edges || 0) + '곳' + (n.counsel_total_article_mentions ? ' · 기사 ' + num(n.counsel_total_article_mentions) + '회' : ''));
    } else if (key === 'co_occurrence') {
      push('같은 기사 동시출현', num(n.co_occurrence_edges || 0) + '곳');
      push('총 언급', num(n.co_occurrence_total_mentions || 0) + '회');
    }
    return chips;
  }

  function entityHTML(d, g) {
    var ent = d.entity || {};
    var z3 = d.zoom_3s || {};
    var z30 = d.zoom_30s || {};
    var z3m = d.zoom_3m || {};
    var dartCovered = (ent.sources || []).indexOf('dart:universe') >= 0;
    var receipts = flattenReceipts(z3m.evidence_receipts || {});
    var totalReceipts = receipts.length;
    var kindKo = KIND_KO[ent.kind] || ent.kind || '';
    var h = [];

    h.push('<div class="ent-wrap">');

    /* crumbs + golden switcher */
    h.push('<nav class="ent-crumbs" aria-label="엔티티 도시에 경로">' +
      '<a href="#brief">← 판세 브리핑</a><span class="ent-sep">/</span><span>엔티티 도시에</span><span class="ent-sep">/</span><b>' + esc(ent.name) + '</b>' +
      '<div class="ent-switch" role="group" aria-label="골든 3곳 전환">' +
      GOLDEN.map(function (x) { return '<a href="#entity/' + x.slug + '"' + (x.slug === g.slug ? ' class="on" aria-current="page"' : '') + '>' + esc(x.name) + '</a>'; }).join('') +
      '</div></nav>');

    /* ---------------- 3초 · WOW ---------------- */
    h.push('<section class="ent-zoom ent-z3" aria-label="3초 — 한 문장">');
    h.push('<div class="ent-zhead"><span class="ent-step">3초</span><span class="ent-step-en">WOW</span><span class="ent-zrule"></span><span class="ent-kind">' + esc(kindKo) + ' · ' + esc(ent.kind) + ' · ' + esc(d.canonical_id) + '</span></div>');
    h.push('<div class="ent-hero">');
    h.push('<div class="ent-id">' + esc(d.canonical_id) + ' · confidence ' + esc(ent.confidence) + ' · degree ' + num(ent.degree) + ' · as of ' + esc(dayStr(d.as_of)) + '</div>');
    h.push('<h1 class="ent-name">' + esc(ent.name) + '</h1>');
    h.push('<p class="ent-headline">' + esc(z3.headline || '') + '</p>');
    h.push('<div class="ent-actions">' +
      '<button type="button" class="ent-btn primary" data-ent-share>공유 링크 복사</button>' +
      '<a class="ent-btn" href="#brief">← 브리핑으로</a>' +
      '<a class="ent-btn" href="data/fusion/golden/' + g.slug + '.json" target="_blank" rel="noopener">골든 JSON 원문 ↗</a>' +
      ((ent.aliases || []).length ? '<span class="ent-alias">별칭 ' + esc((ent.aliases || []).slice(0, 4).join(' · ')) + ((ent.aliases || []).length > 4 ? ' 외 ' + ((ent.aliases || []).length - 4) : '') + '</span>' : '') +
      '</div>');
    h.push('</div>');

    /* 핵심 숫자 3 */
    h.push('<div class="ent-kn-grid">');
    (z3.key_numbers || []).slice(0, 3).forEach(function (k) {
      var val = (typeof k.value === 'number') ? num(k.value) : String(k.value == null ? '—' : k.value);
      h.push('<div class="ent-kn">' +
        '<div class="ent-kn-v">' + esc(val) + '<small>' + esc(k.unit || '') + '</small></div>' +
        '<div class="ent-kn-l">' + esc(k.label || '') + '</div>' +
        '<div class="ent-kn-d">' + esc(k.detail || '') + '</div>' +
        '<span class="ent-kn-ds">' + esc(dsLabel(k.source_dataset)) + '</span>' +
        '</div>');
    });
    h.push('</div>');

    /* 정직 표기 */
    var notes = [];
    if (!dartCovered) {
      notes.push('<span class="blank-badge">미확인(표본 외)</span>');
      notes.push('<span>' + (ent.kind === 'org'
        ? '단체(비영리) — DART 기업 공시 표본(2,775사) 밖이라 출자·주주·임원 데이터는 숨기지 않고 <b>미확인(표본 외)</b>으로 둡니다.'
        : 'DART 정기보고서 표본(2,775사) 밖 — 비상장·미국상장 기업이라 출자·주주·임원 데이터는 숨기지 않고 <b>미확인(표본 외)</b>으로 둡니다.') + '</span>');
    }
    notes.push('<span>빅카인즈 법원·로펌·규제기관 수치는 <b>같은 기사 동시출현</b> 기준 — 수임·당사자·제재 단정 아님.</span>');
    h.push('<div class="ent-honest-note">' + notes.join('') + '</div>');

    /* 최강 연결 경로 3 */
    h.push('<h2 class="ent-sub-h">최강 연결 경로 3 <span>STRONGEST PATHS</span></h2>');
    h.push('<ol class="ent-paths">');
    (z3.strongest_paths || []).slice(0, 3).forEach(function (p, i) {
      var pathHtml = esc(p.path || '').replace(/—\[([^\]]+)\]→/g, '<span class="arr">—[$1]→</span>');
      h.push('<li class="ent-path">' +
        '<div class="ent-path-top"><span class="ent-path-no">0' + (i + 1) + '</span><span class="ent-path-hops">' + esc(p.hops) + '홉</span>' +
        (p.datasets || []).map(function (ds) { return '<span class="fh-tag">' + esc(dsLabel(ds)) + '</span>'; }).join('') + '</div>' +
        '<div class="ent-path-line">' + pathHtml + '</div>' +
        '<p class="ent-path-desc">' + esc(p.description || '') + '</p>' +
        '<div class="ent-path-edge">' + (p.edges || []).map(function (e) {
          var u = safeUrl(e.source_url);
          return '<span class="ent-path-e">' + esc(e.edge_type || '') + ':' + esc(e.subtype || '') + ' · ' + esc(fmtWeight(e)) + ' ' + tierBadge(e.evidence_tier) +
            (u ? ' <a class="ent-src" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">원문 ↗</a>' : '') + '</span>';
        }).join('') + '</div>' +
        '</li>');
    });
    h.push('</ol>');
    h.push('</section>');

    /* ---------------- 30초 · 6축 ---------------- */
    h.push('<section class="ent-zoom ent-z30" aria-label="30초 — 6축">');
    h.push('<div class="ent-zhead"><span class="ent-step">30초</span><span class="ent-step-en">6 AXES</span><span class="ent-zrule"></span><span class="ent-kind">소유·지배 → 임원·이사회 → 협회 → 정부연구·규제 → 소송·로펌 → 동시출현</span></div>');
    h.push('<div class="ent-axes">');
    AXES.forEach(function (ax) {
      var a = z30[ax.key] || { status: 'empty', summary: '', numbers: {}, top: [] };
      var st = String(a.status || 'empty');
      var stCls = st === 'confirmed' ? 'st-confirmed' : 'st-empty';
      var stLabel = st === 'confirmed' ? '확인 · CONFIRMED' : '미확인 · EMPTY';
      var chips = axisChips(ax.key, a, dartCovered, ent.kind);
      var top = a.top || [];
      var TOPN = 5;
      h.push('<article class="ent-axis" data-axis="' + esc(ax.key) + '">');
      h.push('<header class="ent-axis-head"><span class="ent-axis-no">' + ax.no + '</span><h3>' + esc(ax.title) + '</h3><span class="ent-status ' + stCls + '">' + stLabel + '</span></header>');
      h.push('<div class="ent-axis-en">' + esc(ax.en) + '</div>');
      h.push('<p class="ent-axis-sum">' + esc(a.summary || '기록 없음 — 미확인.') + '</p>');
      h.push('<div class="ent-chips">' + chips.map(function (c) {
        return c.blank
          ? '<span class="ent-chip blank" title="' + esc(c.title || '') + '">' + esc(c.label) + ' <b>미확인(표본 외)</b></span>'
          : '<span class="ent-chip">' + esc(c.label) + ' <b>' + esc(c.value) + '</b></span>';
      }).join('') + '</div>');
      if (top.length) {
        h.push('<ul class="ent-toplist">');
        top.forEach(function (t, i) {
          var u = safeUrl(t.source_url);
          h.push('<li data-ent-top' + (i >= TOPN ? ' hidden' : '') + '>' +
            '<div class="ent-tr-main"><span class="ent-cp">' + esc(t.counterpart || '') + '</span>' +
            (t.counterpart_kind ? '<span class="ent-cp-kind">' + esc(KIND_KO[t.counterpart_kind] || t.counterpart_kind) + '</span>' : '') +
            '<span class="ent-subtype">' + esc(SUBTYPE_KO[t.subtype] || t.subtype || '') + '</span>' +
            (t.weight != null ? '<span class="ent-w">' + esc(num(t.weight)) + '</span>' : '') +
            '</div>' +
            '<div class="ent-tr-meta">' + tierBadge(t.evidence_tier) + curBadge(t.is_current) +
            (u ? '<a class="ent-src" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(hostOf(u)) + ' ↗</a>' : '<span class="ent-nosrc">원문 없음</span>') +
            '<span class="ent-tr-label">' + esc(clip(t.label || '', 86)) + '</span></div>' +
            '</li>');
        });
        h.push('</ul>');
        if (top.length > TOPN) {
          h.push('<button type="button" class="ent-more" data-ent-expand aria-expanded="false">더 보기 — ' + (top.length - TOPN) + '건</button>');
        }
      } else {
        h.push('<div class="ent-empty-axis">이 축에 표시할 연결이 없습니다 — <b>미확인</b>.</div>');
      }
      h.push('</article>');
    });
    h.push('</div>');
    h.push('</section>');

    /* ---------------- 3분 · 근거 영수증 ---------------- */
    h.push('<section class="ent-zoom ent-z3m" aria-label="3분 — 근거 영수증">');
    h.push('<div class="ent-zhead"><span class="ent-step">3분</span><span class="ent-step-en">EVIDENCE RECEIPTS</span><span class="ent-zrule"></span><span class="ent-kind">' + num(totalReceipts) + '건 · 원문 직링크 · evidence_tier · is_current 3값</span></div>');
    h.push('<p class="ent-note">' + esc(z3m.note || '') + ' — <b>빅카인즈 4종은 같은 기사 동시출현(co_occurrence) 기준</b>(수임·당사자 아님). OFFICIAL=공식 문서 · PRESS_VERIFIED=교차 보도 · PRESS_SINGLE=단일 보도 · CO_OCCURRENCE=기사 동시출현.</p>');
    var counts = {};
    receipts.forEach(function (r) { counts[r.cat] = (counts[r.cat] || 0) + 1; });
    var catKeys = Object.keys(RECEIPT_KO).filter(function (k) { return counts[k]; });
    h.push('<div class="ent-cat-row" data-ent-cats role="group" aria-label="근거 영수증 구분 필터">' +
      '<button type="button" class="ent-cat active" data-ent-cat="">전체<span class="n">' + num(totalReceipts) + '</span></button>' +
      catKeys.map(function (k) {
        return '<button type="button" class="ent-cat" data-ent-cat="' + esc(k) + '">' + esc(RECEIPT_KO[k]) + '<span class="n">' + num(counts[k]) + '</span></button>';
      }).join('') + '</div>');
    h.push('<div class="ent-table-wrap"><table class="ent-receipts"><thead><tr>' +
      '<th>구분</th><th>상대</th><th>관계 · 라벨</th><th>가중치</th><th>EVIDENCE_TIER</th><th>IS_CURRENT</th><th>AS_OF</th><th>원문 SOURCE_URL</th>' +
      '</tr></thead><tbody id="ent-receipt-rows">' + receiptRowsHTML(receipts, '') + '</tbody></table></div>');
    h.push('</section>');

    /* footer honest */
    h.push('<div class="ent-foot-honest">' +
      '<span>정직 표기 — 빅카인즈 법원·로펌·규제기관·동시출현 = 같은 기사 동시출현(co_occurrence) 기준, 수임·당사자·제재 단정 아님</span>' +
      '<span>제재 원장 미통합(0) · UNSURE 대기 10,600</span>' +
      '<a href="#brief">← 판세 브리핑으로</a>' +
      '</div>');

    h.push('</div>');
    return h.join('');
  }

  /* ============================================================ events */
  function shareLink(btn) {
    var url = location.href;
    function done(ok) {
      btn.textContent = ok ? '복사됨 ✓' : '주소창 링크 복사';
      btn.classList.add('copied');
      setTimeout(function () { btn.textContent = '공유 링크 복사'; btn.classList.remove('copied'); }, 1800);
    }
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = url; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        done(ok);
      } catch (er) { done(false); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { done(true); }, fallback);
    } else fallback();
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;

    /* hero master stat toggle */
    var mb = t.closest('[data-fh-stat]');
    if (mb) {
      var kind = mb.getAttribute('data-fh-stat');
      var det = document.getElementById('fh-detail');
      var open = HERO.open !== kind;
      HERO.open = open ? kind : '';
      $all('[data-fh-stat]').forEach(function (b) {
        var on = b.getAttribute('data-fh-stat') === HERO.open;
        b.setAttribute('aria-expanded', on ? 'true' : 'false');
        var p = b.querySelector('.fm-plus');
        if (p) p.textContent = on ? '−' : '+';
      });
      if (det) {
        if (HERO.open) { det.innerHTML = statDetailHTML(HERO.open); det.hidden = false; }
        else { det.hidden = true; det.innerHTML = ''; }
      }
      return;
    }

    /* share link copy */
    var sh = t.closest('[data-ent-share]');
    if (sh) { shareLink(sh); return; }

    /* axis expand / collapse */
    var ex = t.closest('[data-ent-expand]');
    if (ex) {
      var card = ex.closest('.ent-axis');
      if (card) {
        var willOpen = ex.getAttribute('aria-expanded') !== 'true';
        ex.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        var items = card.querySelectorAll('[data-ent-top]');
        for (var i = 0; i < items.length; i++) { if (i >= 5) items[i].hidden = !willOpen; }
        var rest = Math.max(0, items.length - 5);
        ex.textContent = willOpen ? '접기' : '더 보기 — ' + rest + '건';
      }
      return;
    }

    /* receipt category filter */
    var cb = t.closest('[data-ent-cat]');
    if (cb && cb.closest('[data-ent-cats]')) {
      var cat = cb.getAttribute('data-ent-cat') || '';
      ENT.cat = cat;
      var btns = cb.parentNode.querySelectorAll('.ent-cat');
      for (var j = 0; j < btns.length; j++) btns[j].classList.toggle('active', btns[j] === cb);
      var tbody = document.getElementById('ent-receipt-rows');
      if (tbody && ENT.data) {
        tbody.innerHTML = receiptRowsHTML(flattenReceipts((ENT.data.zoom_3m || {}).evidence_receipts || {}), cat);
      }
      return;
    }
  });

  /* ============================================================ boot */
  function boot() { renderHero(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.PANSE_FUSION = { renderHero: renderHero, renderEntity: renderEntity };
})();
