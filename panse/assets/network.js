/* 판세 의원 연결망 v5 (2026-12-26) — 힘기반(force-directed) 공유노드 그래프
   상진 님 지시(텔레그램 #42·#43·#44 · #52·#53 · #57):
   - #52 "좀 더 시각화에 강력한 모델 없나 · 카카오 끼리는 연결도 되고 해야되는 거 아닌가"
   - #53 "생략도 넘 많은 듯"  → 협회 최대 8곳·기업 3~5곳 하드 컷 제거, 전원 표시(생략 0)
   - #57 "중복되는 건 묶어"   → (주)·주식회사·공백·가운뎃점·괄호 정규화 + 별칭으로 같은 기업·협회는 노드 1개(엣지 가중 합산)
   엔진: d3-force v3.0.0 (로컬 vendor panse/assets/vendor/d3-*.min.js — CDN 요청 0) + HTML5 Canvas(HiDPI DPR) 렌더러.
   표기 원칙: 같은 그룹 계열사는 다른 법인격이므로 노드는 유지하고 점선 계열 엣지·클러스터 hull 로만 묶는다.
             그룹 매칭은 공식 공정위 계열 편입 자료가 아니라 기업명 기준이므로 UI에 '(명칭 기반 계열 추정)'을 병기한다.
             소속·접촉은 입장·동의 아님 · 이름 기준 대조(동명이인 미분리). */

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
  function enc(s) { return encodeURIComponent(s); }
  function day(d) { return String(d || '').slice(0, 10).replace(/-/g, '.'); }
  function safeUrl(u) { u = String(u || ''); return /^https?:\/\//i.test(u) ? u : ''; }
  function trunc(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) + '…' : s; }
  function clip(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  /* 엣지 수 분리 표기(12-26 안뮤 합의): 총합이 확정 간선처럼 읽히지 않게
     `확정 N + 2차 M(공유 모임 A · 계열 B)` — 2차가 0이면 `확정 N`만. data 의 nLmLateral·nCoCo 를 동적으로 합산. */
  function edgeSummary(data, linkCount) {
    var lm = Number(data.nLmLateral || 0), co = Number(data.nCoCo || 0), sec = lm + co;
    var fixed = Math.max(0, Number(linkCount || 0) - sec);
    if (!sec) return '확정 ' + num(fixed);
    return '확정 ' + num(fixed) + ' + 2차 ' + num(sec) + '(공유 모임 ' + num(lm) + ' · 계열 ' + num(co) + ')';
  }

  var DRW = null;
  function drawer() {
    if (!DRW && window.PANSE_DRAWER) DRW = window.PANSE_DRAWER('netw');
    return DRW;
  }

  /* 보조 연결(2순위 토글) — 공동발의는 #42 반영으로 기본 지도에서 제외 */
  /* 2026-12-26 #129 Notion × Swiss 팔레트 — 딥블랙 · 라벤더 · 라임(짙은 올리브 테두리) · 에메랄드 · 스톤 그레이 */
  var SWINK = '#111111', SWLAV = '#8C7BF7', SWLAVD = '#4F3DC8', SWLIME = '#D9F870', SWOLIVE = '#5F6E12', SWEM = '#06A04B', SWEMD = '#057A39', SWSTONE = '#A9A9A2';
  var KIND = {
    bill: { color: '#06A04B', label: '의안 (대표발의)' },
    issue: { color: '#111111', label: '쟁점' },
    witness: { color: '#8C7BF7', label: '증인·참고인' },
    committee: { color: '#A9A9A2', label: '위원회' }
  };
  var ORG_COLOR = { '단체': '#8C7BF7', '정부기관': '#06A04B', '위원회': '#A9A9A2', '정당': '#111111', '국회·포럼': '#4F3DC8', '기업': '#4F3DC8', '미대조': '#A9A9A2' };
  var LEAF_COLOR = { mem: '#D9F870', act: '#8C7BF7', branch: '#A9A9A2' };
  var LEAF_LABEL = { mem: '회원·임원 소속', act: '협의회·행사·후원 등', branch: '지부·산하단체' };
  var HUB_COLOR = '#8C7BF7';
  var GROUP_COLOR = '#A9A9A2';
  /* 12-26 로컬 6종 통합 — 인물(스톤 그레이) · 산하·연계(바이올렛 딥) · 연대(세컨더리 잉크) · 후원·MOU(스톤) */
  var PSN_COLOR = '#A9A9A2';
  var HIER_COLOR = '#4F3DC8';
  var STMT_COLOR = '#575752';
  var SPON_COLOR = '#787872';

  var BADGE = {
    '의원': ['동료 의원', 'slb-law'],
    '단체': ['단체', 'slb-org'],
    '기업': ['기업', 'slb-com'],
    '정부기관': ['기관', 'slb-gov'],
    '위원회': ['위원회', 'slb-cmt'],
    '정당': ['정당', 'slb-party'],
    '국회·포럼': ['국회·포럼', 'slb-ass'],
    '미대조': ['미대조', 'slb-un']
  };
  function kindBadge(k) { var b = BADGE[k] || [k, 'slb-org']; return '<span class="slb ' + b[1] + '">' + esc(b[0]) + '</span>'; }
  function orgColor(k) { return ORG_COLOR[k] || '#8C7BF7'; }
  function kindLabel(k) { return k === '미대조' ? '주최명 · 마스터 미대조' : (k === '단체' ? '협회·단체' : k); }

  /* 연구단체 · 당 위원회·TF · 원내외 모임 (안뮤 batch1·2·3 2026-12-26 · 안코 검수)
     #129 Notion × Swiss 팔레트: 연구단체 잉크 · 당 위원회 라벤더 · 당 TF 딥 바이올렛 · 원내외 모임 에메랄드 · 기타 스톤 그레이 */
  var LGCAT = {
    research_group: { label: '연구단체', color: '#111111', soft: '#F4FBD8', bucket: 'rg' },
    party_committee: { label: '당 위원회', color: '#8C7BF7', soft: '#EFECFF', bucket: 'pc' },
    party_tf: { label: '당 TF', color: '#4F3DC8', soft: '#F7F7F5', bucket: 'pc' },
    external_forum: { label: '원내외 모임', color: '#06A04B', soft: '#E6F6EC', bucket: 'ex' },
    other: { label: '기타 모임', color: '#787872', soft: '#F3F3EF', bucket: 'ex' }
  };
  function lgCat(c) { return LGCAT[c] || LGCAT.other; }
  function lgBadge(c) { var m = lgCat(c); return '<span class="lg-badge lg-b-' + esc(c || 'other') + '">' + esc(m.label) + '</span>'; }
  function lgEvBadge(g) { return g === 'official' ? '<span class="lg-ev lg-ev-off">공식</span>' : '<span class="lg-ev lg-ev-pr">보도</span>'; }

  /* ---------- #57 정규화: 같은 법인/기업명·같은 협회는 무조건 노드 1개 ---------- */
  function stripCorp(s) {
    s = String(s == null ? '' : s);
    /* 괄호 부가표기 제거: (주) · (유) · (사) · (재) · (구) 등 */
    s = s.replace(/\([^)]*\)/g, '');
    s = s.replace(/㈜|㈲|주식회사|유한회사|유한책임회사|사단법인|재단법인|합자회사|합명회사/g, '');
    /* 공백·가운뎃점·하이픈·밑줄·점 부가표기 제거 */
    s = s.replace(/[\s\u00B7\u318D\u2027.\-_/,]/g, '');
    return s;
  }
  function normCorp(n) { return stripCorp(n).toLowerCase(); }
  function normOrgKey(n) { return stripCorp(n).toLowerCase(); }

  /* ---------- #86 정규화·별칭 규칙 정본 (panse/data/entity-aliases.json) ----------
     check_entity_dupes.py(파이썬)와 이 파일이 **같은 JSON** 을 읽어 같은 규칙을 쓴다.
     normCompany = 별칭표 적용 전 정규화(㈜·주식회사·괄호·공백·특수문자·한영 매칭·코리아/서비시스/korea 접미·생명보험≡생명),
     canonicalKey = 별칭표(alias_groups)까지 적용한 노드 병합 키 — 넷플릭스+넷플릭스코리아 → 1노드(aliases 보존). */
  var ALIAS_DOC = null, ALIAS_MAP = null, ALIAS_DISPLAY = null;
  var DEF_STRIP = ['㈜', '㈲', '주식회사', '유한회사', '유한책임회사', '합자회사', '합명회사', '사단법인', '재단법인'];
  var DEF_LATIN_RE = /\b(inc\.?|corp\.?|co\.?,?\s*ltd\.?|ltd\.?|llc|limited)\b/gi;
  var DEF_DROPS = ['코리아', '서비시스', 'korea'];
  var DEF_EQ = [['생명보험', '생명']];
  function setEntityAliases(doc) {
    if (doc && doc.version) {
      ALIAS_DOC = doc;
      ALIAS_MAP = {}; ALIAS_DISPLAY = {};
      var gs = doc.alias_groups || [];
      for (var i = 0; i < gs.length; i++) {
        var ck = rawCompanyKey(gs[i].canonical);
        ALIAS_MAP[ck] = ck; ALIAS_DISPLAY[ck] = gs[i].canonical;
        var ms = gs[i].members || [];
        for (var j = 0; j < ms.length; j++) ALIAS_MAP[rawCompanyKey(ms[j])] = ck;
      }
    }
    return ALIAS_DOC;
  }
  function rawCompanyKey(s) {
    s = String(s == null ? '' : s).trim();
    s = s.replace(/\([^)]*\)/g, '').replace(/\[[^\]]*\]/g, '');
    var toks = (ALIAS_DOC && ALIAS_DOC.strip_tokens) || DEF_STRIP;
    for (var i = 0; i < toks.length; i++) s = s.split(toks[i]).join('');
    if (ALIAS_DOC && ALIAS_DOC.latin_corp_re) { try { s = s.replace(new RegExp(ALIAS_DOC.latin_corp_re, 'gi'), ''); } catch (e) { s = s.replace(DEF_LATIN_RE, ''); } }
    else s = s.replace(DEF_LATIN_RE, '');
    s = s.replace(/[\s\u00B7\u318D\u2027.\-_/,·]/g, '');
    s = s.toLowerCase();
    var koe = (ALIAS_DOC && ALIAS_DOC.ko_en) || null;
    if (koe) {
      var ks = Object.keys(koe).sort(function (a, b) { return b.length - a.length; });
      /* 한국어 서비스명은 맨 앞에 올 때만 영문으로 — 중간 문자열 오치환 방지(예: 서비시스코리아 안의 '시스코') */
      for (var k = 0; k < ks.length; k++) if (s.indexOf(ks[k]) === 0) { s = String(koe[ks[k]]).toLowerCase() + s.slice(ks[k].length); break; }
    }
    var drops = (ALIAS_DOC && ALIAS_DOC.drop_suffixes) || DEF_DROPS;
    for (var g = 0; g < 5; g++) {
      var ch = false;
      for (var d = 0; d < drops.length; d++) { var dd = drops[d]; if (s.length > dd.length + 1 && s.slice(-dd.length) === dd) { s = s.slice(0, -dd.length); ch = true; } }
      if (!ch) break;
    }
    var eqs = (ALIAS_DOC && ALIAS_DOC.equivalences) || DEF_EQ;
    for (var q = 0; q < eqs.length; q++) { var from = eqs[q][0], to = eqs[q][1]; if (s.length > from.length && s.slice(-from.length) === from) s = s.slice(0, -from.length) + to; }
    return s;
  }
  function normCompany(n) { return rawCompanyKey(n); }
  function canonicalKey(n) { var k = rawCompanyKey(n); return (ALIAS_MAP && ALIAS_MAP[k]) || k; }
  function preferredCompanyLabel(variants, key, freq) {
    if (ALIAS_DISPLAY && ALIAS_DISPLAY[key]) return ALIAS_DISPLAY[key];
    var clean = variants.filter(function (v) { return !/[()㈜]|주식회사|유한회사/.test(v); });
    var pool = (clean.length ? clean : variants).slice();
    pool.sort(function (a, b) {
      if (a.length !== b.length) return a.length - b.length;
      var fa = freq ? (freq[a] || 0) : 0, fb = freq ? (freq[b] || 0) : 0;
      if (fb !== fa) return fb - fa;
      return a.localeCompare(b);
    });
    return pool[0] || '';
  }

  /* ---------- 계열사 그룹 규칙 (명칭 기반 계열 추정 · 공식 계열 편입자료 아님) ----------
     다른 법인격(카카오 ↔ 카카오페이 등)은 노드를 합치지 않고 점선 엣지·클러스터 hull 로만 묶는다.
     오탐 방지: 신한메디칼(의료기기)·KBI그룹·한미반도체·씨제이…연합회 등은 의도적으로 제외. */
  var GROUPS = [
    { id: 'kakao', label: '카카오', re: /^카카오/ },
    { id: 'naver', label: '네이버', re: /^네이버/ },
    { id: 'samsung', label: '삼성', re: /^삼성(전자|물산|증권|SDI|바이오|생명|화재|카드|SDS|중공업|엔지니어링|서울병원|웰스토리|에스원|디스플레이)/ },
    { id: 'sk', label: 'SK', re: /^SK(수펙스추구협의회|하이닉스|커뮤니케이션즈|테크엑스|플래닛|증권|이노베이션|텔레콤|C&C|네트웍스|바이오팜|에너지|$|그룹)/ },
    { id: 'hyundai-motor', label: '현대자동차그룹', re: /^(현대자동차|현대차|기아$|현대모비스|현대글로비스|현대제철|현대건설|현대카드|현대캐피탈|현대오토에버|현대위아|현대로템|현대엔지니어링)/ },
    { id: 'hd-hyundai', label: 'HD현대', re: /^(HD현대|현대중공업$|현대미포조선|현대삼호중공업)/ },
    { id: 'hyundai-dept', label: '현대백화점', re: /^현대백화점|^현대홈쇼핑/ },
    { id: 'lg', label: 'LG', re: /^LG(전자|화학|에너지솔루션|디스플레이|생활건강|유플러스|이노텍|사이언스|CNS|$|그룹)/ },
    { id: 'lotte', label: '롯데', re: /^롯데/ },
    { id: 'shinhan', label: '신한금융', re: /^(신한투자증권|신한은행|신한지주|신한금융지주|신한카드|신한라이프|신한캐피탈|신한펀드서비스|신한자산운용)/ },
    { id: 'kb', label: 'KB금융', re: /^KB(국민은행|증권|카드|캐피탈|저축은행|라이프|손해보험|자산운용|데이터시스템|신용정보)/ },
    { id: 'hana', label: '하나금융', re: /^(KEB하나은행|하나은행|하나증권|하나카드|하나캐피탈|하나저축은행|하나생명|하나손해보험|하나펀드서비스|하나금융지주)/ },
    { id: 'hanwha', label: '한화', re: /^한화/ },
    { id: 'posco', label: '포스코', re: /^포스코/ },
    { id: 'cj', label: 'CJ', re: /^CJ($|\s)/ },
    { id: 'doosan', label: '두산', re: /^두산/ },
    { id: 'gs', label: 'GS', re: /^GS($|그룹|글로벌|건설|에너지|리테일|칼텍스|이앤씨|파워|스포츠)/ },
    { id: 'kolon', label: '코오롱', re: /^코오롱/ },
    { id: 'hanjin', label: '한진', re: /^한진/ },
    { id: 'hyosung', label: '효성', re: /^효성/ },
    { id: 'dongwon', label: '동원', re: /^동원/ },
    { id: 'buyoung', label: '부영', re: /^부영/ },
    { id: 'kg', label: 'KG', re: /^KG(그룹|모빌리언스|모빌리티|이니시스|케미칼|스틸|에너지|패션)/ },
    { id: 'db', label: 'DB', re: /^DB(그룹|증권|손해보험|생명|금융|하이텍|월드|인프라)/ },
    { id: 'yujin', label: '유진', re: /^유진(그룹|기업|투자증권|홀딩스|건설|에너지)/ },
    { id: 'taekyung', label: '태경', re: /^태경(그룹|비케이|산업|케미칼)/ },
    { id: 'dongwha', label: '동화', re: /^동화(그룹|엔텍|기업|홀딩스)/ },
    { id: 'ecopro', label: '에코프로', re: /^에코프로/ },
    { id: 'hanmi', label: '한미약품그룹', re: /^(한미사이언스|한미약품)$/ },
    { id: 'samyang', label: '삼양그룹', re: /^(삼양라운드스퀘어|삼양홀딩스)$/ },
    { id: 'nhn', label: 'NHN', re: /^NHN/ },
    { id: 'netmarble', label: '넷마블', re: /^넷마블/ },
    { id: 'netflix', label: '넷플릭스', re: /^넷플릭스/ },
    { id: 'google', label: '구글', re: /^구글/ },
    { id: 'bytedance', label: '바이트댄스', re: /^바이트댄스/ },
    { id: 'coupang', label: '쿠팡', re: /^쿠팡/ },
    { id: 'toss', label: '토스', re: /^(비바리퍼블리카|토스|토스뱅크|토스증권|토스페이먼츠|토스인슈어런스)/ },
    { id: 'dunamu', label: '두나무', re: /^두나무/ }
  ];
  function groupOf(name) {
    var s = String(name == null ? '' : name);
    for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i].re.test(s)) return GROUPS[i];
    return null;
  }

  /* ================= 힘기반 공유노드 그래프 (d3-force + Canvas) ================= */
  function convexHull(pts) {
    var p = pts.slice().sort(function (a, b) { return a.x - b.x || a.y - b.y; });
    if (p.length < 3) return p;
    function cross(o, a, b) { return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x); }
    var lo = [], up = [], i;
    for (i = 0; i < p.length; i++) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p[i]) <= 0) lo.pop(); lo.push(p[i]); }
    for (i = p.length - 1; i >= 0; i--) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p[i]) <= 0) up.pop(); up.push(p[i]); }
    lo.pop(); up.pop();
    return lo.concat(up);
  }

  function forceGraph(host, buildData) {
    var d3 = window.d3;
    var stage = host.querySelector('.fg-stage');
    var cv = host.querySelector('.fg-canvas');
    var tip = host.querySelector('.fg-tip');
    var detail = host.querySelector('.fg-detail');
    var statusEl = host.querySelector('.fg-status');
    if (!d3 || !d3.forceSimulation) {
      if (statusEl) statusEl.textContent = '그래프 엔진(d3-force)을 불러오지 못했습니다. 아래 목록에서 전체 기업을 확인하세요.';
      return null;
    }
    var ctx = cv.getContext('2d');
    var W = 720, H = 560, dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));

    var data = buildData();
    var nodes = data.nodes, links = data.links, clusters = data.clusters || [];
    var byId = {}, clusterById = {};
    nodes.forEach(function (n) { byId[n.id] = n; });
    clusters.forEach(function (cl) { clusterById[cl.id] = cl; });
    nodes.forEach(function (n, i) {
      var a = i * 2.399963229728653, rr = 16 + 10.5 * Math.sqrt(i);
      n.x = W / 2 + Math.cos(a) * rr; n.y = H / 2 + Math.sin(a) * rr;
    });

    var adj = {};
    links.forEach(function (l) {
      (adj[l.s] = adj[l.s] || {})[l.t] = 1;
      (adj[l.t] = adj[l.t] || {})[l.s] = 1;
    });

    var simLinks = links.map(function (l) { return { source: l.s, target: l.t, kind: l.kind }; });
    /* 링크 거리·강도·전하 — 기존 값은 그대로 두고 12-26 통합 층(인물·산하·연대·후원)만 추가 */
    function _ldist(l) {
      var rb = Math.min(W, H);
      switch (l.kind) {
        case 'lm-lm': return 62;
        case 'law-org': return 100;
        case 'org-co': return 36;
        case 'group': return 22;
        case 'law-grp': return 96;
        case 'grp-peer': return 34;
        case 'hub-co': return rb * 0.27;
        case 'hub-spon': return rb * 0.31;
        case 'hub-psn': return rb * 0.34;
        case 'hub-lm': return rb * 0.405;
        case 'hub-hier': return rb * 0.44;
        case 'hub-iss': return rb * 0.47;
        case 'hub-stmt': return rb * 0.50;
        default: return 70;
      }
    }
    function _lstr(l) {
      switch (l.kind) {
        case 'lm-lm': return 0.035;
        case 'law-org': return 0.45;
        case 'org-co': return 0.7;
        case 'group': return 0.22;
        case 'law-grp': return 0.4;
        case 'grp-peer': return 0.26;
        case 'hub-co': return 0.55;
        case 'hub-spon': return 0.44;
        case 'hub-psn': return 0.40;
        case 'hub-lm': return 0.42;
        case 'hub-hier': return 0.38;
        case 'hub-iss': return 0.34;
        case 'hub-stmt': return 0.36;
        default: return 0.25;
      }
    }
    function _charge(d) {
      var t = d.type;
      if (t === 'law') return -520;
      if (t === 'hub') return -760;
      if (t === 'lm') return -78;
      if (t === 'iss') return -70;
      if (t === 'org') return -300;
      if (t === 'co') return d.ext ? -20 : -22;
      if (t === 'grp') return -260;
      if (t === 'lpeer') return -36;
      if (t === 'psn') return -52;
      if (t === 'hier' || t === 'stmt') return -84;
      if (t === 'spon') return -55;
      return -60;
    }
    var sim = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(simLinks).id(function (d) { return d.id; })
        .distance(_ldist)
        .strength(_lstr))
      .force('charge', d3.forceManyBody().strength(_charge).theta(0.9).distanceMax(340))
      .force('collide', d3.forceCollide(function (d) { return d.r + 1.8; }).iterations(1))
      .force('x', d3.forceX(function (d) { return (data.mode === 'org' && d._rf) ? (W / 2 + Math.cos(d._ang) * Math.min(W, H) * d._rf) : (W / 2); }).strength(function (d) { return (data.mode === 'org' && d._rf) ? 0.16 : 0.045; }))
      .force('y', d3.forceY(function (d) { return (data.mode === 'org' && d._rf) ? (H / 2 + Math.sin(d._ang) * Math.min(W, H) * d._rf) : (H / 2); }).strength(function (d) { return (data.mode === 'org' && d._rf) ? 0.16 : 0.09; }))
      .alphaDecay(0.022)
      .velocityDecay(0.42);

    /* #74 org mode — 층별 동심 링 목표각: 기업(안쪽) · 후원·인물 · 의원 · 산하 · 쟁점 · 연대(바깥) 순으로 겹침을 줄인다 */
    if (data.mode === 'org') {
      var ORG_RINGS = ['co', 'spon', 'psn', 'lm', 'hier', 'iss', 'stmt'];
      var byT = {};
      ORG_RINGS.forEach(function (t) { byT[t] = []; });
      nodes.forEach(function (n) { if (byT[n.type]) byT[n.type].push(n); });
      var RF = { co: 0.27, spon: 0.315, psn: 0.35, lm: 0.405, hier: 0.445, iss: 0.47, stmt: 0.50 };
      ORG_RINGS.forEach(function (t, ti) {
        var arr = byT[t], cnt = arr.length || 1;
        arr.forEach(function (n, i) {
          n._ang = -Math.PI / 2 + (i / cnt) * Math.PI * 2 + ti * 0.21;
          n._rf = t === 'co' ? ((i % 2) ? 0.305 : 0.235) : (t === 'psn' ? ((i % 2) ? 0.37 : 0.33) : RF[t]);
        });
      });
    }

    sim.stop();
    for (var ti = 0; ti < 150; ti++) sim.tick();

    var tf = { k: 1, x: 0, y: 0 };
    var st = { sel: null, hov: null, search: null, searchQ: '', group: null, labels: data.mode === 'org' ? 'all' : 'hub' };

    function resize() {
      var w = Math.round(stage.clientWidth || host.clientWidth || W);
      var h = Math.round(stage.clientHeight || H);
      if (w < 10 || h < 10) return;
      W = w; H = h;
      dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }

    function bounds(list) {
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      list.forEach(function (n) {
        if (n.x < x0) x0 = n.x; if (n.x > x1) x1 = n.x;
        if (n.y < y0) y0 = n.y; if (n.y > y1) y1 = n.y;
      });
      return { x0: x0, y0: y0, x1: x1, y1: y1 };
    }
    function fitNodes(list, pad) {
      list = (list && list.length) ? list : nodes;
      pad = pad == null ? 46 : pad;
      var b = bounds(list);
      var bw = Math.max(1, b.x1 - b.x0), bh = Math.max(1, b.y1 - b.y0);
      var k = Math.min((W - pad * 2) / bw, (H - pad * 2) / bh);
      k = Math.max(0.12, Math.min(2.4, k));
      tf.k = k; tf.x = W / 2 - k * (b.x0 + b.x1) / 2; tf.y = H / 2 - k * (b.y0 + b.y1) / 2;
    }
    function frameNodes(list, kmax) {
      list = (list && list.length) ? list : nodes;
      var b = bounds(list), pad = 90;
      var bw = Math.max(1, b.x1 - b.x0), bh = Math.max(1, b.y1 - b.y0);
      var k = Math.min((W - pad) / bw, (H - pad) / bh);
      k = Math.max(0.35, Math.min(kmax || 2.4, k));
      tf.k = k; tf.x = W / 2 - k * (b.x0 + b.x1) / 2; tf.y = H / 2 - k * (b.y0 + b.y1) / 2;
    }

    function computeHi() {
      var set = null;
      function add(id) { (set = set || {})[id] = 1; }
      function addNbr(id) { var a = adj[id]; if (a) Object.keys(a).forEach(add); }
      if (st.group && clusterById[st.group]) {
        clusterById[st.group].members.forEach(function (m) { add(m.id); addNbr(m.id); });
        if (data.lawName) add('law:' + data.lawName);
      } else if (st.search && st.search.length) {
        st.search.forEach(function (id) { add(id); addNbr(id); });
      } else if (st.sel) {
        add(st.sel.id); addNbr(st.sel.id);
        if (st.sel.cluster) st.sel.cluster.members.forEach(function (m) { add(m.id); });
      } else if (st.hov) {
        add(st.hov.id); addNbr(st.hov.id);
      }
      return set;
    }

    var raf = null;
    function schedule() {
      if (raf) return;
      raf = requestAnimationFrame(function () { raf = null; draw(); });
    }
    sim.on('tick', schedule);
    sim.on('end', schedule);

    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, W, H);
      var k = tf.k, hi = computeHi();

      /* 1) 계열사 클러스터 hull (명칭 기반 계열 추정) */
      clusters.forEach(function (cl) {
        var pts = cl.members.map(function (m) { return { x: m.x * k + tf.x, y: m.y * k + tf.y }; });
        if (pts.length < 2) return;
        var dim = hi && !cl.members.some(function (m) { return hi[m.id]; });
        var hull = convexHull(pts);
        var cx = 0, cy = 0;
        hull.forEach(function (p) { cx += p.x; cy += p.y; });
        cx /= hull.length || 1; cy /= hull.length || 1;
        var pad = 15;
        var poly = hull.map(function (p) {
          var dx = p.x - cx, dy = p.y - cy, d = Math.sqrt(dx * dx + dy * dy) || 1;
          return { x: p.x + dx / d * pad, y: p.y + dy / d * pad };
        });
        /* 멤버가 화면에서 넓게 흩어진 클러스터(다른 협회에 걸친 계열)는 큰 삼각형 hull 이 오히려 방해 → 점선 엣지만 */
        var hx0 = 1e9, hy0 = 1e9, hx1 = -1e9, hy1 = -1e9;
        poly.forEach(function (p) { if (p.x < hx0) hx0 = p.x; if (p.x > hx1) hx1 = p.x; if (p.y < hy0) hy0 = p.y; if (p.y > hy1) hy1 = p.y; });
        var hdiag = Math.sqrt((hx1 - hx0) * (hx1 - hx0) + (hy1 - hy0) * (hy1 - hy0));
        if (hdiag > 110) { cl._poly = null; cl._dim = !!dim; return; }
        ctx.beginPath();
        poly.forEach(function (p, i) { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
        ctx.closePath();
        ctx.fillStyle = dim ? 'rgba(140,123,247,.015)' : 'rgba(140,123,247,.05)';
        ctx.fill();
        ctx.strokeStyle = dim ? 'rgba(140,123,247,.14)' : 'rgba(140,123,247,.45)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
        cl._poly = poly;
        cl._dim = !!dim;
      });

      /* 2) 엣지 */
      links.forEach(function (l) {
        var a = l.sn || byId[l.s], b = l.tn || byId[l.t];
        if (!a || !b) return;
        var x1 = a.x * k + tf.x, y1 = a.y * k + tf.y, x2 = b.x * k + tf.x, y2 = b.y * k + tf.y;
        var lit = !hi || (hi[l.s] && hi[l.t]);
        var lw = l.kind === 'lm-lm' ? 0.85 : (l.kind === 'law-org' ? (0.9 + Math.min(l.w || 1, 3) * 0.55)
          : (l.kind === 'org-co' ? (0.55 + Math.min((l.w || 1) - 1, 2) * 0.30)
            : (l.kind === 'group' ? 1.0 : (l.kind === 'law-grp' ? 1.5 : (l.kind === 'grp-peer' ? 0.7 : (l.kind === 'hub-co' ? (0.75 + Math.min((l.w || 1) - 1, 2) * 0.25) : (l.kind === 'hub-lm' ? (0.95 + Math.min((l.w || 1) - 1, 3) * 0.32) : (l.kind === 'hub-iss' ? (1.0 + Math.min((l.w || 1) - 1, 3) * 0.26) : 0.8))))))));
        var la = l.kind === 'lm-lm' ? 0.42 : (l.kind === 'org-co' ? 0.40 : (l.kind === 'law-org' ? 0.85 : (l.kind === 'group' ? 0.55 : (l.kind === 'law-grp' ? 0.8 : (l.kind === 'grp-peer' ? 0.42 : (l.kind === 'hub-co' ? 0.50 : (l.kind === 'hub-lm' ? 0.72 : (l.kind === 'hub-iss' ? 0.68 : 0.60))))))));
        ctx.globalAlpha = lit ? la : 0.07;
        ctx.strokeStyle = l.color || '#A9A9A2';
        ctx.lineWidth = Math.max(0.45, lw * k);
        ctx.setLineDash(l.kind === 'group' ? [2.5, 2.5] : (l.dash ? [5, 3] : []));
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      });
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      /* 3) 노드 */
      nodes.forEach(function (n) {
        var x = n.x * k + tf.x, y = n.y * k + tf.y;
        if (x < -40 || y < -40 || x > W + 40 || y > H + 40) return;
        var rr = Math.max(1.8, n.r * k);
        var lit = !hi || hi[n.id];
        ctx.globalAlpha = lit ? 1 : 0.13;
        ctx.beginPath();
        ctx.arc(x, y, rr, 0, Math.PI * 2);
        if (n.type === 'co' && n.ext) {
          ctx.fillStyle = 'rgba(217,248,112,.35)';
          ctx.fill();
          ctx.setLineDash([2, 1.6]);
          ctx.strokeStyle = GROUP_COLOR;
          ctx.lineWidth = Math.max(0.8, 1.2 * k);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.fillStyle = n.color || '#A9A9A2';
          ctx.fill();
          if (n.type === 'org' || n.type === 'law' || n.type === 'peer' || n.type === 'grp' || n.type === 'lpeer' || n.type === 'hub' || n.type === 'lm' || n.type === 'iss' || n.type === 'hier' || n.type === 'stmt') {
            ctx.strokeStyle = n.color === SWLIME ? SWOLIVE : '#FFFFFF';
            ctx.lineWidth = Math.max(1, 1.3 * k);
            if (n.dash) ctx.setLineDash([2.5, 2]);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
        if (n.type === 'co' && n.deg >= 2) {
          ctx.beginPath();
          ctx.arc(x, y, rr + Math.max(1.8, 2.3 * k), 0, Math.PI * 2);
          ctx.strokeStyle = HUB_COLOR;
          ctx.lineWidth = Math.max(1.4, 2.0 * k);
          ctx.stroke();
        }
        if (st.sel && st.sel.id === n.id) {
          ctx.beginPath();
          ctx.arc(x, y, rr + Math.max(3.2, 5.0 * k), 0, Math.PI * 2);
          ctx.strokeStyle = '#111111';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      });
      ctx.globalAlpha = 1;

      /* 4) 라벨 (화면 좌표 고정 크기 · 겹침 건너뛰기) */
      var placed = [];
      function overlap(x, y, w, h) {
        for (var i = 0; i < placed.length; i++) {
          var p = placed[i];
          if (x < p.x + p.w && x + w > p.x && y < p.y + p.h && y + h > p.y) return true;
        }
        return false;
      }
      function put(text, x, y, font, color, force) {
        ctx.font = font;
        var tw = ctx.measureText(text).width;
        var fs = parseFloat((font.match(/(\d+(?:\.\d+)?)px/) || [0, 10])[1]) || 10;
        var h = fs + 3;
        if (!force && overlap(x - 1, y - h + 3, tw + 2, h)) { if (window.__PANSE_FG_DEBUG) (window.__PANSE_FG_DEBUG.skipped = window.__PANSE_FG_DEBUG.skipped || []).push(text); return false; }
        placed.push({ x: x - 1, y: y - h + 3, w: tw + 2, h: h });
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(255,255,255,.92)';
        ctx.lineJoin = 'round';
        ctx.strokeText(text, x, y);
        ctx.fillStyle = color;
        ctx.fillText(text, x, y);
        return true;
      }
      var showAll = st.labels === 'all' || k >= 1.9;
      var labels = [];
      nodes.forEach(function (n) {
        if (hi && !hi[n.id]) return;
        if (!hi && !showAll && !(n.type === 'law' || n.type === 'org' || n.type === 'peer' || n.type === 'grp' || n.type === 'lpeer' || n.type === 'hub' || n.type === 'lm' || n.type === 'iss' || n.type === 'hier' || n.type === 'stmt' || (n.type === 'co' && n.deg >= 2))) return;
        var pr = (st.sel && st.sel.id === n.id) ? 0 : ((n.type === 'law' || n.type === 'grp' || n.type === 'hub') ? 1 : (n.type === 'org' || n.type === 'lm' || n.type === 'hier' || n.type === 'stmt' ? 2 : ((n.type === 'co' && n.deg >= 3) || n.type === 'spon' ? 3 : ((n.type === 'co' && n.deg >= 2) || n.type === 'iss' ? 4 : (n.type === 'peer' || n.type === 'lpeer' || n.type === 'psn' ? 5 : 6)))));
        labels.push({ n: n, pr: pr });
      });
      labels.sort(function (a, b) { return a.pr - b.pr || ((b.n.wt || b.n.deg || 0) - (a.n.wt || a.n.deg || 0)); });
      if (window.__PANSE_FG_DEBUG !== undefined) window.__PANSE_FG_DEBUG = { labels: labels.map(function (x) { return [x.n.label, Math.round(x.n.x * k + tf.x), Math.round(x.n.y * k + tf.y)]; }), hi: hi ? Object.keys(hi) : null, placed: placed.length };
      labels.forEach(function (it) {
        var n = it.n;
        var x = n.x * k + tf.x, y = n.y * k + tf.y;
        if (x < -20 || y < -20 || x > W + 20 || y > H + 20) return;
        var rr = Math.max(1.8, n.r * k);
        var tx = x + rr + 4, ty = y + 3.8;
        var force = !!(st.sel && st.sel.id === n.id);
        if (n.type === 'hub') {
          ctx.textAlign = 'center';
          put(clip(n.label, 18), x, y - rr - 9, '800 13.5px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#111111', true);
          ctx.textAlign = 'left';
        } else if (n.type === 'lm') {
          put(clip(n.label, 8), tx, ty, '700 10.5px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#4F3DC8', force);
        } else if (n.type === 'iss') {
          put(clip(n.label, 14), tx, ty, '600 9.5px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#057A39', force);
        } else if (n.type === 'law') {
          ctx.textAlign = 'center';
          put(clip(n.label, 12), x, y - rr - 7, '800 12px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#111111', true);
          ctx.textAlign = 'left';
        } else if (n.type === 'org') {
          put(clip(n.label, 16), tx, ty, '800 10.5px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#111111', force);
        } else if (n.type === 'grp') {
          put(clip(n.label, 18), tx, ty, '800 10.5px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#111111', force);
        } else if (n.type === 'lpeer') {
          put(clip(n.label, 8), tx, ty, '700 10px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#057A39', false);
        } else if (n.type === 'peer') {
          put(clip(n.label, 8), tx, ty, '700 10px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#057A39', false);
        } else if (n.type === 'sec') {
          put(clip(n.label, 14), tx, ty, '500 9px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#575752', false);
        } else if (n.type === 'psn') {
          put(clip(n.label, 8), tx, ty, '600 9.2px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#575752', force);
        } else if (n.type === 'hier') {
          put(clip(n.label, 14), tx, ty, '700 9.2px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#4F3DC8', force);
        } else if (n.type === 'stmt') {
          put(clip(n.label, 14), tx, ty, '700 9.2px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#33332F', force);
        } else if (n.type === 'spon') {
          put(clip(n.label, 14), tx, ty, '700 9.2px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#575752', force);
        } else if (data.mode === 'org') {
          put(clip(n.label, 12), tx, ty, '600 9.2px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#575752', force);
        } else if (n.ext) {
          put(clip(n.label, 12), tx, ty, 'italic 600 9.5px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#575752', force);
        } else if (n.deg >= 3) {
          put(clip(n.label, 14), tx, ty, '800 11.5px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#111111', force);
        } else if (n.deg >= 2) {
          put(clip(n.label, 14), tx, ty, '700 10.5px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#111111', force);
        } else {
          put(clip(n.label, 12), tx, ty, '500 9.5px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#33332F', force);
        }
      });
      /* 클러스터 라벨 */
      clusters.forEach(function (cl) {
        if (cl._dim || !cl._poly || !cl._poly.length) return;
        var top = cl._poly[0];
        for (var i = 1; i < cl._poly.length; i++) if (cl._poly[i].y < top.y) top = cl._poly[i];
        ctx.textAlign = 'center';
        put(cl.group.label + ' (' + cl.members.length + ')', top.x, top.y - 4, '700 9px system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', '#4F3DC8', false);
        ctx.textAlign = 'left';
      });
      if (window.__PANSE_FG_DEBUG !== undefined && window.__PANSE_FG_DEBUG) { window.__PANSE_FG_DEBUG.placed = placed.length; window.__PANSE_FG_DEBUG.rects = placed.map(function (p) { return [Math.round(p.x), Math.round(p.y), Math.round(p.w), Math.round(p.h)]; }); }
      ctx.textAlign = 'left';
    }

    /* ---------- 상세 패널 ---------- */
    function sharedLmHtml(n) {
      if (!n || !n.shared) return '';
      var arr = Object.keys(n.shared).map(function (k) { return { name: k, groups: n.shared[k] || [] }; }).sort(function (a, b) { return b.groups.length - a.groups.length || a.name.localeCompare(b.name); });
      if (!arr.length) return '';
      return '<div class="fg-drow"><b>공유 모임</b> <span class="nm">— 같은 연구단체·당 위원회·TF·원내외 모임 (2차 연결)</span></div><ul class="lg-peer-links">' +
        arr.map(function (sp) { return '<li><a href="#" data-net="' + esc(sp.name) + '">' + esc(sp.name) + '</a> <span class="nm">— 공유 모임: ' + esc(sp.groups.join(', ')) + '</span></li>'; }).join('') + '</ul>';
    }
    function renderDetail(n) {
      if (data.mode === 'org') { detail.innerHTML = orgDetailHtml(n, data); return; }
      if (!n) {
        if (data.mode === 'groups') {
          detail.innerHTML = '<div class="fg-dhint">노드를 클릭하면 소속 의원 명단·직책·근거 URL이 열립니다. ' +
            '이 의원의 모임 <b>' + num(data.nGrp) + '</b>곳 → 같은 모임에 함께한 동료 의원 <b>' + num(data.nPeer) + '</b>명(여러 모임에 겹치면 공유노드 1개로 모입니다). 생략 0. ' +
            '가운데 진한 원 = 이 의원 · 모임 원 = 분류별 색(연구단체 블랙 · 당 위원회 라벤더 · 당 TF 딥 바이올렛 · 원내외 모임 에메랄드) · 작은 초록 원 = 동료 의원.</div>';
          return;
        }
        detail.innerHTML = '<div class="fg-dhint">노드를 클릭하거나 검색창에 기업·협회·그룹 이름을 입력하세요. ' +
          '노드 <b>' + num(nodes.length) + '</b>개(2홉 기업 ' + num(data.nCo2hop) + ' · 계열 참고 ' + num(data.nExt) + ' · 협회·기관 ' + num(data.nOrg) + ' · 의원 1' + (data.nGrp ? ' · 연구단체·모임 ' + num(data.nGrp) : '') + ')와 엣지 <b>' + edgeSummary(data, links.length) + '</b>를 모두 그렸습니다 — <b>생략 0</b>. ' +
          '라벤더 링 = 협회 2곳 이상에 걸친 교집합 허브 · 점선/할로 = 같은 그룹 계열(명칭 기반 계열 추정) · 점선 원 = 이 의원 2홉 밖 계열 참고.</div>';
        return;
      }
      if (n.type === 'co') {
        if (n.ext) {
          var sib = (n.cluster ? n.cluster.members : []).filter(function (m) { return m.id !== n.id; });
          detail.innerHTML = '<h5>' + esc(n.label) + ' <span class="fg-grptag">' + esc(n.group.label) + ' 계열 (명칭 기반 계열 추정)</span></h5>' +
            '<div class="fg-drow">이 의원의 <b>2홉(협회→기업)</b>에는 없고, 기업명이 같은 그룹으로 확인되는 <b>계열 참고 노드</b>(2홉 밖)입니다. 소속·접촉 근거 없음 — 연결로 오해하지 않도록 점선 원으로 표시합니다.</div>' +
            (sib.length ? '<div class="fg-drow">같은 계열로 묶인 2홉 기업: ' + sib.map(function (m) { return '<b>' + esc(m.label) + '</b>' + (m.ext ? '' : ' (' + num(m.deg) + '개 협회)'); }).join(' · ') + '</div>' : '');
          return;
        }
        var rows = n.links.map(function (l) {
          var su = safeUrl(l.u);
          return '<tr><td>' + esc(l.orgFull) + '</td><td>' + esc(l.rel || '') + (l.sub && l.sub !== l.rel ? ' <span class="nm">' + esc(l.sub) + '</span>' : '') + '</td>' +
            '<td>' + esc(LEAF_LABEL[l.k] || l.k) + '</td><td class="sl-n">' + num(l.r) + '</td>' +
            '<td class="sl-via">' + (su ? '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">' + esc(l.src || '출처') + ' ↗</a>' : esc(l.src || '')) + (l.d ? ' · ' + esc(day(l.d)) : '') + '</td></tr>';
        }).join('');
        var mem = n.cluster ? n.cluster.members : null;
        detail.innerHTML = '<h5>' + esc(n.label) + ' <span class="slb slb-com">기업</span>' +
          (n.deg >= 2 ? ' <span class="fg-hubbadge">협회 ' + n.deg + '곳 연결 · 공유 허브</span>' : '') +
          (n.group ? ' <span class="fg-grptag">' + esc(n.group.label) + ' 계열 (명칭 기반 계열 추정)</span>' : '') + '</h5>' +
          (mem ? '<div class="fg-drow">같은 계열 노드 ' + mem.length + '개: ' + mem.map(function (m) { return '<b>' + esc(m.label) + '</b>' + (m.ext ? ' <span class="nm">(2홉 밖 계열 참고)</span>' : ''); }).join(' ↔ ') + ' — 계열 묶음은 명칭 기반 추정입니다.</div>' : '') +
          (n.aliases && n.aliases.length ? '<div class="fg-drow">정규화로 합친 표기: ' + n.aliases.map(esc).join(' · ') + '</div>' : '') +
          '<table class="fg-tab"><thead><tr><th>연결 협회·단체</th><th>관계</th><th>구분</th><th>근거</th><th>출처</th></tr></thead><tbody>' + rows + '</tbody></table>' +
          '<div class="fg-drow nm">소속·접촉은 입장·동의 아님 · 이름 기준 대조(금융투자협회=한국금융투자협회 등 공식 약칭 포함) · 같은 기업의 여러 협회 엣지는 이 노드 하나로 모입니다.</div>';
        return;
      }
      if (n.type === 'org') {
        var bh = n.branch ? n.branch : null;
        detail.innerHTML = '<h5>' + esc(n.label) + ' ' + kindBadge(n.kind) + '</h5>' +
          '<div class="fg-drow">세미나·접점 <b>' + num(n.count) + '</b>회' + (n.via && n.via.length ? ' · ' + esc(n.via.join(' / ')) : '') + (n.role && n.role.length ? ' · ' + esc(n.role.join(' / ')) : '') +
          (bh ? ' · 연결 기업 <b>' + num(bh.n) + '</b>곳(근거 ' + num(bh.r) + '행)' : ' · 공개 기업 포트폴리오 없음') + '</div>' +
          (n.names && n.names.length > 1 ? '<div class="fg-drow">정규화로 합친 표기: ' + n.names.map(esc).join(' · ') + '</div>' : '') +
          (bh ? '<button type="button" class="fg-jump" data-fgjump="' + esc(n.label) + '">아래 목록에서 기업 ' + num(bh.n) + '곳 전체 보기 ↓</button>' : '<div class="fg-drow nm">공개 수집분이 없다는 뜻이지 연결이 없다는 뜻이 아닙니다.</div>');
        return;
      }
      if (n.type === 'law') {
        detail.innerHTML = '<h5>' + esc(n.label) + ' <span class="slb slb-law">의원</span></h5><div class="fg-drow">중심 노드 — 연결 협회·기관 ' + num(data.nOrg) + '곳 → 2홉 기업 ' + num(data.nCo2hop) + '곳. 노드를 드래그하면 고정이 풀리고, 배경을 드래그하면 이동, 휠/핀치로 확대합니다.</div>' + sharedLmHtml(n);
        return;
      }
      if (n.type === 'peer') {
        detail.innerHTML = '<h5>' + esc(n.label) + ' <span class="slb slb-law">동료 의원</span></h5><div class="fg-drow">세미나 공동주최 ' + num(n.count) + '회 — 공동발의는 보좌진 네트워크라 기본 지도에서 뺐습니다.</div>' + sharedLmHtml(n);
        return;
      }
      if (n.type === 'grp') {
        var gg = n.g || {}, cc = lgCat(gg.category);
        var lc = data.lg || {};
        var all = (lc.byGid || {})[gg.id] || [];
        var mine = (lc.myGroups || []).filter(function (x) { return x.gid === gg.id; })[0] || {};
        var me = lc.me || data.lawName || '';
        var heads = all.filter(function (x) { return x.role === '대표의원' || x.role === '위원장'; });
        var rcnt = {};
        all.forEach(function (x) { rcnt[x.role_original || x.role] = (rcnt[x.role_original || x.role] || 0) + 1; });
        var rstr = Object.keys(rcnt).map(function (k) { return k + ' ' + rcnt[k]; }).join(' · ');
        var mrows = all.map(function (m) {
          var su = safeUrl(m.source_url);
          return '<tr><td>' + (m.name === me ? '<b>' + esc(m.name) + '</b> <span class="nm">이 의원</span>' : '<a href="#" data-net="' + esc(m.name) + '">' + esc(m.name) + '</a>') + '</td>' +
            '<td>' + esc(m.party || '') + '</td><td>' + esc(m.role_original || m.role) + (m.role_original && m.role && m.role_original !== m.role ? ' <span class="nm">(' + esc(m.role) + ')</span>' : '') + '</td>' +
            '<td>' + lgEvBadge(m.evidence_grade) + '</td>' +
            '<td class="sl-via">' + (su ? '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">출처 ↗</a>' : '') + ' · ' + esc(day(m.as_of)) + '</td></tr>';
        }).join('');
        detail.innerHTML = '<h5>' + esc(gg.name) + ' ' + lgBadge(gg.category) + (gg.party ? ' <span class="lg-party">' + esc(gg.party) + '</span>' : '') + '</h5>' +
          '<div class="fg-drow">이 의원 직책 <b>' + esc(mine.role_original || mine.role || '') + '</b>' +
          (mine.role_original && mine.role && mine.role_original !== mine.role ? ' <span class="nm">(enum ' + esc(mine.role) + ')</span>' : '') +
          ' · 소속 의원 <b>' + num(all.length) + '</b>명 (동료 <b>' + num(Math.max(0, all.length - 1)) + '</b>명) · 기준일 ' + esc(day(gg.as_of)) + '</div>' +
          '<div class="fg-drow">' + (heads.length ? '대표·위원장: <b>' + esc(heads.map(function (x) { return x.name; }).join(' · ')) + '</b>' : '대표·위원장 공개 인선 없음') +
          (rstr ? ' <span class="nm">— ' + esc(rstr) + '</span>' : '') + '</div>' +
          '<table class="fg-tab"><thead><tr><th>의원</th><th>정당</th><th>직책 (원문)</th><th>근거</th><th>출처 · 기준일</th></tr></thead><tbody>' + mrows + '</tbody></table>' +
          '<div class="fg-drow nm">' + (gg.official_page ? '출처: 국회 공식 의원연구단체 상세 페이지' : (gg.source2_url || (all[0] && all[0].source2_url) ? '출처: 언론 교차 2건' : '출처: 언론·공식 페이지')) + ' · ' + esc(gg.category_raw || '') + ' · 공식=공식 페이지·보도자료, 보도=언론 기사 확인</div>';
        return;
      }
      if (n.type === 'lpeer') {
        var lrows = (n.links || []).map(function (l) {
          var su = safeUrl(l.url);
          return '<li>' + esc(l.gname) + ' ' + lgBadge(l.cat) + ' <span class="nm">' + esc(l.role) + (l.party ? ' · ' + esc(l.party) : '') + ' · ' + esc(day(l.as_of)) + '</span>' + (su ? ' <a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">출처 ↗</a>' : '') + '</li>';
        }).join('');
        detail.innerHTML = '<h5>' + esc(n.label) + ' <span class="slb slb-law">동료 의원</span></h5>' +
          '<div class="fg-drow">이 의원과 같은 모임 <b>' + num(n.links.length) + '</b>곳 — 여러 모임에 겹치면 공유노드 1개로 모입니다.</div>' +
          '<ul class="lg-peer-links">' + lrows + '</ul>' +
          '<div class="fg-drow"><a href="#" data-net="' + esc(n.label) + '">' + esc(n.label) + ' 의원 연결망 열기 →</a></div>';
        return;
      }
      detail.innerHTML = '<h5>' + esc(n.full || n.label) + '</h5><div class="fg-drow">' + esc(n.kindL || '') + (n.count != null ? ' · ' + num(n.count) : '') + '</div>';
    }

    /* ---------- 상태/툴팁/선택 ---------- */
    function updateStatus() {
      if (data.mode === 'org') {
        var nb = ['기업 ' + num(data.nCo || 0), '의원 ' + num(data.nLm || 0), '쟁점 ' + num(data.nIss || 0), '인물 ' + num(data.nPsn || 0), '단체 ' + num((data.nHier || 0) + (data.nStmt || 0)) + ((data.nHier || data.nStmt) ? '(산하 ' + num(data.nHier || 0) + '·연대 ' + num(data.nStmt || 0) + ')' : ''), '후원·MOU ' + num(data.nSpon || 0)];
        var so = ['노드 ' + num(nodes.length) + ' (' + nb.join(' · ') + ' · 중심 1)', edgeSummary(data, links.length), '생략 0', '필터 ' + ({ all: '전체', co: '기업', lm: '의원', iss: '쟁점' }[data.filter] || '전체')];
        if (st.search) so.push('검색 "' + st.searchQ + '" → ' + st.search.length + '개 일치' + (st.sel ? ' · 선택 ' + st.sel.label : ''));
        if (st.sel) so.push('선택: ' + st.sel.label);
        statusEl.textContent = so.join(' · ');
        var lab0 = host.querySelectorAll('[data-fglab]');
        for (var li0 = 0; li0 < lab0.length; li0++) lab0[li0].classList.toggle('active', lab0[li0].getAttribute('data-fglab') === st.labels);
        return;
      }
      var stg = data.mode === 'groups'
        ? ['노드 ' + num(nodes.length) + ' (모임 ' + num(data.nGrp) + ' · 동료 의원 ' + num(data.nPeer) + ' · 의원 1)', '엣지 ' + num(links.length), '생략 0']
        : ['노드 ' + num(nodes.length) + ' (2홉 기업 ' + num(data.nCo2hop) + ' · 계열 참고 ' + num(data.nExt) + ' · 협회·기관 ' + num(data.nOrg) + ' · 의원 1' +
        (data.nGrp ? ' · 연구단체·모임 ' + num(data.nGrp) : '') + (data.nPeer ? ' · 동료 의원 ' + num(data.nPeer) : '') + (data.nSec ? ' · 보조 ' + num(data.nSec) : '') + ')',
        edgeSummary(data, links.length), '생략 0'];
      var b = stg;
      if (st.search) b.push('검색 "' + st.searchQ + '" → ' + st.search.length + '개 일치' + (st.sel ? ' · 선택 ' + st.sel.label : ''));
      if (st.group && clusterById[st.group]) b.push('그룹 필터: ' + clusterById[st.group].group.label + ' (' + clusterById[st.group].members.length + '개 노드 · 명칭 기반 계열 추정)');
      if (st.sel) b.push('선택: ' + st.sel.label + (st.sel.type === 'co' && !st.sel.ext ? ' · 협회 ' + st.sel.deg + '곳' : ''));
      statusEl.textContent = b.join(' · ');
      var lab = host.querySelectorAll('[data-fglab]');
      for (var i = 0; i < lab.length; i++) lab[i].classList.toggle('active', lab[i].getAttribute('data-fglab') === st.labels);
    }
    function setGroupChip(id) {
      var chips = host.querySelectorAll('[data-fggrp]');
      for (var i = 0; i < chips.length; i++) chips[i].classList.toggle('active', (chips[i].getAttribute('data-fggrp') || '') === (id || ''));
    }
    function tipHtml(n) {
      if (data.mode === 'org') {
        if (n.type === 'hub') return '<b>' + esc(n.label) + '</b> <span class="tt-m">협회·단체(중심) · 기업 ' + num(data.nCo || 0) + ' · 의원 ' + num(data.nLm || 0) + ' · 쟁점 ' + num(data.nIss || 0) + ' · 인물 ' + num(data.nPsn || 0) + ' · 단체 ' + num((data.nHier || 0) + (data.nStmt || 0)) + ' · 후원·MOU ' + num(data.nSpon || 0) + '</span>';
        if (n.type === 'co') return '<b>' + esc(n.label) + '</b> <span class="tt-m">기업 · ' + esc((n.links && n.links[0] && n.links[0].rel) || '소속·연결') + (n.group ? ' · ' + esc(n.group.label) + ' 계열(추정)' : '') + '</span>';
        if (n.type === 'lm') return '<b>' + esc(n.label) + '</b> <span class="tt-m">의원' + (n.party ? ' · ' + esc(n.party) : '') + ' · 접점 ' + num(n.deg || 0) + '회</span>';
        if (n.type === 'iss') return '<b>' + esc(n.label) + '</b> <span class="tt-m">쟁점 · 입장·건의 ' + num(n.deg || 0) + '행' + (n.law ? ' · ' + esc(n.law) : '') + '</span>';
        if (n.type === 'psn') return '<b>' + esc(n.label) + '</b> <span class="tt-m">인물 · ' + esc([(n.q && n.q.role0) || '', (n.q && n.q.kind0) || ''].filter(Boolean).join(' · ')) + '</span>';
        if (n.type === 'hier') { var hl0 = (n.q && n.q.links && n.q.links[0]) || {}; return '<b>' + esc(n.label) + '</b> <span class="tt-m">산하·연계 단체 · ' + esc((hl0.rel || '위계') + (hl0.dir === 'in' ? ' (상위 단체)' : '')) + ' · ' + num(n.deg || 0) + '건</span>'; }
        if (n.type === 'stmt') { var sl0 = (n.q && n.q.links && n.q.links[0]) || {}; return '<b>' + esc(n.label) + '</b> <span class="tt-m">연대 단체 · ' + esc(sl0.rel || '공동 참여') + ' ' + num(n.deg || 0) + '건</span>'; }
        if (n.type === 'spon') { var pl0 = (n.q && n.q.links && n.q.links[0]) || {}; return '<b>' + esc(n.label) + '</b> <span class="tt-m">기업(후원·MOU) · ' + esc(pl0.rel || '후원') + ' · ' + num(n.deg || 0) + '건</span>'; }
        return '<b>' + esc(n.full || n.label) + '</b>';
      }
      if (n.type === 'grp') {
        var tc = lgCat(n.g && n.g.category);
        return '<b>' + esc(n.label) + '</b> <span class="tt-m">' + esc(tc.label) + (n.g && n.g.party ? ' · ' + esc(n.g.party) : '') + ' · 소속 ' + num(n.deg) + '명</span>';
      }
      if (n.type === 'lpeer') return '<b>' + esc(n.label) + '</b> <span class="tt-m">동료 의원 · 같은 모임 ' + n.deg + '곳</span>';
      if (n.type === 'co') {
        if (n.ext) return '<b>' + esc(n.label) + '</b><br><span class="tt-m">계열 참고(2홉 밖) · ' + esc(n.group.label) + ' · 명칭 기반 계열 추정</span>';
        return '<b>' + esc(n.label) + '</b> <span class="tt-m">기업 · 협회 ' + n.deg + '곳' + (n.deg >= 2 ? ' · 공유 허브' : '') + '</span>' +
          (n.links.length ? '<br><span class="tt-m">' + n.links.map(function (l) { return esc(l.orgFull); }).join(' · ') + '</span>' : '') +
          (n.group ? '<br><span class="tt-m">' + esc(n.group.label) + ' 계열 (명칭 기반 계열 추정)</span>' : '');
      }
      if (n.type === 'org') return '<b>' + esc(n.label) + '</b><br><span class="tt-m">' + esc(kindLabel(n.kind)) + ' · 세미나·접점 ' + num(n.count) + '회' + (n.branch ? ' · 기업 ' + num(n.branch.n) + '곳' : '') + '</span>';
      if (n.type === 'law') return '<b>' + esc(n.label) + '</b> <span class="tt-m">의원</span>';
      if (n.type === 'peer') return '<b>' + esc(n.label) + '</b> <span class="tt-m">동료 의원 · 공동주최 ' + num(n.count) + '회</span>';
      return '<b>' + esc(n.full || n.label) + '</b><br><span class="tt-m">' + esc(n.kindL || '') + '</span>';
    }
    function showTip(n, p) {
      tip.innerHTML = tipHtml(n);
      tip.hidden = false;
      moveTip(p);
    }
    function moveTip(p) {
      var tw = tip.offsetWidth || 200, th = tip.offsetHeight || 40;
      var x = Math.min(W - tw - 6, p.x + 14), y = Math.min(H - th - 6, p.y + 14);
      tip.style.left = Math.max(4, x) + 'px';
      tip.style.top = Math.max(4, y) + 'px';
    }
    function hideTip() { tip.hidden = true; }

    function selectNode(n) {
      st.sel = n; st.search = null; st.searchQ = ''; st.group = null;
      setGroupChip('');
      var qel = host.querySelector('.fg-q');
      if (qel) qel.value = '';
      renderDetail(n);
      updateStatus();
      draw();
    }
    function focusNode(n, kmax) {
      var tgt = [n];
      if (n.cluster) n.cluster.members.forEach(function (m) { tgt.push(m); });
      if (n.type === 'co' && n.deg >= 2) (adj[n.id] ? Object.keys(adj[n.id]) : []).forEach(function (id) { if (byId[id]) tgt.push(byId[id]); });
      frameNodes(tgt, kmax || 2.1);
    }
    function clearSelection() {
      if (!st.sel && !st.search && !st.group && !st.searchQ) return;
      st.sel = null; st.search = null; st.searchQ = ''; st.group = null;
      setGroupChip('');
      var qel = host.querySelector('.fg-q');
      if (qel) qel.value = '';
      fitNodes(nodes);
      renderDetail(null);
      updateStatus();
      draw();
    }

    function zoomAt(px, py, f) {
      var k2 = Math.max(0.12, Math.min(10, tf.k * f));
      var wx = (px - tf.x) / tf.k, wy = (py - tf.y) / tf.k;
      tf.k = k2; tf.x = px - wx * k2; tf.y = py - wy * k2;
      draw();
    }

    /* ---------- 검색 · 그룹 필터 ---------- */
    function doSearch(raw) {
      var q = String(raw == null ? '' : raw).trim();
      st.searchQ = q;
      if (!q) { st.search = null; st.sel = null; st.group = null; setGroupChip(''); fitNodes(nodes); renderDetail(null); updateStatus(); draw(); return; }
      var ql = q.toLowerCase(), hits = [], seen = {};
      function add(n) { if (!seen[n.id]) { seen[n.id] = 1; hits.push(n.id); } }
      clusters.forEach(function (cl) { if (cl.group.label.toLowerCase().indexOf(ql) >= 0) cl.members.forEach(add); });
      nodes.forEach(function (n) {
        if (n.type === 'co' && n.label.toLowerCase().indexOf(ql) >= 0) add(n);
        else if (n.type === 'org' && ((n.label || '').toLowerCase().indexOf(ql) >= 0 || (n.names || []).some(function (x) { return x.toLowerCase().indexOf(ql) >= 0; }))) add(n);
        else if ((n.type === 'lm' || n.type === 'iss' || n.type === 'hub') && (n.label || '').toLowerCase().indexOf(ql) >= 0) add(n);
        else if (n.type === 'psn' && ((n.label || '').toLowerCase().indexOf(ql) >= 0 || ((n.q && n.q.role0) || '').toLowerCase().indexOf(ql) >= 0)) add(n);
        else if ((n.type === 'hier' || n.type === 'stmt' || n.type === 'spon') && (n.label || '').toLowerCase().indexOf(ql) >= 0) add(n);
        else if (n.type === 'peer' && n.label.indexOf(q) >= 0) add(n);
        else if (n.type === 'grp' && (n.label || '').toLowerCase().indexOf(ql) >= 0) add(n);
        else if (n.type === 'lpeer' && n.label.indexOf(q) >= 0) add(n);
      });
      st.search = hits.length ? hits : null;
      st.group = null;
      setGroupChip('');
      var best = null, bs = -1e9;
      hits.forEach(function (id) {
        var n = byId[id], lb = n.label.toLowerCase();
        var sc = lb === ql ? 100 : (lb.indexOf(ql) === 0 ? 50 : 20);
        sc += (n.type === 'co' ? Math.min(n.deg || 0, 5) : 0) * 3;
        if (n.ext) sc -= 10;
        if (sc > bs) { bs = sc; best = n; }
      });
      st.sel = best;
      if (best) focusNode(best, 2.0);
      else if (hits.length) frameNodes(hits.map(function (id) { return byId[id]; }), 1.8);
      renderDetail(best);
      updateStatus();
      draw();
    }
    function setGroupFilter(gid) {
      st.group = gid || null; st.sel = null; st.search = null; st.searchQ = '';
      var qel = host.querySelector('.fg-q');
      if (qel) qel.value = '';
      setGroupChip(gid || '');
      if (gid && clusterById[gid]) {
        var tgt = [];
        clusterById[gid].members.forEach(function (m) {
          tgt.push(m);
          if (adj[m.id]) Object.keys(adj[m.id]).forEach(function (id) { if (byId[id] && (byId[id].type === 'org' || byId[id].type === 'law')) tgt.push(byId[id]); });
        });
        frameNodes(tgt, 1.9);
      } else {
        fitNodes(nodes);
      }
      renderDetail(null);
      updateStatus();
      draw();
    }
    function selectById(id) {
      var n = byId[id];
      if (!n) return;
      st.sel = n; st.search = null; st.searchQ = ''; st.group = null;
      setGroupChip('');
      var qel = host.querySelector('.fg-q');
      if (qel) qel.value = '';
      focusNode(n, 2.1);
      renderDetail(n);
      updateStatus();
      draw();
    }

    /* ---------- 포인터 · 줌 · 팬 · 드래그 · 핀치 ---------- */
    var dragN = null, pan = null, pinch = null, moved = false, downPt = null, ptrs = {};
    function local(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function hit(p) {
      var best = null, bestD = 1e9;
      for (var i = nodes.length - 1; i >= 0; i--) {
        var n = nodes[i];
        var dx = n.x * tf.k + tf.x - p.x, dy = n.y * tf.k + tf.y - p.y;
        var d = Math.sqrt(dx * dx + dy * dy);
        var rr = Math.max(2.2, n.r * tf.k) + 5;
        if (d <= rr && d < bestD) { bestD = d; best = n; }
      }
      return best;
    }
    function ptrCount() { return Object.keys(ptrs).length; }
    function beginPinch() {
      dragN = null; pan = null;
      var ids = Object.keys(ptrs);
      if (ids.length < 2) return;
      var a = ptrs[ids[0]], b = ptrs[ids[1]];
      var dx = a.x - b.x, dy = a.y - b.y;
      pinch = { d: Math.sqrt(dx * dx + dy * dy) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, k: tf.k, x: tf.x, y: tf.y };
    }
    function movePinch() {
      var ids = Object.keys(ptrs);
      if (ids.length < 2) return;
      var a = ptrs[ids[0]], b = ptrs[ids[1]];
      var dx = a.x - b.x, dy = a.y - b.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      var k = Math.max(0.12, Math.min(10, pinch.k * d / pinch.d));
      tf.k = k;
      tf.x = mx - (pinch.mx - pinch.x) * (k / pinch.k);
      tf.y = my - (pinch.my - pinch.y) * (k / pinch.k);
      draw();
    }
    cv.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      var p = local(e);
      ptrs[e.pointerId] = p;
      if (ptrCount() === 2) { beginPinch(); return; }
      if (ptrCount() > 2) return;
      var n = hit(p);
      moved = false; downPt = p;
      if (n) { dragN = n; n.fx = n.x; n.fy = n.y; sim.alphaTarget(0.22).restart(); }
      else { pan = { sx: p.x, sy: p.y, tx: tf.x, ty: tf.y }; }
      cv.classList.add('dragging');
      hideTip();
    });
    cv.addEventListener('pointermove', function (e) {
      if (ptrs[e.pointerId]) ptrs[e.pointerId] = local(e);
      if (pinch) { movePinch(); return; }
      var p = local(e);
      if (dragN) {
        if (!moved && (Math.abs(p.x - downPt.x) + Math.abs(p.y - downPt.y)) > 4) moved = true;
        dragN.fx = (p.x - tf.x) / tf.k;
        dragN.fy = (p.y - tf.y) / tf.k;
        return;
      }
      if (pan) {
        if (Math.abs(p.x - pan.sx) + Math.abs(p.y - pan.sy) > 4) moved = true;
        tf.x = pan.tx + (p.x - pan.sx);
        tf.y = pan.ty + (p.y - pan.sy);
        draw();
        return;
      }
      var n = hit(p);
      if (n !== st.hov) {
        st.hov = n;
        cv.style.cursor = n ? 'pointer' : 'grab';
        if (n) showTip(n, p); else hideTip();
        draw();
      } else if (n) {
        moveTip(p);
      }
    });
    function endPointer(e) {
      delete ptrs[e.pointerId];
      if (pinch) {
        if (ptrCount() < 2) { pinch = null; cv.classList.remove('dragging'); }
        return;
      }
      if (dragN) {
        var n = dragN;
        dragN = null;
        n.fx = null; n.fy = null;
        sim.alphaTarget(0);
        cv.classList.remove('dragging');
        if (!moved) selectNode(n);
      } else if (pan) {
        var wasMoved = moved;
        pan = null;
        cv.classList.remove('dragging');
        if (!wasMoved) clearSelection();
      }
    }
    cv.addEventListener('pointerup', endPointer);
    cv.addEventListener('pointercancel', endPointer);
    cv.addEventListener('pointerleave', function () { if (!dragN && !pan) { st.hov = null; hideTip(); draw(); } });
    cv.addEventListener('wheel', function (e) {
      e.preventDefault();
      var p = local(e);
      var f = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.03 : 0.0016));
      zoomAt(p.x, p.y, f);
    }, { passive: false });
    cv.addEventListener('dblclick', function (e) {
      var n = hit(local(e));
      if (!n) return;
      st.sel = n; st.search = null; st.searchQ = ''; st.group = null; setGroupChip('');
      focusNode(n, 2.4);
      renderDetail(n);
      updateStatus();
      draw();
    });

    /* ---------- 툴바 버튼 ---------- */
    var zoomBtns = host.querySelectorAll('[data-fgz]');
    for (var zb = 0; zb < zoomBtns.length; zb++) {
      zoomBtns[zb].addEventListener('click', function (e) {
        var z = e.currentTarget.getAttribute('data-fgz');
        if (z === 'in') zoomAt(W / 2, H / 2, 1.4);
        else if (z === 'out') zoomAt(W / 2, H / 2, 1 / 1.4);
        else { fitNodes(nodes); draw(); }
      });
    }
    var labBtns = host.querySelectorAll('[data-fglab]');
    for (var lb = 0; lb < labBtns.length; lb++) {
      labBtns[lb].addEventListener('click', function (e) {
        st.labels = e.currentTarget.getAttribute('data-fglab');
        updateStatus();
        draw();
      });
    }
    var qEl = host.querySelector('.fg-q'), qTimer = null;
    if (qEl) {
      qEl.addEventListener('input', function () {
        clearTimeout(qTimer);
        qTimer = setTimeout(function () { doSearch(qEl.value); }, 140);
      });
      qEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { clearTimeout(qTimer); doSearch(qEl.value); }
        if (e.key === 'Escape') { qEl.value = ''; doSearch(''); }
      });
    }
    var gChips = host.querySelectorAll('[data-fggrp]');
    for (var gc = 0; gc < gChips.length; gc++) {
      gChips[gc].addEventListener('click', function (e) {
        setGroupFilter(e.currentTarget.getAttribute('data-fggrp') || null);
        updateStatus();
        try { host.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (err) {}
      });
    }
    var hChips = host.querySelectorAll('[data-fgsel]');
    for (var hc = 0; hc < hChips.length; hc++) {
      hChips[hc].addEventListener('click', function (e) {
        selectById(e.currentTarget.getAttribute('data-fgsel'));
        try { host.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (err) {}
      });
    }

    /* ---------- 시작 ---------- */
    resize();
    fitNodes(nodes);
    renderDetail(null);
    updateStatus();
    draw();
    sim.alpha(0.22).restart();

    var onWinResize = function () { resize(); draw(); };
    window.addEventListener('resize', onWinResize);

    var api = {
      resize: function () { resize(); draw(); },
      fit: function () { fitNodes(nodes); draw(); },
      search: doSearch,
      setGroup: setGroupFilter,
      select: selectById,
      state: function () {
        return {
          nodes: nodes.length, links: links.length, clusters: clusters.map(function (c) { return { id: c.id, label: c.group.label, n: c.members.length, members: c.members.map(function (m) { return m.label; }) }; }),
          nCo2hop: data.nCo2hop, nExt: data.nExt, nOrg: data.nOrg, nPeer: data.nPeer || 0, nSec: data.nSec || 0,
          mode: data.mode || 'twohop', nGrp: data.nGrp || 0,
          lateralOn: data.lateralOn !== false, nLmLateral: data.nLmLateral || 0, nCoCo: data.nCoCo || 0,
          nPsn: data.nPsn || 0, nHier: data.nHier || 0, nStmt: data.nStmt || 0, nSpon: data.nSpon || 0, peopleOn: data.peopleOn !== false, relOn: data.relOn !== false,
          psnNodes: nodes.filter(function (n) { return n.type === 'psn'; }).length,
          hierNodes: nodes.filter(function (n) { return n.type === 'hier'; }).length,
          stmtNodes: nodes.filter(function (n) { return n.type === 'stmt'; }).length,
          sponNodes: nodes.filter(function (n) { return n.type === 'spon'; }).length,
          lateralEdges: links.filter(function (l) { return l.kind === 'lm-lm'; }).map(function (l) { return { a: byId[l.s] ? byId[l.s].label : l.s, b: byId[l.t] ? byId[l.t].label : l.t, w: l.w || 1, groups: l.groups || [] }; }),
          coCoEdges: links.filter(function (l) { return l.kind === 'group'; }).map(function (l) { return { a: byId[l.s] ? byId[l.s].label : l.s, b: byId[l.t] ? byId[l.t].label : l.t }; }),
          grpNodes: nodes.filter(function (n) { return n.type === 'grp'; }).map(function (n) { return { label: n.label, cat: n.g ? n.g.category : '', n: n.deg }; }),
          lpeerNodes: nodes.filter(function (n) { return n.type === 'lpeer'; }).map(function (n) { return n.label; }),
          sel: st.sel ? st.sel.label : null, group: st.group, search: st.search ? st.search.length : 0, labels: st.labels,
          k: tf.k, W: W, H: H, d3: !!(d3 && d3.forceSimulation),
          coNodes: nodes.filter(function (n) { return n.type === 'co' && !n.ext; }).map(function (n) { return { label: n.label, deg: n.deg, aliases: n.aliases || [] }; }),
          orgNodes: nodes.filter(function (n) { return n.type === 'org'; }).map(function (n) { return n.label; })
        };
      },
      destroy: function () {
        sim.stop();
        window.removeEventListener('resize', onWinResize);
        if (raf) cancelAnimationFrame(raf);
      }
    };
    return api;
  }

  /* ---------- 드로어 ---------- */
  function open(name, chip) {
    var drw = drawer();
    if (!drw) return;
    OGTOK++;
    if (drw.body && drw.body._ogCleanup) { try { drw.body._ogCleanup(); } catch (e) {} drw.body._ogCleanup = null; }
    drw.open('의원 연결망 · FORCE GRAPH', name, '의원 → 협회·단체 → 기업 2홉 관계를 불러오는 중…', '<div class="dq-empty">불러오는 중입니다…</div>');
    Promise.all([get('bills'), get('lawmakers'), get('internal'), get('graph2'), get('witness-pairs'), get('seminars'), get('cross'), get('seminar-lobby'), get('org-company-branches'), get('lawmaker-groups'), get('entity-aliases').catch(function () { return null; })]).then(function (res) {
      var bills = res[0].bills || [], law = res[1], internal = res[2], g = res[3], wp = res[4], sm = res[5], cross = res[6], sl = res[7] || {}, br = res[8] || {}, lg = res[9] || {};
      setEntityAliases(res[10] || null);

      /* ---- 연구단체 · 당 위원회·TF · 원내외 모임 (lawmaker-groups.json — 안뮤 batch1·2·3 2026-12-26 · 안코 검수) ---- */
      var lgGroups = lg.groups || [], lgMem = lg.memberships || [];
      var lgById = {}; lgGroups.forEach(function (x) { lgById[x.id] = x; });
      var lgByGid = {}; lgMem.forEach(function (m) { (lgByGid[m.gid] = lgByGid[m.gid] || []).push(m); });
      var lgByLm = {}; lgMem.forEach(function (m) { if (lgById[m.gid]) (lgByLm[m.name] = lgByLm[m.name] || []).push(m.gid); });
      var myGroups = lgMem.filter(function (m) { return m.name === name; });
      var myGids = []; myGroups.forEach(function (m) { if (myGids.indexOf(m.gid) < 0 && lgById[m.gid]) myGids.push(m.gid); });
      var lgCount = { research_group: 0, party_committee: 0, party_tf: 0, external_forum: 0, other: 0 };
      myGids.forEach(function (gid) { var cc = lgCat(lgById[gid].category); lgCount[lgById[gid].category] = (lgCount[lgById[gid].category] || 0) + 1; void cc; });
      var lgPC = lgCount.party_committee + lgCount.party_tf;
      var lgEXT = lgCount.external_forum + lgCount.other;
      var person = (law.persons || []).filter(function (p) { return p.name === name; })[0] || null;
      var cur = (internal.lawmakers || []).filter(function (m) { return m.name === name; })[0] || null;
      var myBills = bills.filter(function (b) { return b.proposer === name; }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
      var issueCount = {};
      myBills.forEach(function (b) { (b.issues || []).forEach(function (i) { issueCount[i] = (issueCount[i] || 0) + 1; }); });
      var issues = Object.keys(issueCount).sort(function (a, b) { return issueCount[b] - issueCount[a]; });
      var wit = (wp.topAggregate || []).filter(function (w) { return w['의원'] === name; }).sort(function (a, b) { return Number(b['질의횟수'] || 0) - Number(a['질의횟수'] || 0); });
      var nodeId = 'lawmaker:' + name;
      var gNodes = {};
      (g.nodes || []).forEach(function (n) { gNodes[n.id] = n; });
      var gLinks = (g.links || []).filter(function (l) { return l.s === nodeId; });
      var committees = gLinks.filter(function (l) { return l.k === 'committee-member' && gNodes[l.t] && gNodes[l.t].t === 'committee'; }).map(function (l) { return gNodes[l.t].l; });
      var cobillClusters = (cross.clusters || []).filter(function (c) { return c.a === name || c.b === name; }).sort(function (a, b) { return b.n - a.n; });
      var member = (cross.members || []).filter(function (m) { return m.name === name; })[0] || null;
      var matrixMember = (cross.matrix && cross.matrix.members || []).indexOf(name) >= 0;
      var matrixOrgs = matrixMember ? (cross.matrix.orgs || []) : [];
      var marketCos = [];
      matrixOrgs.slice(0, 3).forEach(function (o) {
        var mk = (cross.market || {})[o];
        if (mk && mk.companies) mk.companies.slice(0, 2).forEach(function (c) { marketCos.push({ org: o, name: c.name, rel: c.rel, date: c.date, url: c.url }); });
      });

      /* 세미나 공동주최·접점 (seminar-lobby) */
      var lobby = (sl.lawmakers || {})[name] || null;
      var allSem = sl.seminars || [], allCon = sl.contacts || [];
      var detIds = lobby ? (lobby.detail_ids || []) : [];
      var semRows = detIds.map(function (id) { return allSem[id]; }).filter(Boolean).sort(function (a, b) { return String(b.d).localeCompare(String(a.d)); });
      var contacts = lobby ? (lobby.contact_ids || []).map(function (id) { return allCon[id]; }).filter(Boolean) : [];
      var partners = lobby ? (lobby.partners || []) : [];
      var orgPartnersRaw = partners.filter(function (p) { return p.k !== '의원'; });
      var lawPartners = partners.filter(function (p) { return p.k === '의원'; });
      var hostTotal = Number((lobby && lobby.host_total) || (person && person.seminar_host_edges) || 0);
      var topRank = lobby && lobby.top_rank ? lobby.top_rank : null;
      var cov = sl.coverage || {};
      var agg = cov.aggregate || {};

      /* 2홉: 협회·단체 → 기업 (org-company-branches.json) */
      var BO = br.orgs || {}, BAL = (br.meta && br.meta.alias) || {};
      function branchFor(pname) {
        if (BO[pname]) return { key: pname, b: BO[pname], aliasOf: null };
        var a = BAL[pname];
        if (a && BO[a]) return { key: a, b: BO[a], aliasOf: a };
        return null;
      }
      function viaText(p) {
        var a = [];
        var v = p.via || p.v || [];
        if (v.indexOf('세미나 공동주최') >= 0) a.push('세미나 공동주최');
        if (v.indexOf('단체 접점') >= 0) {
          var ct = Array.isArray(p.ct) ? p.ct.filter(Boolean).join(' / ') : (p.ct || '');
          a.push('단체 접점' + (ct ? ' · ' + ct : ''));
        }
        return a.join(' / ');
      }

      /* ---- #57 협회·기관 중복 통합 (정규화 + 공식 별칭) ---- */
      var ALIAS_K = {};
      Object.keys(BAL).forEach(function (k) { ALIAS_K[normOrgKey(k)] = normOrgKey(BAL[k]); });
      function orgKeyOf(n) { var b = normOrgKey(n); return ALIAS_K[b] || b; }
      var orgMap = {}, orgDupMerged = 0;
      orgPartnersRaw.forEach(function (p) {
        var key = orgKeyOf(p.n);
        var ex = orgMap[key];
        if (!ex) {
          ex = orgMap[key] = { key: key, full: p.n, names: [p.n], kind: p.k, count: 0, via: [], ct: [], role: [], m: false, branch: branchFor(p.n) };
        } else {
          orgDupMerged++;
          if (ex.names.indexOf(p.n) < 0) ex.names.push(p.n);
          if (!ex.branch) ex.branch = branchFor(p.n);
          if (ex.kind === '미대조' && p.k !== '미대조') ex.kind = p.k;
        }
        ex.count += Number(p.c || 0);
        (p.v || []).forEach(function (x) { if (ex.via.indexOf(x) < 0) ex.via.push(x); });
        if (p.ct) ex.ct.push(p.ct);
        if (p.role) ex.role.push(p.role);
        if (p.m) ex.m = true;
      });
      var orgNodes = Object.keys(orgMap).map(function (k) { return orgMap[k]; });
      orgNodes.forEach(function (o) {
        if (o.branch && o.branch.key) o.full = o.branch.key;
        o.ct = o.ct.filter(function (x, i, a) { return a.indexOf(x) === i; });
        o.role = o.role.filter(function (x, i, a) { return a.indexOf(x) === i; });
      });

      /* ---- #57 기업 공유노드 통합 + 계열 클러스터 (명칭 기반 계열 추정) ---- */
      var coMap = {}, linkRows = 0, sameOrgDupRows = 0;
      orgNodes.forEach(function (o) {
        if (!o.branch) return;
        var b = o.branch.b;
        b.top.concat(b.rest || []).forEach(function (c) {
          linkRows++;
          var ck = canonicalKey(c.n) || normCorp(c.n);
          if (!ck) return;
          var co = coMap[ck];
          if (!co) co = coMap[ck] = { key: ck, id: 'co:' + ck, type: 'co', names: {}, links: [], ext: false };
          co.names[c.n] = (co.names[c.n] || 0) + 1;
          var lk = null;
          for (var i = 0; i < co.links.length; i++) if (co.links[i].orgKey === o.key) { lk = co.links[i]; break; }
          if (lk) {
            sameOrgDupRows++;
            lk.r += Number(c.r || 1);
            if (c.k === 'mem' || (c.k === 'act' && lk.k === 'branch')) lk.k = c.k;
            if (!lk.rel && c.rel) lk.rel = c.rel;
            if (!lk.sub && c.sub) lk.sub = c.sub;
            if (c.u && !lk.u) { lk.u = c.u; lk.src = c.src || ''; lk.d = c.d || ''; }
          } else {
            co.links.push({ orgKey: o.key, orgFull: o.full, k: c.k || 'act', rel: c.rel || '', sub: c.sub || '', r: Number(c.r || 1), src: c.src || '', d: c.d || '', u: c.u || '' });
          }
        });
      });
      var companies = Object.keys(coMap).map(function (k) {
        var co = coMap[k];
        var variants = Object.keys(co.names);
        co.label = preferredCompanyLabel(variants, k, co.names);
        co.aliases = variants.filter(function (v) { return v !== co.label; });
        co.deg = co.links.length;
        co.group = groupOf(co.label);
        if (!co.group) { for (var i = 0; i < co.aliases.length; i++) { var gg = groupOf(co.aliases[i]); if (gg) { co.group = gg; break; } } }
        co.pK = co.links.some(function (l) { return l.k === 'mem'; }) ? 'mem' : (co.links.some(function (l) { return l.k === 'act'; }) ? 'act' : 'branch');
        co.r = 3.0 + Math.min(co.deg - 1, 2) * 2.4 + (co.group ? 0.4 : 0);
        return co;
      });
      var companyDupMerged = linkRows - companies.length;
      var linkTotal = 0;
      companies.forEach(function (c) { linkTotal += c.links.length; });

      /* 계열 참고(2홉 밖) — 11개 협회 기업명 전체에서 같은 그룹으로 확인되는 이름 */
      var presentGroups = {};
      companies.forEach(function (c) { if (c.group) presentGroups[c.group.id] = c.group; });
      var uniByGroup = {};
      Object.keys(BO).forEach(function (ok) {
        var bb = BO[ok];
        (bb.top || []).concat(bb.rest || []).forEach(function (c) {
          var gg = groupOf(c.n);
          if (!gg || !presentGroups[gg.id]) return;
          (uniByGroup[gg.id] = uniByGroup[gg.id] || {})[c.n] = 1;
        });
      });
      var extList = [];
      Object.keys(uniByGroup).forEach(function (gid) {
        Object.keys(uniByGroup[gid]).forEach(function (nm) {
          var ck = canonicalKey(nm) || normCorp(nm);
          if (coMap[ck]) return;
          var co = { key: ck, id: 'co:' + ck, type: 'co', label: nm, names: {}, aliases: [], links: [], deg: 0, pK: 'ext', ext: true, group: presentGroups[gid], r: 3.4 };
          coMap[ck] = co;
          extList.push(co);
        });
      });
      var allCompanies = companies.concat(extList);

      /* 클러스터 (2개 노드 이상만) */
      var groupMap = {};
      allCompanies.forEach(function (c) {
        if (!c.group) return;
        var gm = groupMap[c.group.id] = groupMap[c.group.id] || { group: c.group, members: [] };
        gm.members.push(c);
      });
      var groupClusters = Object.keys(groupMap).map(function (k) {
        var gm = groupMap[k];
        gm.members.sort(function (a, b) { return (b.ext ? 0 : 1) - (a.ext ? 0 : 1) || (b.deg || 0) - (a.deg || 0) || a.label.localeCompare(b.label); });
        return gm;
      }).filter(function (gm) { return gm.members.length >= 2; }).sort(function (a, b) {
        return b.members.length - a.members.length || a.group.label.localeCompare(b.group.label);
      });

      /* 교집합 허브 (협회 2곳 이상) */
      var hubs = companies.filter(function (c) { return c.deg >= 2; }).sort(function (a, b) { return b.deg - a.deg || a.label.localeCompare(b.label); });

      var nTwoHop = companies.length;
      var nExt = extList.length;
      var nGroupClusters = groupClusters.length;
      var nWithBranch = orgNodes.filter(function (o) { return !!o.branch; }).length;
      var nOrg = orgNodes.length;

      var KPOS = { '단체': 1, '정부기관': 2, '위원회': 2, '정당': 2, '국회·포럼': 2, '기업': 2, '미대조': 3 };
      function cmpOrg(a, b) {
        var pa = a.branch ? 0 : (KPOS[a.kind] != null ? KPOS[a.kind] : 2);
        var pb = b.branch ? 0 : (KPOS[b.kind] != null ? KPOS[b.kind] : 2);
        if (pa !== pb) return pa - pb;
        var ba = a.branch ? a.branch.b.n : 0, bb = b.branch ? b.branch.b.n : 0;
        if (bb !== ba) return bb - ba;
        if (b.count !== a.count) return b.count - a.count;
        return a.full.localeCompare(b.full);
      }
      var sortedOrgs = orgNodes.slice().sort(cmpOrg);
      var peerPool = lawPartners.slice().sort(function (a, b) { return b.c - a.c; });
      var peersShown = peerPool.slice(0, 8);

      var stats = person
        ? [['대표발의', person.bills_lead], ['세미나 주최', person.seminar_host_edges], ['증인 질의', person.witness_questions]]
        : (cur ? [['대표발의', cur.repBillCount], ['세미나 주최', null], ['증인 질의', null]] : []);
      var metaLine = cur ? (cur.party + ' · ' + cur.committee + ' · ' + cur.district + ' · ' + (cur.terms || '')) : (person ? (person.parties + ' · ' + person.districts + ' · ' + person.terms_15_22 + '대') : '현직 22대 명부에 없음');
      var sub = metaLine + (person ? ' · 확인일 ' + esc(person.checked_date || '') : '');
      drw.el.querySelector('.drw-eyebrow').textContent = '의원 연결망 · FORCE GRAPH';
      drw.el.querySelector('h3').textContent = name;
      drw.el.querySelector('p').textContent = sub;

      /* ---- 2순위 보조 연결 노드 (공동발의 제외) ---- */
      var secondNodes = [];
      myBills.slice(0, 2).forEach(function (b) { secondNodes.push({ kind: 'bill', kindLabel: '의안', label: trunc(b.title, 12), full: b.title, count: 1 }); });
      issues.slice(0, 2).forEach(function (i) { secondNodes.push({ kind: 'issue', kindLabel: '쟁점', label: i, full: i, count: issueCount[i] }); });
      wit.slice(0, 2).forEach(function (w) { secondNodes.push({ kind: 'witness', kindLabel: '증인·참고인', label: w['상대이름'], full: w['상대이름'] + ' ' + (w['상대구분'] || ''), count: Number(w['질의횟수'] || 0) }); });
      committees.slice(0, 1).forEach(function (c) { secondNodes.push({ kind: 'committee', kindLabel: '위원회', label: trunc(c, 11), full: c }); });

      /* ---- 그래프 데이터 빌더 ---- */
      function buildGraph(showPeers, showSecond, showGroups, showLateral) {
        if (showLateral === undefined) showLateral = true;
        var ns = [], ls = [];
        var lawId = 'law:' + name;
        ns.push({ id: lawId, type: 'law', label: name, r: 15, color: '#111111' });
        orgNodes.forEach(function (o) {
          var r = 8 + Math.min(Number(o.count || 1), 3) * 1.2 + (o.branch ? 3 : 0);
          ns.push({ id: 'org:' + o.key, type: 'org', label: o.full, kind: o.kind, count: o.count, via: o.via, role: o.role, m: o.m, names: o.names, branch: o.branch ? o.branch.b : null, dash: o.kind === '미대조', color: orgColor(o.kind), r: r });
          ls.push({ s: lawId, t: 'org:' + o.key, kind: 'law-org', w: o.count, color: orgColor(o.kind), dash: o.kind === '미대조' });
        });
        companies.forEach(function (c) {
          ns.push({ id: c.id, type: 'co', label: c.label, deg: c.deg, links: c.links, group: c.group, ext: false, aliases: c.aliases, pK: c.pK, r: c.r, color: LEAF_COLOR[c.pK] || LEAF_COLOR.act });
          c.links.forEach(function (l) { ls.push({ s: 'org:' + l.orgKey, t: c.id, kind: 'org-co', w: l.r, color: LEAF_COLOR[l.k] || LEAF_COLOR.act }); });
        });
        extList.forEach(function (c) {
          ns.push({ id: c.id, type: 'co', label: c.label, deg: 0, links: [], group: c.group, ext: true, pK: 'ext', r: c.r, color: GROUP_COLOR });
        });
        var nmap = {};
        ns.forEach(function (n) { nmap[n.id] = n; });
        var clusters = [];
        groupClusters.forEach(function (gm) {
          var mem = gm.members.map(function (m) { return nmap[m.id]; }).filter(Boolean);
          if (mem.length < 2) return;
          var cl = { id: gm.group.id, group: gm.group, members: mem };
          mem.forEach(function (m) { m.cluster = cl; });
          clusters.push(cl);
          if (!showLateral) return;   /* 2차 연결 토글 OFF — 계열 횡단 엣지 숨김 */
          var i, j;
          if (mem.length <= 4) {
            for (i = 0; i < mem.length; i++) for (j = i + 1; j < mem.length; j++) ls.push({ s: mem[i].id, t: mem[j].id, kind: 'group', w: 1, color: GROUP_COLOR });
          } else {
            for (i = 1; i < mem.length; i++) ls.push({ s: mem[i - 1].id, t: mem[i].id, kind: 'group', w: 1, color: GROUP_COLOR });
            mem.forEach(function (m) { if (m.ext) ls.push({ s: mem[0].id, t: m.id, kind: 'group', w: 1, color: GROUP_COLOR }); });
          }
        });
        var nPeer = 0, nSec = 0;
        if (showPeers) peersShown.forEach(function (p) {
          nPeer++;
          var pnode = { id: 'peer:' + p.n, type: 'peer', label: p.n, r: 5.5, color: '#06A04B', count: p.c };
          ns.push(pnode); nmap[pnode.id] = pnode;
          ls.push({ s: lawId, t: 'peer:' + p.n, kind: 'law-peer', w: p.c, color: '#06A04B' });
        });
        /* #84·#85 2차 연결(2홉) — 보이는 의원(중심 + 동료 의원) 사이 같은 모임 공유 횡단 엣지, 이미 보이는 계열 기업 간 횡단 엣지는 위 groupClusters 에서. */
        var nLmLateral = 0, nCoCo = ls.filter(function (l) { return l.kind === 'group'; }).length;
        if (showLateral && ns.length) {
          var visLaw = [{ id: lawId, name: name }];
          if (showPeers) peersShown.forEach(function (p) { visLaw.push({ id: 'peer:' + p.n, name: p.n }); });
          for (var vi = 0; vi < visLaw.length; vi++) for (var vj = vi + 1; vj < visLaw.length; vj++) {
            var ga = lgByLm[visLaw[vi].name] || [], gb = lgByLm[visLaw[vj].name] || [];
            var sh = ga.filter(function (x) { return gb.indexOf(x) >= 0; });
            if (!sh.length) continue;
            var gnames = sh.map(function (gid) { return lgById[gid] ? lgById[gid].name : gid; });
            ls.push({ s: visLaw[vi].id, t: visLaw[vj].id, kind: 'lm-lm', w: gnames.length, groups: gnames, color: '#06A04B' });
            nLmLateral++;
            var ni = nmap[visLaw[vi].id], nj = nmap[visLaw[vj].id];
            if (ni) (ni.shared = ni.shared || {})[visLaw[vj].name] = gnames;
            if (nj) (nj.shared = nj.shared || {})[visLaw[vi].name] = gnames;
          }
        }
        if (showSecond) secondNodes.forEach(function (sd, i) {
          nSec++;
          var id = 'sec:' + i;
          ns.push({ id: id, type: 'sec', label: sd.label, full: sd.full, kindL: sd.kindLabel, r: 3.4, color: KIND[sd.kind] ? KIND[sd.kind].color : '#A9A9A2', count: sd.count });
          ls.push({ s: lawId, t: id, kind: 'law-sec', w: 1, color: KIND[sd.kind] ? KIND[sd.kind].color : '#A9A9A2', dash: true });
        });
        var nGrp = 0;
        if (showGroups) myGids.forEach(function (gid) {
          var gg = lgById[gid]; if (!gg) return;
          var cc = lgCat(gg.category);
          nGrp++;
          ns.push({ id: 'grp:' + gid, type: 'grp', label: gg.name, g: gg, r: 6.5 + Math.min(gg.n || 1, 20) * 0.16, color: cc.color, deg: gg.n || 1 });
          ls.push({ s: lawId, t: 'grp:' + gid, kind: 'law-grp', w: 1, color: cc.color });
        });
        return {
          nodes: ns, links: ls, clusters: clusters, lawName: name,
          nCo2hop: nTwoHop, nExt: nExt, nOrg: nOrg, nPeer: nPeer, nSec: nSec, nGrp: nGrp,
          nLmLateral: nLmLateral, nCoCo: nCoCo, lateralOn: showLateral,
          lg: { byGid: lgByGid, myGroups: myGroups, me: name },
          nOrgCoPairs: linkTotal, nGroupEdges: ls.filter(function (l) { return l.kind === 'group'; }).length
        };
      }

      /* ---- 연구단체·당 위원회·원내외 모임 전용 그래프 (모임 탭) ----
         의원 → 모임(분류별 색) → 같은 모임 동료 의원(공유노드 1개로 통합). 생략 0. */
      function buildLgGraph(bucket) {
        var gids = myGids.filter(function (gid) { var gg = lgById[gid]; return gg && (!bucket || lgCat(gg.category).bucket === bucket); });
        var ns = [], ls = [];
        var lawId = 'law:' + name;
        ns.push({ id: lawId, type: 'law', label: name, r: 15, color: '#111111' });
        var peers = {}, porder = [];
        gids.forEach(function (gid) {
          var gg = lgById[gid], cc = lgCat(gg.category);
          var all = lgByGid[gid] || [];
          ns.push({ id: 'grp:' + gid, type: 'grp', label: gg.name, g: gg, r: 8 + Math.min(all.length, 20) * 0.22, color: cc.color, deg: all.length });
          ls.push({ s: lawId, t: 'grp:' + gid, kind: 'law-grp', w: 1, color: cc.color });
          all.forEach(function (m) {
            if (m.name === name) return;
            var pid = 'lpeer:' + m.name;
            if (!peers[pid]) { peers[pid] = { id: pid, type: 'lpeer', label: m.name, r: 4.4, color: '#06A04B', deg: 0, links: [] }; porder.push(pid); }
            peers[pid].deg++;
            peers[pid].links.push({ gid: gid, gname: gg.name, cat: gg.category, role: m.role_original || m.role, party: m.party || gg.party || '', grade: m.evidence_grade, url: m.source_url, as_of: m.as_of });
            ls.push({ s: 'grp:' + gid, t: pid, kind: 'grp-peer', w: 1, color: cc.color });
          });
        });
        porder.forEach(function (pid) { ns.push(peers[pid]); });
        return { nodes: ns, links: ls, clusters: [], lawName: name, mode: 'groups', nCo2hop: 0, nExt: 0, nOrg: 0, nGrp: gids.length, nPeer: porder.length, nSec: 0, lg: { byGid: lgByGid, myGroups: myGroups, me: name } };
      }

      /* ---- 상단 요약 (숫자 뜻 분리·정직) ---- */
      var hero = '<div class="sl-hero">' +
        '<div class="sl-hero-t">의원 → 협회·단체 → 기업 힘기반 공유노드 그래프 <span>2홉 연결 전원을 생략 없이 — 같은 기업은 노드 1개로 합치고, 다수 협회 교집합 허브는 오커 링, 같은 그룹 계열사는 점선·클러스터로 묶습니다(명칭 기반 계열 추정)</span></div>' +
        '<div class="lg-strip" aria-label="연구단체·당 위원회·모임 요약 숫자 배지">' +
        '<span class="lg-k lg-k-rg"><i></i>연구단체 <b>' + num(lgCount.research_group) + '</b></span>' +
        '<span class="lg-dot">·</span>' +
        '<span class="lg-k lg-k-pc"><i></i>당 위원회/TF <b>' + num(lgPC) + '</b></span>' +
        '<span class="lg-dot">·</span>' +
        '<span class="lg-k lg-k-ex"><i></i>모임 <b>' + num(lgEXT) + '</b></span>' +
        '<span class="lg-strip-n">안뮤 batch1·2·3 2026-12-26 · 공식 상세 페이지 재대조 · 출처 URL·기준일은 <b>연구단체·당 모임</b> 탭</span>' +
        '</div>' +
        '<div class="sl-hero-grid">' +
        '<div><b>' + num(nOrg) + '</b><span>연결 협회·기관</span></div>' +
        '<div><b>' + num(nTwoHop) + '</b><span>2홉 공유노드 <small>(협회 ' + num(nWithBranch) + '곳 경유 · 중복 ' + num(companyDupMerged + orgDupMerged) + ' 통합)</small></span></div>' +
        '<div><b>' + num(hubs.length) + '</b><span>교집합 허브 <small>(협회 2곳↑)</small></span></div>' +
        '<div><b>' + num(nGroupClusters) + '</b><span>계열 클러스터 <small>(명칭 기반 계열 추정)</small></span></div>' +
        '<div><b>' + num(lawPartners.length) + '</b><span>동료 의원</span></div>' +
        '<div><b>' + num(semRows.length) + '</b><span>공개 상세 세미나</span></div>' +
        '<div><b>' + num(hostTotal) + '</b><span>전수 주최' + (topRank ? ' · 상위 ' + num(topRank) + '위' : '') + '</span></div>' +
        '<div><b>' + num(lgCount.research_group) + '</b><span>연구단체</span></div>' +
        '<div><b>' + num(lgPC) + '</b><span>당 위원회·TF</span></div>' +
        '<div><b>' + num(lgEXT) + '</b><span>원내외 모임</span></div>' +
        '</div>' +
        '<div class="sl-hero-note">표본 상세 ' + num(semRows.length) + '건 기준 (전수 ' + num(hostTotal) + '건의 나머지 상대 쌍은 공개 export 대기) · 2홉 기업은 협회→기업 공개 포트폴리오(근거 ' + num((br.meta && br.meta.portfolio && br.meta.portfolio.evidence_rows) || 5958) + '행) 기준 · ' +
        '협회→기업 근거 ' + num(linkRows) + '행을 정규화(㈜·주식회사·공백·가운뎃점·괄호·별칭)해 공유노드 ' + num(nTwoHop) + '개로 통합(중복 ' + num(companyDupMerged) + ' · 협회 중복 ' + num(orgDupMerged) + ') — 생략 0, 2홉 밖 계열 참고 ' + num(nExt) + '개 별도 표시.</div>' +
        '</div>';

      /* ---- 1차 선택 칩 (공동발의는 맨 끝 보조) ---- */
      var chips = '<div class="sl-chips" role="tablist" aria-label="연결 근거 필터 — 기본 협회→기업 힘기반">' +
        '<button type="button" class="sl-chip active" data-slchip="twohop" role="tab" aria-selected="true">협회→기업 힘기반 <i>' + num(nTwoHop) + '</i></button>' +
        '<button type="button" class="sl-chip" data-slchip="groups" role="tab" aria-selected="false">연구단체·당 모임 <i>' + num(myGids.length) + '</i></button>' +
        '<button type="button" class="sl-chip" data-slchip="seminar" role="tab" aria-selected="false">세미나 전체(동료 포함) <i>' + num(partners.length) + '</i></button>' +
        '<button type="button" class="sl-chip" data-slchip="bills" role="tab" aria-selected="false">의안/쟁점 <i>' + num(myBills.length + issues.length) + '</i></button>' +
        '<button type="button" class="sl-chip" data-slchip="witness" role="tab" aria-selected="false">증인 <i>' + num(wit.length) + '</i></button>' +
        '<button type="button" class="sl-chip" data-slchip="cobill" role="tab" aria-selected="false">보조(공동발의) <i>' + num(cobillClusters.length) + '</i></button>' +
        '</div>';

      /* ---- 힘기반 그래프 UI (셸 — 마운트는 setBody 뒤, 토글 때마다 fgInner 로 재구성) ---- */
      var groupChipsRow = '<div class="fg-chips-row" role="group" aria-label="계열사 클러스터 필터 (명칭 기반 계열 추정)">' +
        '<span class="fg-lbl">계열 클러스터 필터</span>' +
        '<button type="button" class="fg-cchip active" data-fggrp="">전체</button>' +
        groupClusters.map(function (gm) {
          var inN = gm.members.filter(function (m) { return !m.ext; }).length;
          var extN = gm.members.length - inN;
          return '<button type="button" class="fg-cchip" data-fggrp="' + esc(gm.group.id) + '" title="' + esc(gm.group.label + ' 계열 (명칭 기반 계열 추정) · 2홉 기업 ' + inN + '곳' + (extN ? ' + 계열 참고 ' + extN + '곳' : '')) + '">' + esc(gm.group.label) + '<i>' + gm.members.length + '</i></button>';
        }).join('') +
        '</div>';
      var hubChipsRow = hubs.length ? '<div class="fg-chips-row" role="group" aria-label="교집합 허브 칩 — 연결 협회 2곳 이상">' +
        '<span class="fg-lbl">교집합 허브 Top' + num(hubs.length) + ' (협회 2곳↑)</span>' +
        hubs.map(function (c) {
          return '<button type="button" class="fg-cchip fg-hchip" data-fgsel="' + esc(c.id) + '" title="' + esc(c.label + ' — ' + c.links.map(function (l) { return l.orgFull; }).join(' · ')) + '">' + esc(c.label) + '<i>' + c.deg + '</i></button>';
        }).join('') +
        '</div>' : '';
      var fgInner =
        '<div class="fg-toolbar">' +
        '<input class="fg-q" type="search" placeholder="기업·협회·그룹 검색 (예: 카카오)" aria-label="그래프 검색 — 기업·협회·그룹" autocomplete="off">' +
        '<div class="fg-btns">' +
        '<button type="button" class="fg-gtoggle active" data-fgtoggle="lateral" aria-pressed="true" title="2차 노드 간 횡단 연결 — 의원↔의원(공유 연구단체·당 위원회·TF·원내외 모임) + 기업↔기업(계열 추정 클러스터). 토글 OFF 면 기존 2홉만">2차 연결(공유 모임·계열) ON</button>' +
        '<button type="button" class="fg-gtoggle" data-fgtoggle="groups" aria-pressed="false" title="이 의원의 연구단체·당 위원회·TF·원내외 모임 노드를 2홉 그래프에 함께 표시 — 기본은 꺼짐(2홉을 깔끔하게)">연구단체·모임</button>' +
        '<button type="button" data-fgz="in" aria-label="확대">＋</button>' +
        '<button type="button" data-fgz="out" aria-label="축소">－</button>' +
        '<button type="button" data-fgz="fit">맞춤</button>' +
        '<button type="button" data-fglab="hub" class="active">라벨 허브만</button>' +
        '<button type="button" data-fglab="all">라벨 전체</button>' +
        '</div>' +
        '</div>' +
        '<div class="fg-status" id="sl-fg-status">그래프를 준비하는 중…</div>' +
        '<div class="fg-stage"><canvas class="fg-canvas" role="img" aria-label="' + esc(name) + ' 의원 → 협회·단체 → 기업 힘기반 공유노드 그래프"></canvas><div class="fg-tip" hidden></div></div>' +
        '<div class="fg-legend">' +
        '<span><i style="background:#111111"></i>의원</span>' +
        '<span><i style="background:#8C7BF7"></i>협회·단체</span>' +
        '<span><i style="background:#06A04B"></i>정부기관</span>' +
        '<span><i style="background:#A9A9A2"></i>미대조(점선)</span>' +
        '<span><i style="background:#D9F870;box-shadow:inset 0 0 0 1px #5F6E12"></i>기업 · 회원·임원 소속</span>' +
        '<span><i style="background:#8C7BF7"></i>기업 · 협의회·행사·후원 등</span>' +
        '<span><i style="background:#A9A9A2"></i>기업 · 지부·산하단체</span>' +
        '<span><i class="ring"></i>라벤더 링 = 협회 2곳↑ 교집합 허브</span>' +
        '<span><i class="dash"></i>점선·할로 = 같은 그룹 계열(명칭 기반 계열 추정)</span>' +
        '<span><i style="background:#06A04B"></i>의원↔의원 · 공유 모임(2차 연결)</span>' +
        '<span><i class="hollow"></i>점선 원 = 2홉 밖 계열 참고</span>' +
        '</div>' +
        '<div class="fg-detail" id="sl-fg-detail" aria-live="polite"></div>' +
        groupChipsRow + hubChipsRow;
      var graphUI = '<div class="fg-wrap" id="sl-fg">' + fgInner + '</div>';

      /* ---- 연구단체 · 당 위원회·TF · 원내외 모임 전용 탭 (모임 네트워크) ---- */
      var lgInner =
        '<div class="fg-toolbar">' +
        '<input class="fg-q" type="search" placeholder="모임·동료 의원 검색 (예: 연구단체 이름)" aria-label="모임 그래프 검색 — 모임·동료 의원" autocomplete="off">' +
        '<div class="fg-btns">' +
        '<button type="button" data-fgz="in" aria-label="확대">＋</button>' +
        '<button type="button" data-fgz="out" aria-label="축소">－</button>' +
        '<button type="button" data-fgz="fit">맞춤</button>' +
        '<button type="button" data-fglab="hub" class="active">라벨 허브만</button>' +
        '<button type="button" data-fglab="all">라벨 전체</button>' +
        '</div>' +
        '</div>' +
        '<div class="fg-status" id="sl-lg-status">모임 그래프를 준비하는 중…</div>' +
        '<div class="fg-stage"><canvas class="fg-canvas" role="img" aria-label="' + esc(name) + ' 의원 연구단체·당 위원회·원내외 모임 네트워크"></canvas><div class="fg-tip" hidden></div></div>' +
        '<div class="fg-legend">' +
        '<span><i style="background:#111111"></i>의원(중심)</span>' +
        '<span><i style="background:#111111"></i>연구단체</span>' +
        '<span><i style="background:#8C7BF7"></i>당 위원회</span>' +
        '<span><i style="background:#4F3DC8"></i>당 TF</span>' +
        '<span><i style="background:#06A04B"></i>원내외 모임</span>' +
        '<span><i style="background:#787872"></i>기타 모임</span>' +
        '<span><i style="background:#06A04B"></i>동료 의원(같은 모임 — 공유노드)</span>' +
        '</div>' +
        '<div class="fg-detail" id="sl-lg-detail" aria-live="polite"></div>';

      var lgChipRow = '<div class="fg-chips-row lg-chiprow" role="group" aria-label="모임 분류 필터 — 연구단체·당 위원회·원내외 모임">' +
        '<span class="fg-lbl">모임 분류</span>' +
        '<button type="button" class="fg-cchip lg-cchip active" data-lgchip="">전체<i>' + num(myGids.length) + '</i></button>' +
        '<button type="button" class="fg-cchip lg-cchip" data-lgchip="rg">연구단체<i>' + num(lgCount.research_group) + '</i></button>' +
        '<button type="button" class="fg-cchip lg-cchip" data-lgchip="pc">당 위원회·TF<i>' + num(lgPC) + '</i></button>' +
        '<button type="button" class="fg-cchip lg-cchip" data-lgchip="ex">원내외 모임<i>' + num(lgEXT) + '</i></button>' +
        '</div>';

      var lgListRows = myGids.map(function (gid) {
        var gg = lgById[gid], all = lgByGid[gid] || [];
        var mine = myGroups.filter(function (x) { return x.gid === gid; })[0] || {};
        var heads = all.filter(function (x) { return x.role === '대표의원' || x.role === '위원장'; }).map(function (x) { return x.name; });
        var memLi = all.map(function (m) {
          var su = safeUrl(m.source_url);
          return '<li>' + (m.name === name ? '<b>' + esc(m.name) + '</b> <span class="nm">이 의원</span>' : '<a href="#" data-net="' + esc(m.name) + '">' + esc(m.name) + '</a>') +
            ' <span class="nm">' + esc(m.party || '') + ' · ' + esc(m.role_original || m.role) + ' · ' + esc(day(m.as_of)) + '</span>' +
            (su ? ' <a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">출처 ↗</a>' : '') + '</li>';
        }).join('');
        return '<tr>' +
          '<td><b>' + esc(gg.name) + '</b>' + (gg.party ? ' <span class="nm">' + esc(gg.party) + '</span>' : '') + '</td>' +
          '<td>' + lgBadge(gg.category) + '</td>' +
          '<td>' + esc(mine.role_original || mine.role || '') + '</td>' +
          '<td class="sl-n">' + num(Math.max(0, all.length - 1)) + '명</td>' +
          '<td class="sl-via">' + (heads.length ? '대표·위원장 ' + esc(heads.join(' · ')) : '—') + ' · ' + esc(day(gg.as_of)) + '</td>' +
          '</tr>' +
          '<tr class="lg-memrow"><td colspan="5"><details class="lg-det"><summary>소속 의원 ' + num(all.length) + '명 — 직책·근거 URL</summary><ul class="lg-memlist">' + memLi + '</ul></details></td></tr>';
      }).join('');

      var lgList = myGids.length
        ? '<h4>이 의원 소속 모임 — 연구단체·당 위원회·TF·원내외 모임 <span class="sl-cnt">' + num(myGids.length) + '곳 · 연구단체 ' + num(lgCount.research_group) + ' · 당 위원회/TF ' + num(lgPC) + ' · 모임 ' + num(lgEXT) + '</span></h4>' +
          '<div class="sl-scroll"><table class="sl-rank lg-tab"><thead><tr><th>모임</th><th>분류</th><th>내 직책</th><th>동료 의원</th><th>대표·위원장 · 기준일</th></tr></thead><tbody>' + lgListRows + '</tbody></table></div>'
        : '<div class="sl-empty"><b>공개 데이터 기준 연구단체·당 위원회·모임 소속이 확인되지 않았습니다 (0곳)</b><br>안뮤 batch1·2·3(2026-12-26) 188개 단체·1,041행에서 이 의원 이름과 일치하는 행이 없습니다 — 이름 기준 대조라 동명이인·개명은 분리되지 않습니다.</div>';

      var groupsSection =
        '<h4>연구단체 · 당 위원회·TF · 원내외 모임 <span class="sl-cnt">연구단체 ' + num(lgCount.research_group) + ' · 당 위원회/TF ' + num(lgPC) + ' · 모임 ' + num(lgEXT) + ' · 단체 ' + num(myGids.length) + '곳</span></h4>' +
        '<p class="sl-note-sm">의원이 어느 <b>국회 의원연구단체</b>·<b>정당 위원회·TF</b>·<b>원내외 모임</b>에 어느 직책으로 묶여 있는지 보여줍니다. 모임 노드를 누르면 같은 단체 동료 의원 명단·직책·근거 URL이 열립니다. Batch1 연구단체 68곳은 국회 공식 상세 페이지(reSeqNo) 명단을 정본으로 재대조했고, 페이지 명단이 빈 4곳만 Open API 명단 기준입니다. Batch2·3는 2출처 교차·보도 확인분만 있습니다(전수 아님).</p>' +
        lgChipRow +
        '<div class="fg-wrap" id="sl-lg">' + lgInner + '</div>' +
        lgList;

      /* ---- 표: 교집합 허브 + 계열 클러스터 요약 ---- */
      var hubTable = hubs.length
        ? '<h4>교집합 허브 — 협회 2곳 이상에 걸친 공유노드 <span class="sl-cnt">' + num(hubs.length) + '곳</span></h4>' +
          '<div class="sl-scroll"><table class="sl-rank fg-hubtab"><thead><tr><th>기업(공유노드)</th><th>연결 협회</th><th>걸친 협회 · 관계</th><th>계열(추정)</th></tr></thead><tbody>' +
          hubs.map(function (c) {
            return '<tr><td><button type="button" class="fg-linkbtn" data-fgsel="' + esc(c.id) + '">' + esc(c.label) + '</button>' + (c.aliases.length ? ' <span class="nm">+' + c.aliases.length + '</span>' : '') + '</td>' +
              '<td class="sl-n">' + c.deg + '곳</td>' +
              '<td class="sl-via">' + c.links.map(function (l) { return esc(l.orgFull) + ' <span class="nm">(' + esc(l.rel || LEAF_LABEL[l.k] || '') + ')</span>'; }).join(' · ') + '</td>' +
              '<td>' + (c.group ? '<span class="fg-grptag">' + esc(c.group.label) + ' 계열 (추정)</span>' : '—') + '</td></tr>';
          }).join('') + '</tbody></table></div>'
        : '';

      var groupTable = groupClusters.length
        ? '<h4>계열사 클러스터 — 명칭 기반 계열 추정 <span class="sl-cnt">' + num(groupClusters.length) + '개 그룹 · ' + num(groupClusters.reduce(function (s, gm) { return s + gm.members.length; }, 0)) + '개 노드</span></h4>' +
          '<p class="sl-note-sm">공식 공정위 계열 편입 자료가 아니라 기업명 기준으로 묶은 추정입니다(예: 카카오 ↔ 카카오페이). 다른 법인격은 노드를 합치지 않고 모카 점선 엣지·클러스터 hull 로만 표시합니다. <b>2홉 밖 계열 참고</b>는 이 의원의 협회→기업 2홉에는 없고 같은 그룹 이름으로만 묶인 노드입니다.</p>' +
          '<div class="sl-scroll"><table class="sl-rank fg-grptab"><thead><tr><th>그룹(추정)</th><th>노드</th><th>2홉 기업</th><th>2홉 밖 계열 참고</th><th>구성</th></tr></thead><tbody>' +
          groupClusters.map(function (gm) {
            var inM = gm.members.filter(function (m) { return !m.ext; });
            var exM = gm.members.filter(function (m) { return m.ext; });
            return '<tr><td><b>' + esc(gm.group.label) + '</b> <span class="nm">(명칭 기반 계열 추정)</span></td>' +
              '<td class="sl-n">' + gm.members.length + '</td>' +
              '<td class="sl-n">' + inM.length + '</td>' +
              '<td class="sl-n">' + exM.length + '</td>' +
              '<td class="sl-via">' + inM.map(function (m) { return esc(m.label); }).join(' · ') + (exM.length ? ' <span class="nm">+ 계열 참고: ' + exM.map(function (m) { return esc(m.label); }).join(' · ') + '</span>' : '') + '</td></tr>';
          }).join('') + '</tbody></table></div>'
        : '';

      /* ---- 2홉 섹션 (기본) ---- */
      function compTable(list) {
        return '<table class="sl-rank sl-cotab"><thead><tr><th>기업</th><th>관계</th><th>근거</th><th>출처</th></tr></thead><tbody>' +
          list.map(function (c) {
            var su = safeUrl(c.u);
            var nm = su ? '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">' + esc(c.n) + ' ↗</a>' : esc(c.n);
            var rel = esc(c.rel || '') + (c.sub ? ' <span class="nm">' + esc(c.sub) + '</span>' : '');
            var src = esc(c.src || '') + (c.d ? ' · ' + esc(day(c.d)) : '');
            return '<tr><td>' + nm + '</td><td>' + rel + '</td><td class="sl-n">' + num(c.r) + '</td><td class="sl-via">' + src + '</td></tr>';
          }).join('') + '</tbody></table>';
      }
      var branchOrgs = sortedOrgs.filter(function (o) { return !!o.branch; });
      var branchHtml = branchOrgs.map(function (o, i) {
        var b = o.branch.b;
        var topRows = b.top.slice(0, 6);
        var restAll = b.top.slice(6).map(function (e) { return { n: e.n, r: e.r, rel: e.rel, k: e.k }; }).concat(b.rest || []);
        var moreN = b.n - topRows.length;
        return '<div class="sl-branch" data-slbr="' + esc(o.full) + '">' +
          '<div class="sl-branch-h"><b>' + esc(o.full) + '</b> ' + kindBadge(o.kind) +
          (viaText(o) ? ' <span class="nm">' + esc(viaText(o)) + '</span>' : '') +
          (o.branch.aliasOf ? ' <span class="nm">(이름 대조: ' + esc(o.branch.aliasOf) + ')</span>' : '') +
          (o.names.length > 1 ? ' <span class="nm">(중복 표기 통합: ' + esc(o.names.join(' · ')) + ')</span>' : '') +
          ' <span class="sl-arrow">→</span> 기업 <b>' + num(b.n) + '</b>곳 <span class="nm">· 근거 ' + num(b.r) + '행</span></div>' +
          compTable(topRows) +
          (moreN > 0 ? '<button type="button" class="sl-more" data-orgmore="' + esc(o.full) + '" data-more-n="' + moreN + '" data-total-n="' + b.n + '" aria-expanded="false">+' + num(moreN) + '곳 더 보기 (전체 ' + num(b.n) + '곳)</button>' +
            '<div class="sl-rest" hidden><ul class="sl-rest-list">' + restAll.map(function (c) {
              return '<li>' + esc(c.n) + ' <span class="nm">' + esc(c.rel || '') + (c.r > 1 ? ' · ' + num(c.r) + '행' : '') + '</span></li>';
            }).join('') + '</ul></div>' : '') +
          '</div>';
      }).join('');

      var noBranch = sortedOrgs.filter(function (o) { return !o.branch; });
      var noBranchHtml = '';
      if (noBranch.length) {
        noBranchHtml = '<h4>연결 기업 데이터 없음 <span class="sl-cnt">' + num(noBranch.length) + '곳</span></h4>' +
          '<p class="sl-note-sm">공개 기업 포트폴리오(상위 100개 협회·단체)에 없는 협회·기관이라 2홉 기업이 비어 있습니다. 연결이 없다는 뜻이 아니라 공개 수집분이 없다는 뜻입니다.</p>' +
          '<table class="sl-rank"><thead><tr><th>협회·기관</th><th>구분</th><th>세미나·접점</th><th>근거</th></tr></thead><tbody>' +
          noBranch.map(function (o) {
            var nm = (o.kind === '단체' && o.m) ? '<a href="#org/' + enc(o.full) + '">' + esc(o.full) + '</a>' : esc(o.full);
            return '<tr><td>' + nm + '</td><td>' + kindBadge(o.kind) + '</td><td class="sl-n">' + num(o.count) + '</td><td class="sl-via">' + esc(viaText(o)) + (o.role.length ? ' <span class="nm">(' + esc(o.role.join(' / ')) + ')</span>' : '') + '</td></tr>';
          }).join('') + '</tbody></table>';
      }
      var twohopNote = !orgNodes.length
        ? '<div class="sl-empty"><b>공개 세미나 공동주최·단체 접점 기록 없음</b><br>' +
          (hostTotal ? '국회 정책세미나 전수 23,483건 집계에는 주최 ' + num(hostTotal) + '건으로 잡히지만, 개별 세미나 제목·일자·공동주최 상대가 붙는 공개 상세 표본(2026년 수집 278건)에는 이 의원 주최 세미나가 없습니다.' : '국회 정책세미나 전수 23,483건 집계에도 이 의원 주최 기록이 없습니다.') + '</div>'
        : '';
      var twohopSection = twohopNote +
        '<h4>힘기반 공유노드 그래프 — 의원 → 협회·단체 → 기업 <span class="sl-cnt">생략 0 · 협회 ' + num(nOrg) + '곳(기업 ' + num(nWithBranch) + '곳 경유) → 2홉 기업 ' + num(nTwoHop) + '곳</span></h4>' +
        graphUI +
        '<div class="sl-toggles">' +
        '<label class="sl-toggle"><input type="checkbox" id="sl-peers"> 동료 의원 표시 <span class="nm">(상위 ' + num(peersShown.length) + '명 / 전체 ' + num(lawPartners.length) + '명 · 기본 숨김)</span></label>' +
        '<label class="sl-toggle"><input type="checkbox" id="sl-second"> 보조 연결 표시 — 의안·쟁점·증인·위원회 (연한 점선)</label>' +
        '</div>' +
        hubTable + groupTable +
        '<h4>협회·단체별 2홉 기업 전체 목록 <span class="sl-cnt">' + num(nWithBranch) + '곳 · ' + num(linkRows) + '링크 → 공유노드 ' + num(nTwoHop) + '곳</span></h4>' +
        (branchHtml || '') +
        noBranchHtml +
        '<p class="sl-foot">2홉 경로: 의원 → (세미나 공동주최·단체 접점) 협회·단체 → (포트폴리오 공개 근거) 기업. ' +
        '포트폴리오 100곳 · 기업 4,377곳 · 연결 4,902쌍 · 근거 5,958행(2026-12-23 수집) 중 이 의원의 협회·단체와 이름이 대조되는 ' + num(Object.keys(BO).length) + '곳(' + num((br.meta && br.meta.included_company_links) || 598) + '링크)만 수록. ' +
        '관계는 회원사·임원사·협의회 참여·후원·지부·산하단체 등 — 소속·접촉은 입장·동의 아님. 이름 기준 대조(금융투자협회=한국금융투자협회 등 공식 약칭 포함). 개별 기업 근거는 이름을 클릭하면 원문 출처로 열립니다. ' +
        '그래프 엔진: d3-force v3 (로컬 vendor, 외부 CDN 요청 0) + Canvas(HiDPI). 같은 기업·협회는 정규화(㈜·주식회사·공백·가운뎃점·괄호·별칭)로 노드 1개에 통합 — 여러 협회 엣지가 그 한 점으로 모입니다. 계열사 클러스터는 명칭 기반 계열 추정입니다.</p>';

      /* ---- 세미나 전체(동료 포함) 섹션 ---- */
      function partnerRowsOf(list) {
        return list.map(function (p) {
          var isLaw = p.k === '의원';
          var nm;
          if (isLaw) nm = '<a href="#" data-net="' + esc(p.n) + '">' + esc(p.n) + '</a>' + (p.p ? ' <span class="nm">' + esc(p.p) + '</span>' : '');
          else if (p.m && p.k === '단체') nm = '<a href="#org/' + enc(p.n) + '">' + esc(p.n) + '</a>';
          else nm = esc(p.n);
          var role = p.role ? ' <span class="nm">(' + esc(p.role) + ')</span>' : '';
          return '<tr><td>' + nm + '</td><td>' + kindBadge(p.k) + '</td><td class="sl-n">' + num(p.c) + '</td><td class="sl-via">' + esc(viaText(p)) + role + '</td></tr>';
        }).join('');
      }
      function partnerTable(list) {
        return '<table class="sl-rank"><thead><tr><th>상대</th><th>구분</th><th>횟수</th><th>근거</th></tr></thead><tbody>' + partnerRowsOf(list) + '</tbody></table>';
      }
      var hasHostPartners = partners.some(function (p) { return (p.v || []).indexOf('세미나 공동주최') >= 0; });
      var rankBlock = '';
      if (partners.length) {
        rankBlock = '<h4>' + (hasHostPartners ? '세미나 공동주최·접점 상대 랭킹' : '단체 접점 상대 랭킹') + ' <span class="sl-cnt">' + num(partners.length) + '곳</span></h4>' +
          (orgPartnersRaw.length ? '<div class="sl-sub">외부 협회·단체·기관 <b>' + num(orgPartnersRaw.length) + '</b>곳</div>' + partnerTable(orgPartnersRaw) : '') +
          (lawPartners.length ? '<div class="sl-sub">동료 의원 <b>' + num(lawPartners.length) + '</b>명</div>' + partnerTable(lawPartners) : '');
      }
      var semHtml = semRows.map(function (s) {
        var hostTxt = (s.h || []).map(function (x) { return esc(x); }).join(' · ') + (s.ho ? ' 등' : '');
        var orgTxt = (s.orgs || []).map(function (o) {
          var inner = (o.m && o.k === '단체') ? '<a href="#org/' + enc(o.n) + '">' + esc(o.n) + '</a>' : esc(o.n);
          return inner + ' ' + kindBadge(o.k) + (o.r ? ' <span class="nm">' + esc(o.r) + '</span>' : '');
        }).join(' ');
        var su = safeUrl(s.u);
        return '<li class="sl-sem"><div class="sl-sem-t">' +
          (su ? '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">' + esc(s.t) + ' ↗</a>' : esc(s.t)) +
          ' <span class="nm">' + esc(day(s.d)) + (s.pl ? ' · ' + esc(s.pl) : '') + (s.st ? ' · ' + esc(s.st) : '') + '</span></div>' +
          '<div class="sl-sem-m">공동주최 <b>' + hostTxt + '</b>' + (orgTxt ? '<br>외부 기관·단체 ' + orgTxt : '') + '</div></li>';
      }).join('');
      var conHtml = contacts.map(function (c) {
        var cu = safeUrl(c.u);
        return '<li class="sl-sem"><div class="sl-sem-t">' +
          (cu ? '<a href="' + esc(cu) + '" target="_blank" rel="noopener noreferrer">' + esc(c.ev) + ' ↗</a>' : esc(c.ev)) +
          ' <span class="nm">' + esc(day(c.d)) + ' · ' + esc(c.ty) + ' · ' + esc(c.org) + '</span></div>' +
          (c.iss ? '<div class="sl-sem-m">' + esc(c.iss) + '</div>' : '') + '</li>';
      }).join('');
      var emptyLobby = '<div class="sl-empty"><b>공개 세미나 공동주최 기록 없음</b><br>' +
        (hostTotal
          ? '국회 정책세미나 전수 23,483건 집계에는 주최 ' + num(hostTotal) + '건으로 잡히지만, 개별 세미나 제목·일자·공동주최 상대가 붙는 공개 상세 표본(2026년 수집 278건)에는 이 의원 주최 세미나가 없습니다.'
          : '국회 정책세미나 전수 23,483건 집계에도 이 의원 주최 기록이 없습니다.') +
        '</div>';
      var seminarSection =
        rankBlock +
        (semRows.length
          ? '<h4>실제 세미나 — 제목·일자·출처 <span class="sl-cnt">' + num(semRows.length) + '건</span></h4><ul class="sl-sems">' + semHtml + '</ul>'
          : emptyLobby) +
        (contacts.length
          ? '<h4>단체 접점 — 간담회·행사·정책협의회 <span class="sl-cnt">' + num(contacts.length) + '건</span></h4><ul class="sl-sems">' + conHtml + '</ul>'
          : '') +
        '<p class="sl-foot">전수 집계: 국회 정책세미나 ' + num(agg.seminars || 23483) + '건 · 주최 간선 ' + num(agg.host_edges || 79930) +
        ' (의원실 ' + num(agg.lawmaker_office_edges || 57345) + ' · 단체·기타 ' + num(agg.org_other_edges || 22585) + '). ' +
        '단체·기타 중 단체 2,772 · 기업 822 · 정부 292 · 충돌 557 · 미대조 18,142(80.3%) — 안뮤 4C2 재집계(2026-12-25). ' +
        '상세 표본은 ' + num(cov.detail_seminars || 278) + '건(의원 ' + num(cov.detail_lawmakers || 194) + '명 · 외부 기관·단체가 붙은 행 ' + num(cov.detail_with_external_org || 71) + '건 · 공동주최 2인 이상 ' + num(cov.detail_multi_host || 47) + '건 · 마스터 대조 ' + num(cov.detail_orgs_matched_rows || 0) + '행 / 미대조 ' + num(cov.detail_orgs_unmatched_rows || 0) + '행). ' +
        '공동주최·접촉은 입장·동의 아님. 이름 기준 집계(동명이인 미분리).</p>';

      /* ---- 보조 참고 · 공동발의 (접힘) ---- */
      var cobillList = cobillClusters.length ? '<ul>' + cobillClusters.slice(0, 12).map(function (c) {
        var o = c.a === name ? c.b : c.a;
        return '<li><a href="#" data-net="' + esc(o) + '">' + esc(o) + '</a> <span class="nm">공동발의 ' + num(c.n) + '건 · ' + esc(c.aParty || '') + ' / ' + esc(c.bParty || '') + '</span></li>';
      }).join('') + '</ul>' : '<div class="dq-empty">보유 공개 데이터 없음 — 공동발의 의원 동시발의 목록은 과방위 1호(19명) 클러스터 표본만 공개되어 있습니다.</div>';
      var cobillSection = '<details class="sl-cobill"><summary>보조 참고 · 공동발의 (보좌진 네트워크)</summary>' +
        '<p class="sl-note-sm">공동발의는 보좌진끼리 엮인 네트워크에 가까워 메인 지표·기본 지도에서 빼고 여기 접어 두었습니다. 과방위 1호 공동발의 클러스터 표본 기준입니다.</p>' + cobillList + '</details>' +
        '<details class="sl-cobill"><summary>참고 · 위원회 · 과방위 1호 프로파일 · 출처</summary>' +
        '<h4>위원회</h4>' + (committees.length ? '<ul>' + committees.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' : '<div class="dq-empty">그래프 위원회 간선 없음</div>') +
        '<h4>단체 · 기업 (' + (matrixMember ? '과방위 × 협회 매트릭스 대상' : '보유 공개 데이터 없음') + ')</h4>' +
        (matrixMember ? '<ul>' + matrixOrgs.map(function (o) { return '<li><a href="#org/' + enc(o) + '">' + esc(o) + '</a> <span class="nm">AI 기본법 쟁점 대조 창구</span></li>'; }).join('') + '</ul>' +
          (marketCos.length ? '<div class="nm" style="margin-top:4px">기업 — 단체 경유(간접). 의원-기업 직접 간선 아님:</div><ul>' + marketCos.map(function (c) {
            return '<li><a href="#company/' + enc(c.name) + '">' + esc(c.name) + '</a> <span class="nm">' + esc(c.org) + ' · ' + esc(c.rel || '') + (c.date ? ' · ' + esc(c.date) : '') + '</span></li>';
          }).join('') + '</ul>' : '') : '<div class="dq-empty">의원-단체·의원-기업 직접 간선(내부 236·19)은 행 단위 목록이 공개 번들에 없습니다.</div>') +
        (member ? '<h4>과방위 1호 의원 프로파일</h4><ul><li>' + esc(member.party) + ' · ' + esc(member.district) + ' · ' + esc(member.terms) + ' · 상임위 ' + esc((member.committees || []).join(', ')) + ' · 최근 30일 대표발의 ' + num((member.stats || {}).repRecent30) + ' · 공동발의 ' + num((member.stats || {}).coRecent30) + '</li></ul>' : '') +
        '<h4>출처</h4><p class="nm">seminar-lobby.json(seminars.csv 공개 상세 278건 · lawmaker-org-contacts.csv 158건) · org-company-branches.json(portfolio.json 공개 근거 5,958행에서 대조 협회 11곳만 경량화) · seminars.json(전수 23,483 집계) · bills.json(대표발의 의안 3,558) · lawmakers.json(열린국회정보 ALLNAMEMBER, 15~22대 1,500명) · graph2.json · witness-pairs.json(상위 500행) · cross.json(과방위 1호) · internal.json · d3-force v3.0.0(GitHub, ISC).</p>' +
        '</details>';

      /* ---- 의안 / 쟁점 / 증인 (기존) ---- */
      var billsSection = '<h4>대표발의 의안 ' + num(myBills.length) + '건 (공개 의안 스냅샷 기준)</h4>' +
        (myBills.length ? '<ul>' + myBills.slice(0, 12).map(function (b) {
          return '<li><a href="#bill/' + enc(b.id) + '">' + esc(b.title) + '</a> ' + (safeUrl(b.url) ? '<a class="nm" href="' + esc(safeUrl(b.url)) + '" target="_blank" rel="noopener">원문 ↗</a>' : '') +
            ' <span class="nm">' + esc(b.stage || '') + ' · ' + esc(b.committee || '') + ' · ' + esc(day(b.date)) + '</span></li>';
        }).join('') + '</ul>' + (myBills.length > 12 ? '<div class="nm">외 ' + num(myBills.length - 12) + '건</div>' : '') : '<div class="dq-empty">공개 의안 스냅샷(22대 3,558건)에 이 의원의 대표발의가 없습니다.' + (person ? ' 누적 대표발의 ' + num(person.bills_lead) + '건은 요약 수치만 공개됩니다(15~22대 전수 간선은 비공개).' : '') + '</div>') +
        '<h4>쟁점 ' + num(issues.length) + '개</h4>' +
        (issues.length ? '<ul>' + issues.slice(0, 12).map(function (i) { return '<li><a href="#issue/' + enc(i) + '">' + esc(i) + '</a> <span class="nm">' + num(issueCount[i]) + '건</span></li>'; }).join('') + '</ul>' : '<div class="dq-empty">태그된 쟁점 없음</div>');
      var witnessSection = '<h4>증인·참고인 질의 ' + num(wit.length) + '건 (상위 500행 기준)</h4>' +
        (wit.length ? '<ul>' + wit.slice(0, 12).map(function (w) {
          return '<li>' + esc(w['상대이름']) + ' <span class="nm">' + esc(w['상대구분'] || '') + (w['상대직위'] ? ' · ' + esc(w['상대직위']) : '') + ' · ' + esc(w['위원회'] || '') + ' · 질의 ' + num(w['질의횟수']) + '회 · 최근 ' + esc(w['최근일시'] || '') + '</span></li>';
        }).join('') + '</ul>' : '<div class="dq-empty">상위 500행에 이 의원의 증인 질의 쌍이 없습니다.</div>');

      var html = hero +
        '<div class="drw-stats">' + stats.map(function (s) {
          return '<div class="drw-stat"><b>' + (s[1] == null ? '—' : num(s[1])) + '</b><span>' + esc(s[0]) + (person ? '' : ' (현직 기준)') + '</span></div>';
        }).join('') + '</div>' +
        '<p class="drw-note">숫자·원문 기준: ' + (person ? 'lawmakers.json (열린국회정보 ALLNAMEMBER · 확인 ' + esc(person.checked_date || '') + ')' : 'internal.json') + ' · 기본 화면은 <b>힘기반 공유노드 그래프(의원 → 협회·단체 → 기업 2홉)</b>입니다. 같은 기업·협회는 정규화로 노드 1개에 통합하고, 생략은 0입니다. 동료 의원·의안·쟁점·증인·위원회는 토글로 켜고, 공동발의는 맨 아래 접힌 <b>보조 참고</b>로 내렸습니다. 없는 연결은 빈칸으로 둡니다.</p>' +
        chips +
        '<div class="netw-list" id="sl-list">' +
        '<section class="sl-sec" data-slg="twohop">' + twohopSection + '</section>' +
        '<section class="sl-sec" data-slg="groups" style="display:none">' + groupsSection + '</section>' +
        '<section class="sl-sec" data-slg="seminar" style="display:none">' + seminarSection + '</section>' +
        '<section class="sl-sec" data-slg="bills" style="display:none">' + billsSection + '</section>' +
        '<section class="sl-sec" data-slg="witness" style="display:none">' + witnessSection + '</section>' +
        '<section class="sl-sec" data-slg="cobill" style="display:none">' + cobillSection + '</section>' +
        '</div>';

      drw.setBody(html);

      /* ---------- 그래프 마운트 (토글 때마다 재구성) ---------- */
      var fgHost = drw.body.querySelector('#sl-fg');
      var chkP = drw.body.querySelector('#sl-peers');
      var chkS = drw.body.querySelector('#sl-second');
      var showGroupsOn = false;
      var showLateralOn = true;
      var fg = null;
      function mountGraph() {
        if (fg && fg.destroy) fg.destroy();
        fgHost.innerHTML = fgInner;   /* 버튼·칩·캔버스 전부 새로 만들어 리스너 중복을 막는다 */
        var lt = fgHost.querySelector('[data-fgtoggle="lateral"]');
        if (lt) {
          lt.classList.toggle('active', showLateralOn);
          lt.setAttribute('aria-pressed', showLateralOn ? 'true' : 'false');
          lt.textContent = showLateralOn ? '2차 연결(공유 모임·계열) ON' : '2차 연결(공유 모임·계열)';
          lt.addEventListener('click', function () { showLateralOn = !showLateralOn; mountGraph(); });
        }
        var gt = fgHost.querySelector('[data-fgtoggle="groups"]');
        if (gt) {
          gt.classList.toggle('active', showGroupsOn);
          gt.setAttribute('aria-pressed', showGroupsOn ? 'true' : 'false');
          gt.textContent = showGroupsOn ? '연구단체·모임 ON' : '연구단체·모임';
          gt.addEventListener('click', function () { showGroupsOn = !showGroupsOn; mountGraph(); });
        }
        fg = forceGraph(fgHost, function () { return buildGraph(!!(chkP && chkP.checked), !!(chkS && chkS.checked), showGroupsOn, showLateralOn); });
        window.__PANSE_FG = fg;
      }
      mountGraph();
      if (chkP) chkP.addEventListener('change', mountGraph);
      if (chkS) chkS.addEventListener('change', mountGraph);

      /* ---------- 연구단체·당 모임 전용 그래프 마운트 ---------- */
      var lgHost = drw.body.querySelector('#sl-lg');
      var lgFg = null, lgChip = '';
      function mountLg() {
        if (lgFg && lgFg.destroy) lgFg.destroy();
        lgHost.innerHTML = lgInner;
        lgFg = forceGraph(lgHost, function () { return buildLgGraph(lgChip); });
        window.__PANSE_LG = lgFg;
      }
      var lgChipEls = drw.body.querySelectorAll('[data-lgchip]');
      lgChipEls.forEach(function (c) {
        c.addEventListener('click', function () {
          lgChip = c.getAttribute('data-lgchip') || '';
          lgChipEls.forEach(function (x) { x.classList.toggle('active', x === c); });
          mountLg();
          setTimeout(function () { if (lgFg) lgFg.resize(); }, 30);
        });
      });

      /* +M곳 펼치기 (목록) */
      function expandOrg(orgName, scroll) {
        var blocks = drw.body.querySelectorAll('.sl-branch');
        for (var i = 0; i < blocks.length; i++) {
          if (blocks[i].getAttribute('data-slbr') !== orgName) continue;
          var rest = blocks[i].querySelector('.sl-rest');
          var btn = blocks[i].querySelector('button.sl-more');
          if (rest) rest.hidden = !rest.hidden;
          if (btn) {
            var isOpen = rest && !rest.hidden;
            btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
            var n = btn.getAttribute('data-more-n');
            var total = btn.getAttribute('data-total-n');
            if (n) btn.textContent = isOpen ? '접기' : ('+' + num(n) + '곳 더 보기 (전체 ' + num(total || Number(n) + 6) + '곳)');
          }
          if (scroll) blocks[i].scrollIntoView({ block: 'start', behavior: 'smooth' });
          return true;
        }
        return false;
      }
      drw.body._orgmoreHandler && drw.body.removeEventListener('click', drw.body._orgmoreHandler);
      drw.body._orgmoreHandler = function (e) {
        var t = e.target.closest && e.target.closest('[data-orgmore]');
        if (!t) return;
        var orgName = t.getAttribute('data-orgmore');
        if (t.tagName === 'BUTTON') { expandOrg(orgName, false); return; }
        var blocks = drw.body.querySelectorAll('.sl-branch');
        for (var i = 0; i < blocks.length; i++) {
          if (blocks[i].getAttribute('data-slbr') === orgName) {
            var rest = blocks[i].querySelector('.sl-rest');
            if (rest && rest.hidden) expandOrg(orgName, false);
            blocks[i].scrollIntoView({ block: 'start', behavior: 'smooth' });
            break;
          }
        }
      };
      drw.body.addEventListener('click', drw.body._orgmoreHandler);
      /* 상세 패널의 '아래 목록에서 전체 보기' */
      drw.body._jumpHandler && drw.body.removeEventListener('click', drw.body._jumpHandler);
      drw.body._jumpHandler = function (e) {
        var t = e.target.closest && e.target.closest('[data-fgjump]');
        if (!t) return;
        var orgName = t.getAttribute('data-fgjump');
        var blocks = drw.body.querySelectorAll('.sl-branch');
        for (var i = 0; i < blocks.length; i++) {
          if (blocks[i].getAttribute('data-slbr') === orgName) {
            var rest = blocks[i].querySelector('.sl-rest');
            if (rest && rest.hidden) expandOrg(orgName, false);
            blocks[i].scrollIntoView({ block: 'start', behavior: 'smooth' });
            break;
          }
        }
      };
      drw.body.addEventListener('click', drw.body._jumpHandler);

      var chipEls = drw.body.querySelectorAll('[data-slchip]');
      function applyChip(chip) {
        chipEls.forEach(function (c) {
          var on = c.getAttribute('data-slchip') === chip;
          c.classList.toggle('active', on);
          c.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        drw.body.querySelectorAll('[data-slg]').forEach(function (sec) {
          var g = sec.getAttribute('data-slg');
          sec.style.display = (g === chip) ? '' : 'none';
        });
        if (chip === 'twohop' && fg) setTimeout(function () { fg.resize(); }, 30);
        if (chip === 'groups') setTimeout(function () { if (!lgFg) mountLg(); else lgFg.resize(); }, 30);
      }
      chipEls.forEach(function (c) { c.addEventListener('click', function () { applyChip(c.getAttribute('data-slchip')); }); });
      applyChip('twohop');
      if (chip) applyChip(chip);

      /* 드로어가 열린 뒤 크기 재측정(모바일 주소창·전환 애니메이션 대응) */
      setTimeout(function () { if (fg) fg.resize(); }, 260);
    }).catch(function (e) {
      drw.setBody('<div class="dq-empty">불러오기 실패: ' + esc(e.message || e) + '</div>');
    });
  }

  /* ================= #74 협회·단체 네트워크 (힘기반 공유노드 · org mode) =================
     상진 님 텔레그램 #74 "협회 각각의 페이지에서도 네트워크 분석 아름답게"
     중심 = 협회·단체 → 회원사·소속 기업(portfolio.json) + 접점 의원(seminar-lobby.json) + 쟁점(org-issues.json).
     공개 확인 데이터만. 명단이 없으면 0곳(공개 명단 미확인) 정직 표기. 접촉·소속은 입장·동의 아님. */
  var OGTOK = 0;
  var ORG_MODELS = {};

  function orgModel(name) {
    if (!ORG_MODELS[name]) {
      ORG_MODELS[name] = Promise.all([get('portfolio'), get('org-issues'), get('seminar-lobby'), get('org-company-branches'), get('internal'), get('lawmaker-groups'), get('entity-aliases').catch(function () { return null; }),
        get('people').catch(function () { return null; }), get('org-hierarchy').catch(function () { return null; }), get('statement-edges').catch(function () { return null; }), get('sponsor-edges').catch(function () { return null; }), get('org-directions').catch(function () { return null; })
      ]).then(function (res) {
        setEntityAliases(res[6] || null);
        return buildOrgModel(name, res[0] || {}, res[1] || {}, res[2] || {}, res[3] || {}, res[4] || {}, res[5] || {}, res[7], res[8], res[9], res[10], res[11]);
      });
    }
    return ORG_MODELS[name];
  }

  function buildOrgModel(name, portfolio, orgIssues, sl, br, internal, lg, peopleDoc, hierDoc, stmtDoc, sponsorDoc, dirDoc) {
    lg = lg || {};
    var orgNames = portfolio.orgNames || [];
    var AL = (br.meta && br.meta.alias) || {};
    var names = [name];
    if (AL[name] && names.indexOf(AL[name]) < 0) names.push(AL[name]);
    Object.keys(AL).forEach(function (k) { if (AL[k] === name && names.indexOf(k) < 0) names.push(k); });
    var nameSet = {}; names.forEach(function (n) { nameSet[n] = 1; });

    /* 1) 기업 — portfolio.json (단체 공홈·공식 회원명단·보도자료·정부자료·기사 공개 근거) */
    var idxs = [];
    orgNames.forEach(function (n, i) { if (nameSet[n]) idxs.push(i); });
    var coMap = {}, cos = [], coRows = 0;
    if (idxs.length) {
      (portfolio.companies || []).forEach(function (c) {
        var rows = (c.o || []).filter(function (r) { return idxs.indexOf(r[0]) >= 0; });
        if (!rows.length) return;
        var key = canonicalKey(c.n) || normCorp(c.n) || c.n;
        var co = coMap[key];
        if (!co) co = coMap[key] = { key: key, label: c.n, names: [], links: [] };
        if (co.names.indexOf(c.n) < 0) co.names.push(c.n);
        rows.forEach(function (r) {
          coRows++;
          co.links.push({ orgFull: name, rel: r[1] || '', sub: r[2] || '', k: 'mem', r: 1, src: r[3] || '', d: r[4] || '', u: r[5] || '', note: r[6] || '' });
        });
      });
      cos = Object.keys(coMap).map(function (k) {
        var c = coMap[k];
        c.r = c.links.length;
        var rels = [], subs = [], u0 = '';
        c.links.forEach(function (l) { if (l.rel && rels.indexOf(l.rel) < 0) rels.push(l.rel); if (l.sub && subs.indexOf(l.sub) < 0) subs.push(l.sub); if (!u0 && l.u) { u0 = l.u; c.usrc = l.src; c.ud = l.d; } });
        c.rels = rels; c.subs = subs; c.u = u0;
        var freq = {}; c.names.forEach(function (nm) { freq[nm] = (c.names.indexOf(nm) >= 0 ? 1 : 0); });
        c.label = preferredCompanyLabel(c.names, c.key, freq);
        c.aliases = c.names.filter(function (nm) { return nm !== c.label; });
        c.group = groupOf(c.label) || null;
        if (!c.group) for (var i = 0; i < c.names.length && !c.group; i++) c.group = groupOf(c.names[i]) || null;
        return c;
      }).sort(function (a, b) { return (b.r - a.r) || a.label.localeCompare(b.label); });
    }

    /* 2) 의원 — seminar-lobby.json (단체 접점 contacts + 세미나 공동주최·주관 seminars.orgs) */
    var lmMap = {};
    (sl.contacts || []).forEach(function (ct) {
      if (!nameSet[ct.org]) return;
      var q = lmMap[ct.lm] || (lmMap[ct.lm] = { name: ct.lm, contacts: [], sems: [] });
      q.contacts.push(ct);
    });
    (sl.seminars || []).forEach(function (s) {
      (s.orgs || []).forEach(function (o) {
        if (!o || !nameSet[o.n]) return;
        (s.h || []).forEach(function (h) {
          var q = lmMap[h] || (lmMap[h] = { name: h, contacts: [], sems: [] });
          q.sems.push({ t: s.t || '', d: s.d || '', u: s.u || '', st: s.st || '', role: o.r || '' });
        });
      });
    });
    var partyOf = {};
    (internal.lawmakers || []).forEach(function (m) { partyOf[m.name] = m.party || ''; });
    var conN = 0, semN = 0;
    var lms = Object.keys(lmMap).map(function (k) {
      var q = lmMap[k];
      conN += q.contacts.length; semN += q.sems.length;
      q.count = q.contacts.length + q.sems.length;
      q.party = partyOf[q.name] || '';
      q.contacts.sort(function (a, b) { return String(b.d || '').localeCompare(String(a.d || '')); });
      q.sems.sort(function (a, b) { return String(b.d || '').localeCompare(String(a.d || '')); });
      return q;
    }).sort(function (a, b) { return (b.count - a.count) || a.name.localeCompare(b.name); });

    /* #84·#85 2차 연결 — 이 협회 접점 의원들이 lawmaker-groups.json 에서 공유하는 연구단체·당 위원회/TF·원내외 모임 */
    var lgGroups = lg.groups || [], lgMem = lg.memberships || [];
    var lgById = {}; lgGroups.forEach(function (g) { lgById[g.id] = g; });
    var lgByLm = {}; lgMem.forEach(function (m) { if (lgById[m.gid]) (lgByLm[m.name] = lgByLm[m.name] || []).push(m.gid); });
    var g2lm = {};
    lms.forEach(function (q) {
      q.groups = [];
      (lgByLm[q.name] || []).forEach(function (gid) {
        var g = lgById[gid]; if (!g) return;
        q.groups.push({ id: gid, name: g.name, category: g.category, party: g.party || '' });
        (g2lm[gid] = g2lm[gid] || { id: gid, name: g.name, category: g.category, party: g.party || '', members: [] }).members.push(q.name);
      });
    });
    lms.forEach(function (q) {
      q.shared = {};
      (q.groups || []).forEach(function (g) {
        var hit = g2lm[g.id];
        if (!hit || hit.members.length < 2) return;
        hit.members.forEach(function (other) {
          if (other === q.name) return;
          var sh = q.shared[other] || (q.shared[other] = { name: other, groups: [] });
          if (sh.groups.indexOf(g.name) < 0) sh.groups.push(g.name);
        });
      });
      q.sharedPeers = Object.keys(q.shared).map(function (k) { return q.shared[k]; }).sort(function (a, b) { return b.groups.length - a.groups.length || a.name.localeCompare(b.name); });
    });

    /* 3) 쟁점 — org-issues.json (단체 DB 쟁점 원장 · 부모 쟁점 단위로 묶음) */
    var parents = orgIssues.parents || [];
    var issMap = {}, issRows = 0;
    (orgIssues.rows || []).forEach(function (r) {
      if (!nameSet[r[0]]) return;
      var p = parents[r[1]] || {};
      var q = issMap[r[1]] || (issMap[r[1]] = { id: r[1], name: p.name || r[5] || '쟁점', law: p.law || '', rows: [], stances: {} });
      issRows++;
      q.rows.push({ text: r[2] || '', stance: r[3] || '', law: r[5] || '', url: r[6] || '', d: r[7] || '', src: r[8] || '', note: r[9] || '' });
      q.stances[r[3] || ''] = (q.stances[r[3] || ''] || 0) + 1;
    });
    var iss = Object.keys(issMap).map(function (k) {
      var q = issMap[k];
      q.count = q.rows.length;
      q.rows.sort(function (a, b) { return String(b.d || '').localeCompare(String(a.d || '')); });
      if (!q.law) {
        var lc = {};
        q.rows.forEach(function (r) { if (r.law) lc[r.law] = (lc[r.law] || 0) + 1; });
        q.law = Object.keys(lc).sort(function (a, b) { return lc[b] - lc[a]; })[0] || '';
      }
      q.stanceStr = Object.keys(q.stances).sort(function (a, b) { return q.stances[b] - q.stances[a]; }).map(function (s) { return s + ' ' + q.stances[s]; }).join(' · ');
      return q;
    }).sort(function (a, b) { return (b.count - a.count) || a.name.localeCompare(b.name); });

    /* 4) 인물 — people.json (단체 임원·사무국 실무·전관·협의회) · 확정 엣지 */
    var psn = [], psnIdx = {};
    ((peopleDoc && peopleDoc.people) || []).forEach(function (r) {
      if (!nameSet[r[0]]) return;
      var nm = String(r[1] || '').trim(); if (!nm) return;
      var q = psnIdx[nm];
      if (!q) { q = psnIdx[nm] = { name: nm, rows: [] }; psn.push(q); }
      q.rows.push({ role: r[2] || '', kind: r[3] || '', prevOrg: r[4] || '', prevRole: r[5] || '', u: r[7] || '', d: r[8] || '', src: r[9] || '', note: r[10] || '' });
    });
    psn.forEach(function (q) { var r0 = q.rows[0] || {}; q.role0 = r0.role || ''; q.kind0 = r0.kind || ''; q.count = q.rows.length; });

    /* 5) 산하·연계 단체 — org-hierarchy.json (산하·지부·위원회·회원단체·상위 단체) */
    var hierMap = {}, hierLinksTotal = 0;
    ((hierDoc && hierDoc.edges) || []).forEach(function (e) {
      var pp = String(e.parent_org || '').trim(), cc = String(e.child_org || '').trim();
      var other = '', dir = '';
      if (pp && nameSet[pp] && cc && !nameSet[cc]) { other = cc; dir = 'out'; }
      else if (cc && nameSet[cc] && pp && !nameSet[pp]) { other = pp; dir = 'in'; }
      if (!other) return;
      var hk = canonicalKey(other) || normOrgKey(other) || other;
      var hq = hierMap[hk] || (hierMap[hk] = { key: hk, names: [], links: [] });
      if (hq.names.indexOf(other) < 0) hq.names.push(other);
      hierLinksTotal++;
      hq.links.push({ dir: dir, rel: e.hierarchy_type || '', region: e.region || '', u: e.evidence_url || '', d: e.checked_date || '', note: e.note || '' });
    });

    /* 6) 연대 단체 — statement-edges.json (공동건의·공동성명·공동주최·연대참여) */
    var stmtMap = {};
    ((stmtDoc && stmtDoc.edges) || []).forEach(function (e) {
      var f = String(e.from_org || '').trim(), t = String(e.to_org || '').trim();
      var other = '';
      if (f && nameSet[f] && t && !nameSet[t]) other = t;
      else if (t && nameSet[t] && f && !nameSet[f]) other = f;
      if (!other) return;
      var sk = canonicalKey(other) || normOrgKey(other) || other;
      var sq = stmtMap[sk] || (stmtMap[sk] = { key: sk, names: [], links: [] });
      if (sq.names.indexOf(other) < 0) sq.names.push(other);
      sq.links.push({ rel: e.edge_type || '', issue: e.issue_bill || '', d: e.date || '', u: e.source || '', caveat: e.caveat || '' });
    });

    /* 7) 기업(후원·MOU) — sponsor-edges.json · canonicalKey 정규화로 회원사 노드와 중복 0 */
    var sponMap = {};
    ((sponsorDoc && sponsorDoc.edges) || []).forEach(function (e) {
      if (!nameSet[String(e.org || '').trim()]) return;
      var cp = String(e.counterparty || '').trim(); if (!cp) return;
      var pk = canonicalKey(cp) || normOrgKey(cp) || cp;
      var pq = sponMap[pk] || (sponMap[pk] = { key: pk, names: [], links: [] });
      if (pq.names.indexOf(cp) < 0) pq.names.push(cp);
      pq.links.push({ rel: e.edge_type || '', event: e.event || '', ctype: e.counterparty_type || '', d: e.date || '', amount: Number(e.amount_krw || 0) || 0, amountDisclosed: e.amount_disclosed || '', intermediary: e.intermediary || '', u: e.source_url || '', note: e.note || '' });
    });

    /* 8) 위원회·주간브리핑 — org-directions.json (그래프 노드 아닌 드로어 요약 리스트) */
    var dirCom = [], dirBrief = [];
    ((dirDoc && dirDoc.committees) || []).forEach(function (c) { if (nameSet[c['단체']]) dirCom.push({ name: c['위원회'] || '', field: c['분야'] || '', chair: c['위원장'] || '', chairOrg: c['위원장_소속'] || '', vice: c['부위원장_공개'] || '', members: c['위원명단_공개'] || '', team: c['소관팀'] || '', u: c['출처URL'] || '', d: c['확인일'] || '', note: c['비고'] || '' }); });
    ((dirDoc && dirDoc.briefingIssues) || []).forEach(function (b) { if (nameSet[b.org]) dirBrief.push({ no: b.case_no || '', d: b.date || '', title: b.title || '', issue: b.issue || '', stance: b.stance || '', evidence: b.evidence || '', allied: b.allied_orgs || '', mp: b.mp_contact || '', u: b.source_url || '', checked: b.checked_date || '', note: b.note || '' }); });

    /* 회원사(coMap)와 같은 정규화 키면 노드 1개로 합치고 간선만 해당 노드에 보존 — 중복 0 */
    var hier = [], stmt = [], spon = [], hierMerged = 0, stmtMerged = 0, sponMerged = 0;
    Object.keys(hierMap).forEach(function (k) {
      var q = hierMap[k]; q.label = preferredCompanyLabel(q.names, q.key, null); q.count = q.links.length;
      if (coMap[k]) { coMap[k].hier = q.links; hierMerged += q.links.length; } else hier.push(q);
    });
    Object.keys(stmtMap).forEach(function (k) {
      var q = stmtMap[k]; q.label = preferredCompanyLabel(q.names, q.key, null); q.count = q.links.length;
      if (coMap[k]) { (coMap[k].stmt = coMap[k].stmt || []).push.apply(coMap[k].stmt, q.links); stmtMerged += q.links.length; } else stmt.push(q);
    });
    Object.keys(sponMap).forEach(function (k) {
      var q = sponMap[k]; q.label = preferredCompanyLabel(q.names, q.key, null); q.count = q.links.length;
      if (coMap[k]) { (coMap[k].spon = coMap[k].spon || []).push.apply(coMap[k].spon, q.links); sponMerged += q.links.length; } else spon.push(q);
    });
    function _byCountThenLabel(a, b) { return (b.count - a.count) || a.label.localeCompare(b.label); }
    hier.sort(_byCountThenLabel); stmt.sort(_byCountThenLabel); spon.sort(_byCountThenLabel);

    /* 계열 클러스터(명칭 기반 계열 추정) */
    var gmap = {};
    cos.forEach(function (c) { if (c.group) (gmap[c.group.id] = gmap[c.group.id] || { group: c.group, n: 0 }).n++; });
    var groups = Object.keys(gmap).map(function (k) { return gmap[k]; }).filter(function (g) { return g.n >= 2; }).sort(function (a, b) { return (b.n - a.n) || a.group.label.localeCompare(b.group.label); });

    return { name: name, names: names, cos: cos, lms: lms, iss: iss, coRows: coRows, conN: conN, semN: semN, issRows: issRows, groups: groups,
      psn: psn, hier: hier, stmt: stmt, spon: spon, hierMerged: hierMerged, stmtMerged: stmtMerged, sponMerged: sponMerged, hierLinksTotal: hierLinksTotal,
      dirCom: dirCom, dirBrief: dirBrief,
      total: cos.length + lms.length + iss.length + psn.length + hier.length + stmt.length + spon.length, hasPortfolio: idxs.length > 0 };
  }

  function orgGraphData(model, filter, opts) {
    filter = filter || 'all';
    opts = opts || {};
    var showLateral = opts.showLateral !== false;   /* #84·#85 2차 연결(공유 모임·계열) 토글 — 기본 ON */
    var showPeople = opts.showPeople !== false;     /* 12-26 인물(people.json) 토글 — 기본 ON */
    var showRel = opts.showRel !== false;           /* 12-26 연계·후원(org-hierarchy·statement-edges·sponsor-edges) 토글 — 기본 ON */
    var ns = [], ls = [];
    var hubId = 'hub:' + model.name;
    ns.push({ id: hubId, type: 'hub', label: model.name, r: 18, color: '#111111', deg: 0, wt: 1e9 });
    var showCo = filter === 'all' || filter === 'co';
    var showLm = filter === 'all' || filter === 'lm';
    var showIss = filter === 'all' || filter === 'iss';
    var showPsn = filter === 'all' && showPeople;
    var showHier = filter === 'all' && showRel;
    var showStmt = filter === 'all' && showRel;
    var showSpon = filter === 'all' && showRel;
    var clm = {};
    if (showCo) {
      model.cos.forEach(function (c) {
        var id = 'co:' + c.key;
        var node = { id: id, type: 'co', label: c.label, deg: 1, wt: c.r, links: c.links, group: c.group, ext: false, aliases: c.aliases || [], pK: 'mem', r: 3.9 + Math.min(c.r - 1, 3) * 0.5, color: '#D9F870',
          hier: c.hier || null, stmt: c.stmt || null, spon: c.spon || null };
        ns.push(node);
        ls.push({ s: hubId, t: id, kind: 'hub-co', w: c.r, color: '#5F6E12' });
        if (c.group) (clm[c.group.id] = clm[c.group.id] || { group: c.group, members: [] }).members.push(node);
      });
    }
    if (showLm) model.lms.forEach(function (q) {
      var id = 'lm:' + q.name;
      ns.push({ id: id, type: 'lm', label: q.name, r: 5.4 + Math.min(q.count - 1, 4) * 0.55, color: '#8C7BF7', deg: q.count, wt: q.count, party: q.party, q: q });
      ls.push({ s: hubId, t: id, kind: 'hub-lm', w: q.count, color: '#8C7BF7' });
    });
    if (showIss) model.iss.forEach(function (p) {
      var id = 'iss:' + p.id;
      ns.push({ id: id, type: 'iss', label: p.name, r: 8.4 + Math.min(p.count - 1, 6) * 0.45, color: '#06A04B', deg: p.count, wt: p.count, law: p.law, p: p });
      ls.push({ s: hubId, t: id, kind: 'hub-iss', w: p.count, color: '#06A04B' });
    });
    /* 12-26 로컬 6종 통합 — 인물(people.json) · 산하·연계(org-hierarchy.json) · 연대(statement-edges.json) · 후원·MOU(sponsor-edges.json) 모두 확정 엣지(2차 카운터 제외) */
    if (showPsn) model.psn.forEach(function (q) {
      var id = 'psn:' + q.name;
      ns.push({ id: id, type: 'psn', label: q.name, r: 4.6 + Math.min((q.count || 1) - 1, 2) * 0.5, color: PSN_COLOR, deg: q.count || 1, wt: q.count || 1, q: q });
      ls.push({ s: hubId, t: id, kind: 'hub-psn', w: q.count || 1, color: PSN_COLOR });
    });
    if (showHier) model.hier.forEach(function (q) {
      var id = 'hier:' + q.key;
      ns.push({ id: id, type: 'hier', label: q.label, r: 5.6 + Math.min(q.count - 1, 3) * 0.6, color: HIER_COLOR, deg: q.count, wt: q.count, q: q });
      ls.push({ s: hubId, t: id, kind: 'hub-hier', w: q.count, color: HIER_COLOR });
    });
    if (showStmt) model.stmt.forEach(function (q) {
      var id = 'stmt:' + q.key;
      ns.push({ id: id, type: 'stmt', label: q.label, r: 5.8 + Math.min(q.count - 1, 3) * 0.6, color: STMT_COLOR, deg: q.count, wt: q.count, q: q });
      ls.push({ s: hubId, t: id, kind: 'hub-stmt', w: q.count, color: STMT_COLOR });
    });
    if (showSpon) model.spon.forEach(function (q) {
      var id = 'spon:' + q.key;
      ns.push({ id: id, type: 'spon', label: q.label, r: 5.2 + Math.min(q.count - 1, 3) * 0.6, color: SPON_COLOR, deg: q.count, wt: q.count, q: q });
      ls.push({ s: hubId, t: id, kind: 'hub-spon', w: q.count, color: SPON_COLOR, dash: true });
    });
    var clusters = Object.keys(clm).map(function (k) { return clm[k]; }).filter(function (cl) { return cl.members.length >= 2; });
    var nCoCo = 0;
    clusters.forEach(function (cl) {
      var mem = cl.members, i, j;
      mem.forEach(function (m) { m.cluster = cl; });
      if (!showLateral) return;   /* 2차 연결 토글 OFF — 계열 횡단 엣지 숨김 */
      if (mem.length <= 4) { for (i = 0; i < mem.length; i++) for (j = i + 1; j < mem.length; j++) { ls.push({ s: mem[i].id, t: mem[j].id, kind: 'group', w: 1, color: GROUP_COLOR }); nCoCo++; } }
      else { for (i = 1; i < mem.length; i++) { ls.push({ s: mem[i - 1].id, t: mem[i].id, kind: 'group', w: 1, color: GROUP_COLOR }); nCoCo++; } }
    });
    /* #84·#85 의원↔의원 횡단 엣지 — 같은 협회 접점 의원이 공유하는 연구단체·당 위원회/TF·원내외 모임 (얇은 에메랄드 반투명 선) */
    var nLmLateral = 0;
    if (showLateral && showLm) {
      var lmPair = {};
      model.lms.forEach(function (q) {
        (q.sharedPeers || []).forEach(function (sp) {
          var a = q.name, b = sp.name;
          var kk = (a < b) ? (a + '\u0001' + b) : (b + '\u0001' + a);
          var e = lmPair[kk];
          if (!e) { lmPair[kk] = e = { s: 'lm:' + (a < b ? a : b), t: 'lm:' + (a < b ? b : a), kind: 'lm-lm', w: 0, groups: [], color: '#06A04B' }; ls.push(e); }
          (sp.groups || []).forEach(function (g) { if (e.groups.indexOf(g) < 0) e.groups.push(g); });
        });
      });
      nLmLateral = Object.keys(lmPair).length;
      Object.keys(lmPair).forEach(function (k) { lmPair[k].w = lmPair[k].groups.length || 1; });
    }
    return { nodes: ns, links: ls, linkCount: ls.length, clusters: clusters, mode: 'org', lawName: '', model: model, filter: filter,
      nCo: showCo ? model.cos.length : 0, nLm: showLm ? model.lms.length : 0, nIss: showIss ? model.iss.length : 0,
      nPsn: showPsn ? model.psn.length : 0, nHier: showHier ? model.hier.length : 0, nStmt: showStmt ? model.stmt.length : 0, nSpon: showSpon ? model.spon.length : 0,
      nLmLateral: nLmLateral, nCoCo: nCoCo, lateralOn: showLateral, peopleOn: showPeople, relOn: showRel };
  }

  /* org mode 상세 패널 (노드 클릭 → 근거 URL·출연 횟수·계열 클러스터) */
  function orgDetailHtml(n, data) {
    var m = data.model;
    if (!n) {
      var tot = (data.nCo || 0) + (data.nLm || 0) + (data.nIss || 0) + (data.nPsn || 0) + (data.nHier || 0) + (data.nStmt || 0) + (data.nSpon || 0) + 1;
      return '<div class="fg-dhint"><b>' + esc(m.name) + '</b> 중심 힘기반 그래프 — 노드 ' + num(tot) + '개(기업 ' + num(data.nCo || 0) + ' · 의원 ' + num(data.nLm || 0) + ' · 쟁점 ' + num(data.nIss || 0) + ' · 인물 ' + num(data.nPsn || 0) + ' · 단체 ' + num((data.nHier || 0) + (data.nStmt || 0)) + ((data.nHier || data.nStmt) ? '(산하 ' + num(data.nHier || 0) + '·연대 ' + num(data.nStmt || 0) + ')' : '') + ' · 후원·MOU ' + num(data.nSpon || 0) + ' · 중심 1)와 엣지 ' + edgeSummary(data, (data.linkCount || 0)) + '를 생략 없이 그렸습니다. ' +
        '노드를 클릭하면 근거(관계·근거 URL·날짜·출연 횟수)가 여기 열립니다. 접촉·소속·공동참여는 입장·동의 아님 · 이름 기준 대조.</div>';
    }
    if (n.type === 'hub') {
      return '<h5>' + esc(n.label) + ' <span class="slb slb-org">협회·단체</span></h5>' +
        '<div class="fg-drow">중심 노드 — 회원사·소속 기업 <b>' + num(m.cos.length) + '</b>곳(근거 ' + num(m.coRows) + '행) · 접점 의원 <b>' + num(m.lms.length) + '</b>명(단체 접점 ' + num(m.conN) + ' · 세미나 ' + num(m.semN) + ') · 쟁점 <b>' + num(m.iss.length) + '</b>개(입장·건의 ' + num(m.issRows) + '행) · 임원·인물 <b>' + num(m.psn.length) + '</b>명 · 산하·연계 단체 <b>' + num(m.hier.length) + '</b>곳' + (m.hierMerged ? '(회원사 노드와 겹쳐 합친 산하 간선 ' + num(m.hierMerged) + '건은 기업 노드에 병기)' : '') + ' · 연대 단체 <b>' + num(m.stmt.length) + '</b>곳 · 후원·MOU 기업 <b>' + num(m.spon.length) + '</b>곳</div>' +
        (m.groups.length ? '<div class="fg-drow">계열 클러스터(명칭 기반 계열 추정): ' + m.groups.map(function (g) { return '<b>' + esc(g.group.label) + '</b> ' + g.n + '곳'; }).join(' · ') + '</div>' : '') +
        ((data.nLmLateral || data.nCoCo) ? '<div class="fg-drow">2차 연결(횡단 엣지): 의원↔의원 공유 모임 <b>' + num(data.nLmLateral || 0) + '</b> · 기업↔기업 계열 <b>' + num(data.nCoCo || 0) + '</b>' + (data.lateralOn === false ? ' <span class="nm">(토글 OFF)</span>' : '') + '</div>' : '') +
        ((m.dirCom.length || m.dirBrief.length) ? '<div class="fg-drow">보조 요약(그래프 노드 아님): 위원회 <b>' + num(m.dirCom.length) + '</b>개 · 주간브리핑 안건 <b>' + num(m.dirBrief.length) + '</b>건 — 아래 위원회·브리핑 표 참고</div>' : '') +
        '<div class="fg-drow"><a class="pf-link" href="#org/' + enc(m.name) + '">단체 프로필 열기 →</a></div>' +
        '<div class="fg-drow nm">공개 확인 데이터만 표시 — 포트폴리오 기업(단체 공홈·공식 회원명단·보도자료·정부자료·기사 공개 근거) · 세미나·접점 · 쟁점 원장(단체 DB) · 인물(people.json) · 산하·연계(org-hierarchy.json) · 연대(statement-edges.json) · 후원·MOU(sponsor-edges.json). 명단이 없으면 0으로 둡니다.</div>';
    }
    if (n.type === 'co') {
      var rows = (n.links || []).map(function (l) {
        var su = safeUrl(l.u);
        return '<tr><td>' + esc(l.orgFull) + '</td><td>' + esc(l.rel || '') + (l.sub && l.sub !== l.rel ? ' <span class="nm">' + esc(l.sub) + '</span>' : '') + '</td>' +
          '<td class="sl-via">' + (su ? '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">' + esc(l.src || '출처') + ' ↗</a>' : esc(l.src || '')) + (l.d ? ' · ' + esc(day(l.d)) : '') + '</td></tr>';
      }).join('');
      return '<h5>' + esc(n.label) + ' <span class="slb slb-com">기업</span>' + (n.group ? ' <span class="fg-grptag">' + esc(n.group.label) + ' 계열 (명칭 기반 계열 추정)</span>' : '') + '</h5>' +
        (n.aliases && n.aliases.length ? '<div class="fg-drow">정규화로 합친 표기: ' + n.aliases.map(esc).join(' · ') + '</div>' : '') +
        (n.cluster && n.cluster.members.length > 1 ? '<div class="fg-drow"><b>계열 추정 연결</b>: ' + n.cluster.members.filter(function (mm) { return mm.id !== n.id; }).map(function (mm) { return '<b>' + esc(mm.label) + '</b>'; }).join(' ↔ ') + ' — 명칭 기반 계열 추정(다른 법인격은 합치지 않고 모카 점선 엣지로만 연결)</div>' : '') +
        (n.hier && n.hier.length ? '<div class="fg-drow"><b>산하·연계</b> <span class="nm">— org-hierarchy.json, 회원사 노드와 겹쳐 합친 위계 간선</span>: ' + n.hier.map(function (h) { var su = safeUrl(h.u); return esc(h.rel || '위계') + (h.dir === 'in' ? '(상위 단체)' : '') + (h.region ? ' · ' + esc(h.region) : '') + (su ? ' <a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">근거 ↗</a>' : ''); }).join(' / ') + '</div>' : '') +
        (n.stmt && n.stmt.length ? '<div class="fg-drow"><b>연대·공동 참여</b> <span class="nm">— statement-edges.json</span>: ' + n.stmt.map(function (l) { var su = safeUrl(l.u); return esc(l.rel || '') + (l.issue ? ' · ' + esc(l.issue) : '') + (su ? ' <a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">출처 ↗</a>' : ''); }).join(' / ') + '</div>' : '') +
        (n.spon && n.spon.length ? '<div class="fg-drow"><b>후원·MOU</b> <span class="nm">— sponsor-edges.json</span>: ' + n.spon.map(function (l) { var su = safeUrl(l.u); return esc(l.rel || '') + (l.event ? ' · ' + esc(l.event) : '') + (l.amount ? ' · ' + num(l.amount) + '원' : '') + (su ? ' <a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">출처 ↗</a>' : ''); }).join(' / ') + '</div>' : '') +
        '<table class="fg-tab"><thead><tr><th>연결 단체</th><th>관계</th><th>근거</th></tr></thead><tbody>' + rows + '</tbody></table>' +
        '<div class="fg-drow nm">소속·접촉은 입장·동의 아님 · 공개 근거가 있는 관계만(근거 없는 회원은 비어 있음).</div>';
    }
    if (n.type === 'lm') {
      var q = n.q || {};
      var crows = (q.contacts || []).map(function (ct) {
        var su = safeUrl(ct.u);
        return '<li><b>' + esc(ct.ty || '접점') + '</b> ' + esc(ct.ev || '') + (ct.iss ? ' <span class="nm">' + esc(ct.iss) + '</span>' : '') + ' · ' + esc(day(ct.d)) + (su ? ' <a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">출처 ↗</a>' : '') + '</li>';
      }).join('');
      var srows = (q.sems || []).map(function (s) {
        var su = safeUrl(s.u);
        return '<li>' + esc(s.t || '') + (s.role ? ' <span class="nm">' + esc(s.role) + '</span>' : '') + ' · ' + esc(day(s.d)) + (su ? ' <a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">출처 ↗</a>' : '') + '</li>';
      }).join('');
      return '<h5>' + esc(n.label) + ' <span class="slb slb-law">의원</span>' + (n.party ? ' <span class="nm">' + esc(n.party) + '</span>' : '') + '</h5>' +
        '<div class="fg-drow">접점 <b>' + num(q.count || 0) + '</b>회 — 단체 접점 ' + num((q.contacts || []).length) + ' · 세미나 공동주최·주관 ' + num((q.sems || []).length) + '</div>' +
        (crows ? '<div class="fg-drow"><b>단체 접점</b></div><ul class="lg-peer-links">' + crows + '</ul>' : '') +
        (srows ? '<div class="fg-drow"><b>세미나</b></div><ul class="lg-peer-links">' + srows + '</ul>' : '') +
        ((q.sharedPeers && q.sharedPeers.length) ? '<div class="fg-drow"><b>공유 모임</b> <span class="nm">— 이 협회 접점 의원과 공통인 연구단체·당 위원회·TF·원내외 모임 (2차 연결)</span></div><ul class="lg-peer-links">' + q.sharedPeers.map(function (sp) { return '<li><a href="#" data-net="' + esc(sp.name) + '">' + esc(sp.name) + '</a> <span class="nm">— 공유 모임: ' + esc(sp.groups.join(', ')) + '</span></li>'; }).join('') + '</ul>' : '') +
        '<div class="fg-drow"><a href="#" data-net="' + esc(n.label) + '">' + esc(n.label) + ' 의원 연결망 열기 →</a> · <a class="pf-link" href="#lawmaker/' + enc(n.label) + '">프로필 →</a></div>' +
        '<div class="fg-drow nm">접촉·공동주최는 입장·동의 아님 · 이름 기준 대조(동명이인 미분리).</div>';
    }
    if (n.type === 'iss') {
      var p = n.p || {};
      var rrows = (p.rows || []).map(function (r) {
        var su = safeUrl(r.url);
        return '<tr><td>' + esc(r.text) + '</td><td>' + esc(r.stance) + '</td><td>' + esc(r.law || '') + '</td>' +
          '<td class="sl-via">' + (su ? '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">' + esc(r.src || '출처') + ' ↗</a>' : esc(r.src || '')) + ' · ' + esc(day(r.d)) + '</td></tr>';
      }).join('');
      return '<h5>' + esc(p.name) + ' <span class="slb slb-iss">쟁점</span>' + (p.law ? ' <span class="nm">' + esc(p.law) + '</span>' : '') + '</h5>' +
        '<div class="fg-drow">입장·건의 <b>' + num(p.count || 0) + '</b>행' + (p.stanceStr ? ' · ' + esc(p.stanceStr) : '') + '</div>' +
        '<table class="fg-tab"><thead><tr><th>쟁점·건의</th><th>입장</th><th>관련 법안</th><th>출처</th></tr></thead><tbody>' + rrows + '</tbody></table>' +
        '<div class="fg-drow nm">단체 DB 쟁점 원장(공개 성명·보도·의견서) 행 기준 · 입장은 그 사안 한정.</div>';
    }
    if (n.type === 'psn') {
      var pq = n.q || {};
      var prows = (pq.rows || []).map(function (r) {
        var su = safeUrl(r.u);
        return '<tr><td><b>' + esc(r.role || '') + '</b></td><td>' + esc(r.kind || '') + '</td><td>' + esc([r.prevOrg, r.prevRole].filter(Boolean).join(' · ') || '—') + '</td>' +
          '<td class="sl-via">' + (su ? '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">' + esc(r.src || '출처') + ' ↗</a>' : esc(r.src || '')) + (r.d ? ' · ' + esc(day(r.d)) : '') + '</td></tr>' +
          (r.note ? '<tr><td colspan="4" class="nm">' + esc(r.note) + '</td></tr>' : '');
      }).join('');
      return '<h5>' + esc(pq.name || n.label) + ' <span class="slb slb-psn">인물 · 임원</span></h5>' +
        '<div class="fg-drow">현 직위 <b>' + esc((pq.rows && pq.rows[0] && pq.rows[0].role) || '—') + '</b>' + (pq.kind0 ? ' · 구분 ' + esc(pq.kind0) : '') + '</div>' +
        '<table class="fg-tab"><thead><tr><th>직위</th><th>구분</th><th>이전 소속</th><th>출처</th></tr></thead><tbody>' + prows + '</tbody></table>' +
        '<div class="fg-drow nm">people.json 공개 임원명단·공식 조직도·보도자료·기사 기준 · 이름 기준 대조(동명이인 미분리) · 소속은 입장·동의 아님.</div>';
    }
    if (n.type === 'hier') {
      var hq = n.q || {};
      var hrows = (hq.links || []).map(function (l) {
        var su = safeUrl(l.u);
        return '<tr><td><b>' + esc(l.rel || '위계') + '</b></td><td>' + (l.dir === 'in' ? '상위 단체' : '산하·연계') + '</td><td>' + esc(l.region || '') + (l.note ? (l.region ? ' · ' : '') + esc(l.note) : '') + '</td>' +
          '<td class="sl-via">' + (su ? '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">근거 ↗</a>' : '—') + (l.d ? ' · ' + esc(day(l.d)) : '') + '</td></tr>';
      }).join('');
      return '<h5>' + esc(hq.label || n.label) + ' <span class="slb slb-hier">산하·연계 단체</span></h5>' +
        '<div class="fg-drow">위계 간선 <b>' + num((hq.links || []).length) + '</b>건 — org-hierarchy.json(공홈 산하단체·지부·회원단체 페이지·회칙 근거)</div>' +
        '<table class="fg-tab"><thead><tr><th>관계</th><th>방향</th><th>지역·비고</th><th>근거</th></tr></thead><tbody>' + hrows + '</tbody></table>' +
        '<div class="fg-drow nm">산하단체 입장을 모단체 입장으로 단정하지 않습니다 · 확인일은 근거 날짜.</div>';
    }
    if (n.type === 'stmt') {
      var sq = n.q || {};
      var srows2 = (sq.links || []).map(function (l) {
        var su = safeUrl(l.u);
        return '<tr><td><b>' + esc(l.rel || '') + '</b></td><td>' + esc(l.issue || '') + '</td>' +
          '<td class="sl-via">' + (su ? '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">출처 ↗</a>' : '—') + (l.d ? ' · ' + esc(day(l.d)) : '') + '</td></tr>';
      }).join('');
      return '<h5>' + esc(sq.label || n.label) + ' <span class="slb slb-stmt">연대 단체</span></h5>' +
        '<div class="fg-drow">공동 참여 <b>' + num((sq.links || []).length) + '건</b> — 공동건의·공동성명·공동주최·연대참여(statement-edges.json)</div>' +
        '<table class="fg-tab"><thead><tr><th>유형</th><th>안건</th><th>출처</th></tr></thead><tbody>' + srows2 + '</tbody></table>' +
        '<div class="fg-drow nm">공동 참여는 입장 동일로 단정하지 않습니다(원자료 caveat) · 표본 기준.</div>';
    }
    if (n.type === 'spon') {
      var pq2 = n.q || {};
      var plrows = (pq2.links || []).map(function (l) {
        var su = safeUrl(l.u);
        return '<tr><td><b>' + esc(l.rel || '') + '</b></td><td>' + esc(l.event || '') + '</td><td>' + (l.amount ? num(l.amount) + '원' : '—') + '</td>' +
          '<td class="sl-via">' + (su ? '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">출처 ↗</a>' : '—') + (l.d ? ' · ' + esc(day(l.d)) : '') + '</td></tr>';
      }).join('');
      return '<h5>' + esc(pq2.label || n.label) + ' <span class="slb slb-spon">기업 · 후원·MOU</span></h5>' +
        '<div class="fg-drow">후원·MOU <b>' + num((pq2.links || []).length) + '건</b> — sponsor-edges.json · 상대 유형 ' + esc((pq2.links && pq2.links[0] && pq2.links[0].ctype) || '') + '</div>' +
        '<table class="fg-tab"><thead><tr><th>유형</th><th>사업</th><th>금액</th><th>출처</th></tr></thead><tbody>' + plrows + '</tbody></table>' +
        '<div class="fg-drow nm">후원 기업 입장을 단체 입장으로 단정하지 않습니다 · 금액은 공개분만.</div>';
    }
    return '<h5>' + esc(n.label || '') + '</h5>';
  }

  function orgFgInner(model) {
    return '<div class="fg-toolbar">' +
      '<input class="fg-q" type="search" placeholder="기업·의원·쟁점·인물 검색 (예: 삼성)" aria-label="협회 네트워크 검색" autocomplete="off">' +
      '<div class="fg-btns">' +
      '<button type="button" class="fg-gtoggle active" data-fgtoggle="lateral" aria-pressed="true" title="2차 노드 간 횡단 연결 — 의원↔의원(같은 연구단체·당 위원회·TF·원내외 모임) + 기업↔기업(계열 추정 클러스터). 토글 OFF 면 기존 방사형만">2차 연결(공유 모임·계열) ON</button>' +
      '<button type="button" class="fg-gtoggle active" data-fgtoggle="people" aria-pressed="true" title="people.json — 단체 임원·사무국·전관·협의회 인물 노드(확정 엣지). 토글 OFF 면 인물 층을 숨깁니다">인물(임원) ON</button>' +
      '<button type="button" class="fg-gtoggle active" data-fgtoggle="rel" aria-pressed="true" title="org-hierarchy.json(산하·연계 단체) + statement-edges.json(연대 단체) + sponsor-edges.json(기업·후원·MOU) 확정 엣지. 토글 OFF 면 이 층을 숨깁니다">연계·후원 ON</button>' +
      '<button type="button" data-fgz="in" aria-label="확대">＋</button>' +
      '<button type="button" data-fgz="out" aria-label="축소">－</button>' +
      '<button type="button" data-fgz="fit">맞춤</button>' +
      '<button type="button" data-fglab="hub">라벨 허브만</button>' +
      '<button type="button" data-fglab="all" class="active">라벨 전체</button>' +
      '</div></div>' +
      '<div class="fg-status">그래프를 준비하는 중…</div>' +
      '<div class="fg-stage"><canvas class="fg-canvas" role="img" aria-label="' + esc(model.name) + ' 협회 네트워크 — 기업·의원·쟁점·인물·연계 단체 힘기반 공유노드 그래프"></canvas><div class="fg-tip" hidden></div></div>' +
      '<div class="fg-legend">' +
      '<span><i style="background:#111111"></i>협회·단체(중심)</span>' +
      '<span><i style="background:#D9F870;box-shadow:inset 0 0 0 1px #5F6E12"></i>기업 · 회원사·소속·협의회</span>' +
      '<span><i style="background:#8C7BF7"></i>의원 · 세미나·접점</span>' +
      '<span><i style="background:#06A04B"></i>쟁점 · 입장·건의</span>' +
      '<span><i style="background:#A9A9A2"></i>인물 · 임원·사무국·전관</span>' +
      '<span><i style="background:#4F3DC8"></i>산하·연계 단체</span>' +
      '<span><i style="background:#575752"></i>연대 단체 · 공동건의·성명·주최</span>' +
      '<span><i style="background:#787872"></i>기업 · 후원·MOU(점선)</span>' +
      '<span><i class="dash"></i>점선·할로 = 같은 그룹 계열(명칭 기반 계열 추정)</span>' +
      '<span><i style="background:#06A04B"></i>의원↔의원 · 공유 모임(2차 연결)</span>' +
      '</div>' +
      '<div class="fg-detail" aria-live="polite"></div>';
  }

  function mountOrgGraph(host, model) {
    var state = { filter: 'all', lateral: true, people: true, rel: true };
    var fg = null;
    function shell() {
      var extra = (state.people ? model.psn.length : 0) + (state.rel ? (model.hier.length + model.stmt.length + model.spon.length) : 0);
      var counts = { all: model.cos.length + model.lms.length + model.iss.length + extra, co: model.cos.length, lm: model.lms.length, iss: model.iss.length };
      return '<div class="og-chips sl-chips" role="tablist" aria-label="네트워크 층 필터 — 전체·기업·의원·쟁점">' +
        [['all', '전체'], ['co', '기업'], ['lm', '의원'], ['iss', '쟁점']].map(function (x) {
          return '<button type="button" class="sl-chip og-chip' + (state.filter === x[0] ? ' active' : '') + '" data-ogchip="' + x[0] + '" role="tab" aria-selected="' + (state.filter === x[0] ? 'true' : 'false') + '">' + x[1] + ' <i>' + num(counts[x[0]]) + '</i></button>';
        }).join('') + '</div>' +
        '<div class="fg-wrap">' + orgFgInner(model) + '</div>';
    }
    function mountGraph() {
      if (fg && fg.destroy) fg.destroy();
      host.innerHTML = shell();
      var wrap = host.querySelector('.fg-wrap');
      fg = forceGraph(wrap, function () { return orgGraphData(model, state.filter, { showLateral: state.lateral, showPeople: state.people, showRel: state.rel }); });
      host._fg = fg;
      function wireToggle(key, onTxt, offTxt) {
        var el = host.querySelector('[data-fgtoggle="' + key + '"]');
        if (!el) return;
        el.classList.toggle('active', state[key]);
        el.setAttribute('aria-pressed', state[key] ? 'true' : 'false');
        el.textContent = state[key] ? onTxt : offTxt;
        el.addEventListener('click', function () { state[key] = !state[key]; mountGraph(); setTimeout(function () { if (host._fg) host._fg.resize(); }, 20); });
      }
      wireToggle('lateral', '2차 연결(공유 모임·계열) ON', '2차 연결(공유 모임·계열)');
      wireToggle('people', '인물(임원) ON', '인물(임원)');
      wireToggle('rel', '연계·후원 ON', '연계·후원');
      var chips = host.querySelectorAll('[data-ogchip]');
      for (var i = 0; i < chips.length; i++) chips[i].addEventListener('click', function (e) {
        var f = e.currentTarget.getAttribute('data-ogchip') || 'all';
        if (f === state.filter) return;
        state.filter = f;
        mountGraph();
        setTimeout(function () { if (host._fg) host._fg.resize(); }, 30);
      });
      return fg;
    }
    mountGraph();
    return host._fg;
  }

  function orgTablesHtml(model) {
    var coT = '<h4>회원사·소속 기업 <span class="sl-cnt">' + num(model.cos.length) + '곳 · 근거 ' + num(model.coRows) + '행</span></h4>' +
      (model.cos.length ? '<div class="sl-scroll"><table class="sl-rank"><thead><tr><th>기업</th><th>관계</th><th>근거</th><th>출처 · 날짜</th></tr></thead><tbody>' +
        model.cos.map(function (c) {
          var su = safeUrl(c.u);
          return '<tr><td><b>' + esc(c.label) + '</b>' + (c.group ? ' <span class="fg-grptag">' + esc(c.group.label) + '</span>' : '') + (c.aliases && c.aliases.length ? ' <span class="nm">+' + c.aliases.length + '</span>' : '') + '</td>' +
            '<td>' + esc(c.rels.join(' · ')) + (c.subs.length ? ' <span class="nm">' + esc(c.subs.join(' · ')) + '</span>' : '') + '</td>' +
            '<td class="sl-n">' + num(c.r) + '행</td>' +
            '<td class="sl-via">' + esc(c.usrc || '') + (c.ud ? ' · ' + esc(day(c.ud)) : '') + (su ? ' <a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">↗</a>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>'
        : '<div class="dq-empty">0곳 — 공개 명단 미확인 (공개 기업 포트폴리오 100개 단체에 이 단체가 없습니다. 연결이 없다는 뜻은 아닙니다.)</div>');
    var lmT = '<h4>접점 의원 <span class="sl-cnt">' + num(model.lms.length) + '명 · 단체 접점 ' + num(model.conN) + '행 · 세미나 ' + num(model.semN) + '행</span></h4>' +
      (model.lms.length ? '<div class="sl-scroll"><table class="sl-rank"><thead><tr><th>의원</th><th>정당</th><th>접점</th><th>근거</th></tr></thead><tbody>' +
        model.lms.map(function (q) {
          var all = q.contacts.concat(q.sems);
          var first = all[0] || {};
          var su = safeUrl(first.u);
          var kinds = [];
          q.contacts.forEach(function (ct) { if (ct.ty && kinds.indexOf(ct.ty) < 0) kinds.push(ct.ty); });
          if (q.sems.length) kinds.push('세미나');
          return '<tr><td><button type="button" class="fg-linkbtn" data-net="' + esc(q.name) + '">' + esc(q.name) + '</button></td>' +
            '<td>' + esc(q.party || '') + '</td><td class="sl-n">' + num(q.count) + '회</td>' +
            '<td class="sl-via">' + esc(kinds.join(' · ')) + (first.d ? ' · ' + esc(day(first.d)) : '') + (su ? ' <a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">↗</a>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>'
        : '<div class="dq-empty">0명 — 공개 확인된 접점 의원 없음 (세미나 공동주최 상세·단체 접점 표본 기준)</div>');
    var issT = '<h4>쟁점 · 입장·건의 <span class="sl-cnt">' + num(model.iss.length) + '개 묶음 · ' + num(model.issRows) + '행</span></h4>' +
      (model.iss.length ? '<div class="sl-scroll"><table class="sl-rank"><thead><tr><th>쟁점 묶음</th><th>관련 법안</th><th>입장 분포</th><th>행</th></tr></thead><tbody>' +
        model.iss.map(function (p) {
          return '<tr><td><b>' + esc(p.name) + '</b></td><td>' + esc(p.law || '—') + '</td><td class="sl-via">' + esc(p.stanceStr) + '</td><td class="sl-n">' + num(p.count) + '</td></tr>' +
            '<tr><td colspan="4"><details class="lg-det"><summary>쟁점·건의 ' + num(p.rows.length) + '행 — 원문 문구·입장·출처 URL</summary><ul class="lg-memlist">' +
            p.rows.map(function (r) {
              var su = safeUrl(r.url);
              return '<li><span class="nm">[' + esc(r.stance) + ']</span> ' + esc(r.text) + ' <span class="nm">· ' + esc(r.law || '') + ' · ' + esc(day(r.d)) + '</span>' + (su ? ' <a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">출처 ↗</a>' : '') + '</li>';
            }).join('') + '</ul></details></td></tr>';
        }).join('') + '</tbody></table></div>'
        : '<div class="dq-empty">0개 — 공개 쟁점 원장 없음</div>');
    /* 12-26 통합 층 — 인물(people) · 산하·연계(org-hierarchy) · 연대(statement-edges) · 후원·MOU(sponsor-edges) · 위원회·브리핑 요약(org-directions, 그래프 노드 아님) */
    var psnT = '';
    if (model.psn.length) {
      psnT = '<h4>임원·인물 <span class="sl-cnt">' + num(model.psn.length) + '명 · people.json</span></h4>' +
        '<div class="sl-scroll"><table class="sl-rank"><thead><tr><th>인물</th><th>직위</th><th>구분</th><th>이전 소속</th><th>출처 · 날짜</th></tr></thead><tbody>' +
        model.psn.map(function (q) {
          var r = q.rows[0] || {}; var su = safeUrl(r.u);
          return '<tr><td><b>' + esc(q.name) + '</b></td><td>' + esc(r.role || '') + '</td><td>' + esc(r.kind || '') + '</td><td>' + esc([r.prevOrg, r.prevRole].filter(Boolean).join(' · ')) + '</td>' +
            '<td class="sl-via">' + (su ? '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">' + esc(r.src || '출처') + ' ↗</a>' : esc(r.src || '')) + (r.d ? ' · ' + esc(day(r.d)) : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    var hierT = '';
    if (model.hier.length) {
      hierT = '<h4>산하·연계 단체 <span class="sl-cnt">' + num(model.hier.length) + '곳' + (model.hierMerged ? ' · 회원사 노드와 겹쳐 합친 위계 간선 ' + num(model.hierMerged) + '건 별도' : '') + '</span></h4>' +
        '<div class="sl-scroll"><table class="sl-rank"><thead><tr><th>단체</th><th>관계</th><th>방향</th><th>비고</th><th>근거 · 날짜</th></tr></thead><tbody>' +
        model.hier.map(function (q) {
          var l = q.links[0] || {}; var su = safeUrl(l.u);
          return '<tr><td><b>' + esc(q.label) + '</b>' + (q.count > 1 ? ' <span class="nm">' + num(q.count) + '건</span>' : '') + '</td><td>' + esc(l.rel || '') + '</td><td>' + (l.dir === 'in' ? '상위 단체' : '산하·연계') + '</td>' +
            '<td>' + esc(l.region || '') + (l.note ? ' ' + esc(l.note) : '') + '</td>' +
            '<td class="sl-via">' + (su ? '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">근거 ↗</a>' : '') + (l.d ? ' · ' + esc(day(l.d)) : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    var stmtT = '';
    if (model.stmt.length) {
      stmtT = '<h4>연대 단체 <span class="sl-cnt">' + num(model.stmt.length) + '곳 · 공동건의·성명·주최·연대참여</span></h4>' +
        '<div class="sl-scroll"><table class="sl-rank"><thead><tr><th>단체</th><th>유형</th><th>안건</th><th>출처 · 날짜</th></tr></thead><tbody>' +
        model.stmt.map(function (q) {
          var l = q.links[0] || {}; var su = safeUrl(l.u);
          return '<tr><td><b>' + esc(q.label) + '</b>' + (q.count > 1 ? ' <span class="nm">' + num(q.count) + '건</span>' : '') + '</td><td>' + esc(l.rel || '') + '</td><td>' + esc(l.issue || '') + '</td>' +
            '<td class="sl-via">' + (su ? '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">출처 ↗</a>' : '') + (l.d ? ' · ' + esc(day(l.d)) : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    var sponT = '';
    if (model.spon.length) {
      sponT = '<h4>기업 · 후원·MOU <span class="sl-cnt">' + num(model.spon.length) + '곳 · sponsor-edges.json</span></h4>' +
        '<div class="sl-scroll"><table class="sl-rank"><thead><tr><th>기업</th><th>유형</th><th>사업</th><th>금액</th><th>출처 · 날짜</th></tr></thead><tbody>' +
        model.spon.map(function (q) {
          var l = q.links[0] || {}; var su = safeUrl(l.u);
          return '<tr><td><b>' + esc(q.label) + '</b>' + (q.count > 1 ? ' <span class="nm">' + num(q.count) + '건</span>' : '') + '</td><td>' + esc(l.rel || '') + '</td><td>' + esc(l.event || '') + '</td><td>' + (l.amount ? num(l.amount) + '원' : '—') + '</td>' +
            '<td class="sl-via">' + (su ? '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">출처 ↗</a>' : '') + (l.d ? ' · ' + esc(day(l.d)) : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    var dirT = '';
    if (model.dirCom.length) {
      dirT += '<h4>위원회 <span class="sl-cnt">' + num(model.dirCom.length) + '개 · org-directions.json (그래프 노드 아님)</span></h4>' +
        '<div class="sl-scroll"><table class="sl-rank"><thead><tr><th>위원회</th><th>분야</th><th>위원장</th><th>위원명단</th><th>근거</th></tr></thead><tbody>' +
        model.dirCom.map(function (c) { var su = safeUrl(c.u); return '<tr><td><b>' + esc(c.name) + '</b></td><td>' + esc(c.field) + '</td><td>' + esc(c.chair) + (c.chairOrg ? ' <span class="nm">' + esc(c.chairOrg) + '</span>' : '') + '</td><td>' + esc(c.members) + '</td>' +
          '<td class="sl-via">' + (su ? '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">근거 ↗</a>' : '') + (c.d ? ' · ' + esc(day(c.d)) : '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    }
    if (model.dirBrief.length) {
      dirT += '<h4>주간브리핑 안건 <span class="sl-cnt">' + num(model.dirBrief.length) + '건 · org-directions.json (그래프 노드 아님)</span></h4>' +
        '<div class="sl-scroll"><table class="sl-rank"><thead><tr><th>안건</th><th>입장</th><th>브리핑</th><th>출처 · 날짜</th></tr></thead><tbody>' +
        model.dirBrief.map(function (b) { var su = safeUrl(b.u); return '<tr><td><b>' + esc(b.issue) + '</b></td><td>' + esc(b.stance) + '</td><td>' + esc(b.title) + '</td>' +
          '<td class="sl-via">' + (su ? '<a href="' + esc(su) + '" target="_blank" rel="noopener noreferrer">출처 ↗</a>' : '') + (b.d ? ' · ' + esc(day(b.d)) : '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    }
    return '<div class="og-tables">' + coT + lmT + issT + psnT + hierT + stmtT + sponT + dirT + '</div>';
  }

  function openOrg(name) {
    var drw = drawer();
    if (!drw) return;
    var tok = ++OGTOK;
    if (drw.body && drw.body._ogCleanup) { try { drw.body._ogCleanup(); } catch (e) {} drw.body._ogCleanup = null; }
    drw.open('협회·단체 네트워크 · FORCE GRAPH', name, '공개 확인 데이터로 연결한 협회 네트워크를 불러오는 중…', '<div class="dq-empty">불러오는 중입니다…</div>');
    orgModel(name).then(function (model) {
      if (tok !== OGTOK) return;
      drw.el.querySelector('.drw-eyebrow').textContent = '협회·단체 네트워크 · FORCE GRAPH';
      drw.el.querySelector('h3').textContent = model.name;
      drw.el.querySelector('p').textContent = '기업 ' + num(model.cos.length) + '곳 · 접점 의원 ' + num(model.lms.length) + '명 · 쟁점 ' + num(model.iss.length) + '개 · 임원·인물 ' + num(model.psn.length) + '명 · 연계·연대 단체 ' + num(model.hier.length + model.stmt.length) + '곳 · 후원·MOU ' + num(model.spon.length) + '곳 · 공개 확인 데이터 기준(2026-12-26) · 접촉·소속·공동참여는 입장·동의 아님';
      var hero = '<div class="sl-hero"><div class="sl-hero-t">' + esc(model.name) + ' 힘기반 공유노드 그래프 <span>중심 = 협회·단체 · 회원사·소속 기업 → 접점 의원 → 쟁점(입장·건의) → 임원·인물 · 산하·연계 단체 · 연대 단체 · 후원·MOU 기업 — 같은 기업은 정규화(별칭표 포함)해 노드 1개로 합치고, 계열사는 점선·클러스터(명칭 기반 계열 추정)로 묶습니다. <b>2차 연결(공유 모임·계열)</b>·<b>인물(임원)</b>·<b>연계·후원</b> 토글로 층을 켜고 끌 수 있습니다(기본 ON). 접촉·소속·공동참여는 입장·동의 아님.</span></div>' +
        '<div class="sl-hero-grid">' +
        '<div><b>' + num(model.cos.length) + '</b><span>기업 <small>(근거 ' + num(model.coRows) + '행)</small></span></div>' +
        '<div><b>' + num(model.lms.length) + '</b><span>접점 의원 <small>(단체 접점 ' + num(model.conN) + ' · 세미나 ' + num(model.semN) + ')</small></span></div>' +
        '<div><b>' + num(model.iss.length) + '</b><span>쟁점 <small>(입장·건의 ' + num(model.issRows) + '행)</small></span></div>' +
        '<div><b>' + num(model.psn.length) + '</b><span>임원·인물 <small>(people.json)</small></span></div>' +
        '<div><b>' + num(model.hier.length) + '</b><span>산하·연계 단체 <small>(위계 간선 ' + num(model.hierLinksTotal) + (model.hierMerged ? ' · 회원사 노드와 합침 ' + num(model.hierMerged) : '') + ')</small></span></div>' +
        '<div><b>' + num(model.stmt.length) + '</b><span>연대 단체 <small>(공동건의·성명·주최·연대)</small></span></div>' +
        '<div><b>' + num(model.spon.length) + '</b><span>후원·MOU 기업 <small>(sponsor-edges.json)</small></span></div>' +
        '<div><b>' + num(model.groups.length) + '</b><span>계열 클러스터 <small>(명칭 기반 계열 추정)</small></span></div>' +
        '</div>' +
        '<div class="sl-hero-note">공개 확인 데이터만: 기업 = portfolio.json(상위 100개 단체) · 의원 = seminar-lobby.json · 쟁점 = org-issues.json · 인물 = people.json(487개 단체 1,666명) · 산하·연계 = org-hierarchy.json(647간선) · 연대 = statement-edges.json(46간선) · 후원·MOU = sponsor-edges.json(9건 표본) · 위원회·브리핑 = org-directions.json(아래 표) · 확인 2026-12-26. 명단이 없는 협회는 <b>0곳(공개 명단 미확인)</b>으로 정직 표기합니다. 공동 참여는 입장 동일 아님 · 후원은 입장 아님.</div></div>';
      if (!model.total) {
        drw.setBody(hero + '<div class="dq-empty"><b>0곳(공개 명단 미확인)</b> — 이 협회·단체는 공개 확인된 회원사·소속 기업, 접점 의원, 쟁점 입장, 임원·인물, 산하·연계·연대·후원 기록이 아직 없습니다.<br>공개 수집분이 없다는 뜻이지 연결이 없다는 뜻은 아닙니다. (portfolio.json 100개 단체 · seminar-lobby.json · org-issues.json 100개 단체 · people.json 487개 단체 · org-hierarchy.json · statement-edges.json · sponsor-edges.json 기준)</div>' +
          '<div class="og-tables">' + orgTablesHtml(model) + '</div>');
        return;
      }
      drw.setBody(hero + '<div class="og-host"></div>' + orgTablesHtml(model));
      var host = drw.body.querySelector('.og-host');
      mountOrgGraph(host, model);
      drw.body._ogCleanup = function () { if (host._fg && host._fg.destroy) host._fg.destroy(); };
      setTimeout(function () { if (host._fg) host._fg.resize(); }, 260);
    }).catch(function (e) {
      if (tok !== OGTOK) return;
      drw.setBody('<div class="dq-empty">불러오기 실패: ' + esc(e && e.message || e) + '</div>');
    });
  }

  /* 단체 프로파일 상세 뷰(#org/...)에 마운트 — 협회 페이지를 열면 네트워크가 기본으로 뜬다 */
  function mountProfile(root) {
    if (!root) return;
    var host = root.querySelector('[data-orgnet-mount]');
    if (!host) return;
    var name = host.getAttribute('data-orgnet-name') || '';
    if (!name) { var h = root.querySelector('.pf-head h2'); name = h ? String(h.textContent || '').trim() : ''; }
    if (!name) return;
    host.innerHTML = '<div class="og-loading">네트워크 분석을 불러오는 중…</div>';
    orgModel(name).then(function (model) {
      if (!document.body.contains(host)) return;
      if (!model.total) {
        host.innerHTML = '<div class="og-empty"><b>0곳(공개 명단 미확인)</b> — 공개 확인된 회원사·소속 기업, 접점 의원, 쟁점 입장, 임원·인물, 산하·연계·연대·후원 기록이 이 단체에는 아직 없습니다. 공개 수집분이 없다는 뜻이지 연결이 없다는 뜻은 아닙니다. <span class="nm">(portfolio.json 100개 단체 · seminar-lobby.json · org-issues.json 100개 단체 · people.json 487개 단체 · org-hierarchy.json · statement-edges.json · sponsor-edges.json · 확인 2026-12-26)</span></div>';
        return;
      }
      var ogName = esc(model.name);
      function ogNum(key, n) { return '<button type="button" class="og-num metric-num" data-metric="' + key + '" data-org="' + ogName + '" data-value="' + num(n) + '" title="지표 설명 보기">' + num(n) + '</button>'; }
      host.innerHTML = '<div class="og-sum">' +
        '<span>' + ogNum('org.co', model.cos.length) + ' 기업</span><span>' + ogNum('org.lm', model.lms.length) + ' 접점 의원</span><span>' + ogNum('org.iss', model.iss.length) + ' 쟁점</span><span>' + ogNum('org.psn', model.psn.length) + ' 인물</span><span>' + ogNum('org.rel', model.hier.length + model.stmt.length) + ' 연계·연대 단체</span>' + (model.spon.length ? '<span>' + ogNum('org.spon', model.spon.length) + ' 후원·MOU</span>' : '') + '<span>' + ogNum('org.groups', model.groups.length) + ' 계열 클러스터(추정)</span>' +
        '<button type="button" class="og-openbtn" data-orgnet="' + esc(model.name) + '">드로어로 크게 보기 ↗</button></div>' +
        '<div class="og-mount"></div>';
      var mh = host.querySelector('.og-mount');
      mountOrgGraph(mh, model);
    }).catch(function (e) {
      if (!document.body.contains(host)) return;
      host.innerHTML = '<div class="og-empty">네트워크를 불러오지 못했습니다. (' + esc(e && e.message || e) + ')</div>';
    });
  }

  document.addEventListener('click', function (e) {
    var ob = e.target.closest && e.target.closest('[data-orgnet]');
    if (ob) { e.preventDefault(); openOrg(ob.getAttribute('data-orgnet')); return; }
    var b = e.target.closest && e.target.closest('[data-net]');
    if (!b) return;
    e.preventDefault();
    open(b.getAttribute('data-net'));
  });

  /* #86 규칙 정본 미리 로드 — 그래프를 열기 전에도 normCompany/canonicalKey 가 같은 규칙을 쓴다 */
  try { get('entity-aliases').then(setEntityAliases).catch(function () {}); } catch (e) {}

  window.PANSE_ORGNET = { open: openOrg, mountProfile: mountProfile, model: orgModel, graphData: orgGraphData };
  window.PANSE_NETWORK = { open: open, openOrg: openOrg, _norm: { corp: normCorp, org: normOrgKey, group: groupOf, company: normCompany, canonical: canonicalKey } };
})();
