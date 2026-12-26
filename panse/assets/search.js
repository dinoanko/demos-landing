/* ==========================================================================
   판세 통합 검색 (⌘K / Ctrl+K / /) — 전수 지연 색인 + 초성 + 관련도 랭킹
   2026-12-26 텔레그램 Pansé #100 "검색 기능 제대로 넣어줘"
   대상(실제 보유 전수 · 지연 로딩 후 메모리 캐시):
     단체 orgs.json 9,809곳(별칭 aka·괄호 약칭·대표 약칭 사전·분류·지역·대표·도메인)
     의원 internal.lawmakers 301명(정당·상임위·지역구·선수)
     기업 portfolio.json 4,377 + org-company-branches.json(회원사·지부) — entity-aliases.json 정규화(중복 0)
     인물 people.json 1,666행(이름 기준 1,571명 · 직함·소속 단체·전 이력)
     의안 bills.json · 쟁점 org-issues.parents · 뉴스 news.json (경량 필드)
   클릭 이동:
     단체 → #org/<oid|이름> 프로파일 · 의원 → 의원 연결망 드로어(PANSE_NETWORK.open) (+ 프로필 #lawmaker/<id>)
     기업 → #company/<이름> · 인물 → 소속 단체 #org/<oid|이름> (+ 인물 프로필 #person/<이름>)
     의안 → #bill/<id> · 쟁점 → #issue/<id> · 뉴스 → #event/<id> (+ 원문 링크)
   ========================================================================== */
(function () {
  'use strict';

  var V = window.PANSE_V || '';
  var FILES = ['orgs', 'internal', 'portfolio', 'org-company-branches', 'people', 'bills', 'org-issues', 'news', 'entity-aliases'];

  /* ------------------------------------------------------------ 공통 정규화 */
  var CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  var CHO_SET = {};
  for (var ci = 0; ci < CHO.length; ci++) CHO_SET[CHO[ci]] = 1;

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function nfc(s) { s = String(s == null ? '' : s); return s.normalize ? s.normalize('NFC') : s; }

  /* 공백·(주)/주식회사/괄호/기호 무시 정규화 — 초성·부분일치 공통 키 */
  function norm(s) {
    s = nfc(s);
    s = s.replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ');
    s = s.replace(/㈜|㈲|주식회사|유한회사|유한책임회사|사단법인|재단법인|합자회사|합명회사/g, '');
    s = s.replace(/[\s\u00B7\u318D\u2027.\-_/,·:;'"`~!?@#$%^&*+=|\\<>]/g, '');
    return s.toLowerCase();
  }

  /* 한글 초성 — ㄱㄴㄱ → 김남근, ㅇㄱㅎ → 인기협 */
  function choOf(s) {
    s = nfc(s).replace(/㈜|㈲|주식회사|유한회사|유한책임회사|합자회사|합명회사|사단법인|재단법인/g, '');
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i), c = s.charCodeAt(i);
      if (c >= 0xAC00 && c <= 0xD7A3) out += CHO[Math.floor((c - 0xAC00) / 588)];
      else if (CHO_SET[ch]) out += ch;
      else if (/[0-9A-Za-z]/.test(ch)) out += ch.toLowerCase();
    }
    return out;
  }
  function isChoso(q) {
    q = String(q || '').replace(/\s+/g, '');
    if (!q) return false;
    for (var i = 0; i < q.length; i++) if (!CHO_SET[q.charAt(i)]) return false;
    return true;
  }

  /* ------------------------------------------- #86 엔티티 정규화 정본 미러(network.js 와 같은 규칙) */
  var DEF_STRIP = ['㈜', '㈲', '주식회사', '유한회사', '유한책임회사', '합자회사', '합명회사', '사단법인', '재단법인'];
  var DEF_LATIN_RE = '\\b(inc\\.?|corp\\.?|co\\.?,?\\s*ltd\\.?|ltd\\.?|llc|limited)\\b';
  var DEF_DROPS = ['코리아', '서비시스', 'korea'];
  var DEF_EQ = [['생명보험', '생명']];

  function makeAlias(doc) {
    doc = doc || {};
    var strip = doc.strip_tokens || DEF_STRIP;
    var latinRe = doc.latin_corp_re || DEF_LATIN_RE;
    var drops = doc.drop_suffixes || DEF_DROPS;
    var eqs = doc.equivalences || DEF_EQ;
    var koe = doc.ko_en || {};
    var koeKeys = Object.keys(koe).sort(function (a, b) { return b.length - a.length; });
    var map = {}, display = {};

    function rawKey(s) {
      s = String(s == null ? '' : s).trim();
      s = s.replace(/\([^)]*\)/g, '').replace(/\[[^\]]*\]/g, '');
      for (var i = 0; i < strip.length; i++) s = s.split(strip[i]).join('');
      try { s = s.replace(new RegExp(latinRe, 'gi'), ''); } catch (e) { /* noop */ }
      s = s.replace(/[\s\u00B7\u318D\u2027.\-_/,·]/g, '');
      s = s.toLowerCase();
      for (var k = 0; k < koeKeys.length; k++) {
        if (s.indexOf(koeKeys[k]) === 0) { s = String(koe[koeKeys[k]]).toLowerCase() + s.slice(koeKeys[k].length); break; }
      }
      for (var g = 0; g < 5; g++) {
        var ch = false;
        for (var d = 0; d < drops.length; d++) {
          var dd = drops[d];
          if (s.length > dd.length + 1 && s.slice(-dd.length) === dd) { s = s.slice(0, -dd.length); ch = true; }
        }
        if (!ch) break;
      }
      for (var q = 0; q < eqs.length; q++) {
        var from = eqs[q][0], to = eqs[q][1];
        if (s.length > from.length && s.slice(-from.length) === from) s = s.slice(0, -from.length) + to;
      }
      return s;
    }

    var groups = doc.alias_groups || [];
    for (var gi = 0; gi < groups.length; gi++) {
      var g = groups[gi], ck = rawKey(g.canonical);
      map[ck] = ck; display[ck] = g.canonical;
      var ms = g.members || [];
      for (var mi = 0; mi < ms.length; mi++) map[rawKey(ms[mi])] = ck;
    }
    return {
      rawKey: rawKey,
      canon: function (s) { var k = rawKey(s); return map[k] || k; },
      display: display
    };
  }

  /* ------------------------------------------------------------ 단체 약칭 사전
     언론·업계에서 통용되는 약칭을 단체 정식명에 잇는다. 대상명이 orgs.json 에 없으면 무시된다. */
  var ORG_ABBR = {
    '인기협': '한국인터넷기업협회',
    '대한상의': '대한상공회의소',
    '한경협': '한국경제인협회',
    '전경련': '한국경제인협회',
    '경총': '한국경영자총협회',
    '중기중앙회': '중소기업중앙회',
    '금투협': '한국금융투자협회',
    '은행연합회': '전국은행연합회',
    '생보협회': '생명보험협회',
    '손보협회': '손해보험협회',
    '의협': '대한의사협회',
    '변협': '대한변호사협회',
    '중견련': '한국중견기업연합회',
    '무협': '한국무역협회',
    '한노총': '한국노동조합총연맹',
    'KITA': '한국무역협회',
    'KBIZ': '중소기업중앙회',
    'KEA': '한국전자정보통신산업진흥회'
  };

  /* ------------------------------------------------------------ 색인 (지연 로딩 · 1회) */
  var IDX = null, LOADING = null, LOADED = 0, LOAD_ERR = null;

  function fetchJson(name) {
    return fetch('data/' + name + '.json' + (V ? '?v=' + V : ''), { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(name + ' HTTP ' + r.status);
      return r.json();
    });
  }

  function addKeys(item, primary, aliases, secondary) {
    var keys = [], seen = {};
    function push(s, w, isAlias, withCho) {
      var ns = norm(s);
      if (!ns || seen[ns]) return;
      seen[ns] = 1;
      var k = { s: ns, w: w };
      if (isAlias) k.a = 1;
      if (withCho) { var c = choOf(s); if (c) k.c = c; }
      keys.push(k);
    }
    push(primary, 1000, false, true);
    (aliases || []).forEach(function (a) { push(a, 880, true, true); });
    (secondary || []).forEach(function (a) { push(a, 480, false, false); });
    item.keys = keys;
    item.all = keys.map(function (k) { return k.s; }).join(' ');
    return item;
  }

  function buildIndex(res) {
    var orgsD = res[0] || {}, internal = res[1] || {}, portfolio = res[2] || {}, branches = res[3] || {};
    var people = res[4] || {}, billsD = res[5] || {}, oi = res[6] || {}, newsD = res[7] || {}, aliasDoc = res[8] || {};
    var AL = makeAlias(aliasDoc);
    var orgs = orgsD.orgs || [];
    var orgByName = {};
    orgs.forEach(function (o) { orgByName[o.name] = o; });

    var abbrByOrg = {};
    Object.keys(ORG_ABBR).forEach(function (ab) {
      var target = ORG_ABBR[ab];
      if (orgByName[target]) (abbrByOrg[target] = abbrByOrg[target] || []).push(ab);
    });

    var items = [];
    var uid = 0;

    function orgRoute(name) {
      var o = orgByName[name];
      return o ? 'org/' + encodeURIComponent(o.oid || o.name) : '';
    }

    /* ① 단체·협회 9,809곳 */
    orgs.forEach(function (o) {
      var aliases = [];
      if (o.aka) aliases.push(o.aka);
      (abbrByOrg[o.name] || []).forEach(function (a) { aliases.push(a); });
      var pm = String(o.name).match(/\(([^)]+)\)/g) || [];
      pm.forEach(function (x) {
        var c = x.slice(1, -1).trim().replace(/^舊\s*/, '').replace(/^구\s*/, '');
        if (c.length >= 2 && c !== '사' && c !== '재') aliases.push(c);
      });
      var subParts = [];
      if (o.cluster) subParts.push(o.cluster);
      if (o.region) subParts.push(o.region);
      if (o.rep) subParts.push('대표 ' + o.rep);
      subParts.push(o.oid ? '심층 프로파일' : '등록부');
      if (o.verif && o.verif !== '미확인') subParts.push(o.verif);
      var item = {
        id: uid++, kind: 'org', cat: 'org', title: o.name, sub: subParts.join(' · '),
        route: 'org/' + encodeURIComponent(o.oid || o.name),
        boost: (o.rank && o.rank <= 100) ? 45 : (o.oid ? 15 : 0)
      };
      addKeys(item, o.name, aliases, [o.cluster, o.region, o.rep, o.website, o.desc, o.pageTitle]);
      items.push(item);
    });

    /* ② 의원 301명 (22대 현역 — internal.lawmakers) */
    (internal.lawmakers || []).forEach(function (m) {
      var sub = [m.party, m.committee, m.district, m.terms].filter(Boolean).join(' · ');
      var item = {
        id: uid++, kind: 'lawmaker', cat: 'lawmaker', title: m.name, name: m.name, sub: sub,
        route: 'lawmaker/' + encodeURIComponent(m.id),
        alt: { label: '프로필', route: 'lawmaker/' + encodeURIComponent(m.id) },
        action: 'network', boost: 30
      };
      addKeys(item, m.name, [], [m.party, m.committee, m.district, m.terms]);
      items.push(item);
    });

    /* ③ 기업 — portfolio + org-company-branches → entity-aliases 정규화로 중복 0 */
    var orgNames = portfolio.orgNames || [];
    var portSet = {};
    var compMap = {};
    function crec(ck) { return compMap[ck] || (compMap[ck] = { ck: ck, variants: {}, vfreq: {}, orgs: {}, ev: 0 }); }

    (portfolio.companies || []).forEach(function (c) {
      if (!c || !c.n) return;
      var ck = AL.canon(c.n) || ('raw:' + c.n);
      var rec = crec(ck);
      rec.variants[c.n] = 1;
      rec.vfreq[c.n] = (rec.vfreq[c.n] || 0) + 1;
      portSet[c.n] = 1;
      var rows = c.o || [];
      for (var r = 0; r < rows.length; r++) {
        var on = orgNames[rows[r][0]];
        if (on) rec.orgs[on] = (rec.orgs[on] || 0) + 1;
        rec.ev++;
      }
    });
    var BO = branches.orgs || {};
    Object.keys(BO).forEach(function (on) {
      var b = BO[on] || {};
      (b.top || []).concat(b.rest || []).forEach(function (it) {
        if (!it || !it.n) return;
        var ck = AL.canon(it.n) || ('raw:' + it.n);
        var rec = crec(ck);
        if (!rec.variants[it.n]) rec.variants[it.n] = 1;
        rec.orgs[on] = (rec.orgs[on] || 0) + 1;
      });
    });

    Object.keys(compMap).forEach(function (ck) {
      var rec = compMap[ck];
      var variants = Object.keys(rec.variants);
      var clean = variants.filter(function (v) { return !/[()㈜]|주식회사|유한회사/.test(v); });
      var pool = (clean.length ? clean : variants).slice().sort(function (a, b) {
        if (a.length !== b.length) return a.length - b.length;
        var fa = rec.vfreq[a] || 0, fb = rec.vfreq[b] || 0;
        if (fb !== fa) return fb - fa;
        return a.localeCompare(b);
      });
      var disp = AL.display[ck] || pool[0] || variants[0];
      var pkey = portSet[disp] ? disp : null;
      if (!pkey) { for (var pi = 0; pi < pool.length; pi++) if (portSet[pool[pi]]) { pkey = pool[pi]; break; } }
      if (!pkey) { for (var pj = 0; pj < variants.length; pj++) if (portSet[variants[pj]]) { pkey = variants[pj]; break; } }

      var orgList = Object.keys(rec.orgs).sort(function (a, b) { return (rec.orgs[b] || 0) - (rec.orgs[a] || 0); });
      var subParts = [];
      if (orgList.length) subParts.push('연결 단체 ' + orgList.length + '곳 — ' + orgList.slice(0, 2).join(', ') + (orgList.length > 2 ? ' 외' : ''));
      else subParts.push('연결 단체 미확인');
      if (rec.ev) subParts.push('관계 근거 ' + fmt(rec.ev) + '행');
      var shownVars = variants.filter(function (v) { return v !== disp; });
      if (shownVars.length) subParts.push('별칭 ' + shownVars.slice(0, 3).join(' · '));

      var extra = [];
      variants.forEach(function (v) { var rk = AL.rawKey(v); if (rk && rk !== norm(v)) extra.push(rk); });

      var item = {
        id: uid++, kind: 'company', cat: 'company', title: disp, sub: subParts.join(' · '),
        route: pkey ? 'company/' + encodeURIComponent(pkey) : 'company/' + encodeURIComponent(disp),
        boost: 12 + Math.min(24, orgList.length * 3)
      };
      addKeys(item, disp, variants.concat(extra), []);
      items.push(item);
    });

    /* ④ 인물·임원 — people.json 1,666행 (이름 기준 묶음) */
    var pMap = {};
    var peopleRows = 0;
    (people.people || []).forEach(function (p) {
      if (!p || !p[1]) return;
      peopleRows++;
      var r = pMap[p[1]] || (pMap[p[1]] = { name: p[1], roles: [] });
      r.roles.push({ org: p[0], title: p[2] || '', kind: p[3] || '', prev: [p[4], p[5]].filter(Boolean).join(' ') });
    });
    Object.keys(pMap).forEach(function (nm) {
      var r = pMap[nm];
      var first = r.roles[0];
      var sub = (first.org || '') + (first.title ? ' ' + first.title : '');
      if (r.roles.length > 1) sub += ' 외 ' + (r.roles.length - 1) + '개 직위';
      if (first.prev) sub += ' · 전 ' + first.prev;
      var oroute = orgRoute(first.org);
      var item = {
        id: uid++, kind: 'person', cat: 'person', title: nm, name: nm, sub: sub,
        route: oroute || ('person/' + encodeURIComponent(nm)),
        alt: { label: '인물 프로필', route: 'person/' + encodeURIComponent(nm) },
        boost: 15
      };
      var sec = [];
      r.roles.forEach(function (ro) { sec.push(ro.org, ro.title, ro.prev); });
      addKeys(item, nm, [], sec);
      items.push(item);
    });

    /* ⑤ 의안 3,558 */
    (billsD.bills || []).forEach(function (b) {
      if (!b || !b.title) return;
      var sub = [b.no, b.proposer ? '발의 ' + b.proposer : '', b.committee, b.stage, b.date ? String(b.date).slice(0, 10) : ''].filter(Boolean).join(' · ');
      var item = {
        id: uid++, kind: 'bill', cat: 'billissue', title: b.title, sub: sub,
        route: 'bill/' + encodeURIComponent(b.id), ext: b.url || '',
        boost: (b.date && String(b.date).slice(0, 4) === '2026') ? 10 : 4
      };
      addKeys(item, b.title, [], [b.no, b.proposer, b.committee, b.stage].concat(b.issues || [], b.tags || [], [b.id]));
      items.push(item);
    });

    /* ⑥ 쟁점 — org-issues.parents 373 */
    (oi.parents || []).forEach(function (p) {
      if (!p || !p.name) return;
      var sub = [p.law ? '법률 ' + p.law : '', p.orgN ? '단체 ' + fmt(p.orgN) + '곳' : '', p.evN ? '근거 ' + fmt(p.evN) + '행' : ''].filter(Boolean).join(' · ');
      var item = { id: uid++, kind: 'issue', cat: 'billissue', title: p.name, sub: sub, route: 'issue/' + encodeURIComponent(p.id), boost: 28 };
      addKeys(item, p.name, [], [p.law, p.id]);
      items.push(item);
    });

    /* ⑦ 뉴스 3,504 */
    (newsD.articles || []).forEach(function (a) {
      if (!a || !a.t) return;
      var date = a.ts ? String(a.ts).slice(0, 10) : '';
      var sub = [a.o, a.e, (a.iss || []).join(' · '), date].filter(Boolean).join(' · ');
      var te = (a.te || []).map(function (t) { return t && t[0]; }).filter(Boolean);
      var item = {
        id: uid++, kind: 'news', cat: 'news', title: a.t, sub: sub,
        route: 'event/' + encodeURIComponent(a.id), ext: a.url || '',
        boost: Math.min(15, Number(a.sc || 0)) + (date >= '2026-12' ? 8 : (date >= '2026' ? 3 : 0))
      };
      addKeys(item, a.t, [], [a.o, a.e].concat(a.iss || [], a.ent || [], a.co || [], te));
      items.push(item);
    });

    var stats = { org: 0, lawmaker: 0, company: 0, person: 0, bill: 0, issue: 0, news: 0, total: items.length };
    for (var i = 0; i < items.length; i++) stats[items[i].kind]++;
    stats.peopleRows = peopleRows;
    stats.cat = {
      all: stats.total, org: stats.org, lawmaker: stats.lawmaker, company: stats.company, person: stats.person,
      billissue: stats.bill + stats.issue, news: stats.news
    };
    return { items: items, stats: stats };
  }

  function ensureIndex() {
    if (IDX) return Promise.resolve(IDX);
    if (LOADING) return LOADING;
    LOAD_ERR = null;
    LOADING = Promise.all(FILES.map(function (name) {
      var p = name === 'entity-aliases' ? fetchJson(name).catch(function () { return null; }) : fetchJson(name);
      return p.then(function (d) { LOADED++; if (ST.open && !IDX) updateLoading(); return d; });
    })).then(function (res) {
      IDX = buildIndex(res);
      if (ST.open) onIndexReady();
      return IDX;
    }).catch(function (err) {
      LOAD_ERR = err || new Error('index load failed');
      LOADING = null;
      if (ST.open) renderError();
      throw err;
    });
    return LOADING;
  }

  /* ------------------------------------------------------------ 매칭·랭킹 */
  function scoreItem(it, q, qCho, toks) {
    var best = 0, keys = it.keys;
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i], s = k.s, sc = 0;
      if (s === q) sc = k.w + (k.w >= 800 ? 400 : 140);
      else {
        var p = s.indexOf(q);
        if (p === 0) sc = k.w + (k.w >= 800 ? 110 : 60) - Math.min(k.w >= 800 ? 100 : 60, (s.length - q.length) * 3);
        else if (p > 0) sc = k.w - Math.min(k.w >= 800 ? 360 : 240, 140 + p * 2 + (s.length - q.length) * 2);
      }
      if (sc > best) best = sc;
      if (qCho && k.c) {
        var cs = 0;
        if (k.c === qCho) cs = k.a ? 640 : 600;
        else if (k.c.indexOf(qCho) === 0) cs = k.a ? 540 : 500;
        if (cs > best) best = cs;
      }
    }
    if (!best && toks && toks.length > 1) {
      var all = it.all, ok = true;
      for (var t = 0; t < toks.length; t++) if (all.indexOf(toks[t]) < 0) { ok = false; break; }
      if (ok) best = 320;
    }
    if (!best) return 0;
    return best + (it.boost || 0);
  }

  /* ------------------------------------------------------------ 상태 */
  var ST = { open: false, q: '', cat: 'all', page: 1, pageSize: 30, active: -1, shown: [], groups: null, elapsed: 0, lastFocus: null };
  var CATS = [['all', '전체'], ['org', '단체'], ['lawmaker', '의원'], ['company', '기업'], ['person', '인물'], ['billissue', '의안·쟁점'], ['news', '뉴스']];
  var BADGE = {
    org: ['단체', 'gs-b-org'], lawmaker: ['의원', 'gs-b-lm'], company: ['기업', 'gs-b-co'],
    person: ['인물', 'gs-b-pe'], bill: ['의안', 'gs-b-bill'], issue: ['쟁점', 'gs-b-iss'], news: ['뉴스', 'gs-b-news']
  };
  var RECENT_KEY = 'panse_search_recent_v1';
  var modal = null, overlay = null, input = null, chipsEl = null, resultsEl = null, footMeta = null, closeBtn = null, trig = null;

  /* ------------------------------------------------------------ 최근 검색 (localStorage) */
  function getRecent() {
    try { var a = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(a) ? a.slice(0, 8) : []; } catch (e) { return []; }
  }
  function setRecent(a) { try { localStorage.setItem(RECENT_KEY, JSON.stringify((a || []).slice(0, 8))); } catch (e) { /* private mode */ } }
  function addRecent(q) {
    q = String(q || '').trim();
    if (!q) return;
    var a = getRecent().filter(function (x) { return x !== q; });
    a.unshift(q);
    setRecent(a);
  }

  /* ------------------------------------------------------------ 모달 (지연 생성) */
  function buildModal() {
    overlay = document.createElement('div');
    overlay.className = 'gs-overlay';
    overlay.id = 'gsearch-modal';
    overlay.hidden = true;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', '판세 통합 검색');
    overlay.innerHTML =
      '<div class="gs-panel" role="document">' +
        '<div class="gs-head">' +
          '<svg class="gs-ico" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.6" cy="8.6" r="5.4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12.8 12.8L17 17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>' +
          '<input id="gsearch-input" class="gs-input" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" placeholder="단체 · 의원 · 기업 · 인물 · 의안 · 쟁점 · 뉴스 통합 검색 — 초성(ㄱㄴㄱ) OK" aria-label="판세 통합 검색" aria-controls="gsearch-results" aria-autocomplete="list" role="combobox" aria-expanded="true">' +
          '<button type="button" class="gs-close" id="gsearch-close" aria-label="검색 닫기"><span class="gs-close-txt">닫기</span><kbd>Esc</kbd></button>' +
        '</div>' +
        '<div class="gs-chips" id="gsearch-chips" role="tablist" aria-label="검색 범주 필터"></div>' +
        '<div class="gs-body" id="gsearch-body">' +
          '<div class="gs-results" id="gsearch-results" role="listbox" aria-label="검색 결과"></div>' +
        '</div>' +
        '<div class="gs-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> 이동</span><span><kbd>Enter</kbd> 열기</span><span><kbd>Esc</kbd> 닫기</span><span class="gs-foot-r" id="gsearch-foot-meta"></span></div>' +
      '</div>';
    document.body.appendChild(overlay);
    modal = overlay;

    input = overlay.querySelector('#gsearch-input');
    chipsEl = overlay.querySelector('#gsearch-chips');
    resultsEl = overlay.querySelector('#gsearch-results');
    footMeta = overlay.querySelector('#gsearch-foot-meta');
    closeBtn = overlay.querySelector('#gsearch-close');

    input.addEventListener('input', function () {
      ST.page = 1;
      runSearch();
    });
    input.addEventListener('search', function () { runSearch(); });

    closeBtn.addEventListener('click', function () { close(); });
    overlay.addEventListener('mousedown', function (e) { if (e.target === overlay) close(); });

    chipsEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-gs-cat]') : null;
      if (!b) return;
      setCat(b.getAttribute('data-gs-cat'));
      try { input.focus(); } catch (err) { /* noop */ }
    });

    resultsEl.addEventListener('mouseover', function (e) {
      var item = e.target.closest ? e.target.closest('.gs-item') : null;
      if (!item) return;
      var i = Number(item.getAttribute('data-gs-i'));
      if (i !== ST.active) { ST.active = i; applyActive(false); }
    });

    resultsEl.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target : (e.target && e.target.parentElement);
      if (!t) return;
      var ext = t.closest('[data-gs-ext]');
      if (ext) { addRecent(ST.q); close(true); return; }
      var alt = t.closest('[data-gs-alt]');
      if (alt) { e.preventDefault(); addRecent(ST.q); var r = alt.getAttribute('data-gs-alt'); close(true); goHash(r); return; }
      var more = t.closest('[data-gs-more]');
      if (more) { ST.page++; renderResults(true); return; }
      var item = t.closest('.gs-item');
      if (item) { var i = Number(item.getAttribute('data-gs-i')); openItem(ST.shown[i]); return; }
      var rec = t.closest('[data-gs-recent]');
      if (rec) { input.value = rec.getAttribute('data-gs-recent'); input.focus(); runSearch(); return; }
      var recd = t.closest('[data-gs-recent-del]');
      if (recd) { var qd = recd.getAttribute('data-gs-recent-del'); setRecent(getRecent().filter(function (x) { return x !== qd; })); renderHome(); return; }
      if (t.closest('[data-gs-recent-clear]')) { setRecent([]); renderHome(); return; }
      var ex = t.closest('[data-gs-ex]');
      if (ex) { input.value = ex.getAttribute('data-gs-ex'); input.focus(); runSearch(); return; }
      if (t.closest('[data-gs-retry]')) {
        LOADING = null; LOAD_ERR = null; LOADED = 0;
        updateLoading();
        ensureIndex().catch(function () {});
      }
    });
  }

  /* ------------------------------------------------------------ 열기/닫기 */
  function open(prefill) {
    if (!modal) buildModal();
    if (!ST.open) ST.lastFocus = document.activeElement;
    ST.open = true;
    overlay.hidden = false;
    document.documentElement.classList.add('gs-lock');
    document.body.classList.add('gs-lock');
    if (prefill != null) input.value = prefill; else input.value = '';
    ST.q = String(input.value || '').trim();
    ST.cat = 'all';
    try { input.focus(); input.select(); } catch (e) { /* noop */ }
    if (IDX) onIndexReady();
    else {
      updateLoading();
      ensureIndex().catch(function () {});
    }
  }

  function close(refocus) {
    if (!ST.open) return;
    ST.open = false;
    overlay.hidden = true;
    document.documentElement.classList.remove('gs-lock');
    document.body.classList.remove('gs-lock');
    if (refocus !== true) {
      try { if (ST.lastFocus && ST.lastFocus.focus) ST.lastFocus.focus(); } catch (e) { /* noop */ }
    }
  }

  function onIndexReady() {
    if (!IDX) return;
    if (input.value.trim()) runSearch();
    else { renderChips(null); renderHome(); }
  }

  /* ------------------------------------------------------------ 칩 */
  function catCountsOf(groups) {
    return { all: groups.all.length, org: groups.org.length, lawmaker: groups.lawmaker.length, company: groups.company.length, person: groups.person.length, billissue: groups.billissue.length, news: groups.news.length };
  }
  function renderChips(counts) {
    var c = counts || (IDX ? IDX.stats.cat : null);
    chipsEl.innerHTML = CATS.map(function (x) {
      var n = c ? c[x[0]] : null;
      var on = ST.cat === x[0];
      return '<button type="button" role="tab" class="gs-chip' + (on ? ' is-on' : '') + '" data-gs-cat="' + x[0] + '" aria-selected="' + (on ? 'true' : 'false') + '">' + x[1] +
        (n == null ? '' : ' <b>' + fmt(n) + '</b>') + '</button>';
    }).join('');
  }
  function setCat(cat) {
    if (!cat) return;
    ST.cat = cat;
    ST.page = 1;
    if (!ST.groups) { renderChips(null); return; }
    renderChips(catCountsOf(ST.groups));
    renderResults(false);
  }

  /* ------------------------------------------------------------ 검색 실행 */
  function runSearch() {
    if (!IDX) { updateLoading(); return; }
    var qRaw = String(input.value || '').trim();
    ST.q = qRaw;
    if (!qRaw) {
      ST.groups = null; ST.shown = []; ST.active = -1; ST.elapsed = 0;
      renderChips(null); renderHome(); return;
    }
    var t0 = (window.performance && performance.now) ? performance.now() : Date.now();
    var q = norm(qRaw);
    var qCho = isChoso(qRaw) ? choOf(qRaw) : '';
    var toks = qRaw.split(/\s+/).map(norm).filter(Boolean);
    var groups = { all: [], org: [], lawmaker: [], company: [], person: [], billissue: [], news: [] };
    var items = IDX.items;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var sc = scoreItem(it, q, qCho, toks);
      if (sc > 0) { it._sc = sc; groups.all.push(it); groups[it.cat].push(it); }
    }
    var byScore = function (a, b) { return (b._sc - a._sc) || (a.id - b.id); };
    groups.all.sort(byScore); groups.org.sort(byScore); groups.lawmaker.sort(byScore); groups.company.sort(byScore);
    groups.person.sort(byScore); groups.billissue.sort(byScore); groups.news.sort(byScore);
    ST.groups = groups;
    ST.page = 1;
    ST.elapsed = Math.max(0, ((window.performance && performance.now) ? performance.now() : Date.now()) - t0);
    renderChips(catCountsOf(groups));
    renderResults(false);
  }

  function currentList() {
    if (!ST.groups) return [];
    return ST.cat === 'all' ? ST.groups.all : (ST.groups[ST.cat] || []);
  }

  function itemHtml(it, i) {
    var b = BADGE[it.kind] || [it.kind, 'gs-b-org'];
    var side = '';
    if (it.alt) side += '<button type="button" class="gs-alt" data-gs-alt="' + esc(it.alt.route) + '" tabindex="-1">' + esc(it.alt.label) + ' →</button>';
    if (it.ext) side += '<a class="gs-ext" data-gs-ext="1" href="' + esc(it.ext) + '" target="_blank" rel="noopener noreferrer" tabindex="-1">원문 ↗</a>';
    if (it.kind === 'lawmaker') side += '<span class="gs-alt-hint">의원 연결망</span>';
    return '<div class="gs-item" role="option" data-gs-i="' + i + '" aria-selected="false">' +
      '<span class="gs-badge ' + b[1] + '">' + b[0] + '</span>' +
      '<span class="gs-main"><span class="gs-title">' + esc(it.title) + '</span>' +
      (it.sub ? '<span class="gs-sub">' + esc(it.sub) + '</span>' : '') + '</span>' +
      (side ? '<span class="gs-side">' + side + '</span>' : '') + '</div>';
  }

  function renderResults(keepActive) {
    var list = currentList();
    var n = Math.min(list.length, ST.page * ST.pageSize);
    ST.shown = list.slice(0, n);
    if (!list.length) {
      resultsEl.innerHTML = '<div class="gs-empty"><b>‘' + esc(ST.q) + '’ 검색 결과가 없습니다.</b><span>단체명 · 의원명 · 기업명 · 인물 · 의안 · 쟁점 · 뉴스를 한 번에 찾습니다. 초성(ㄱㄴㄱ → 김남근, ㅇㄱㅎ → 인기협)과 별칭·약칭도 지원합니다.</span></div>';
      ST.active = -1;
      updateFoot();
      return;
    }
    var html = ST.shown.map(itemHtml).join('');
    if (list.length > n) html += '<button type="button" class="gs-more" data-gs-more="1">더 보기 — 남은 ' + fmt(list.length - n) + '건</button>';
    resultsEl.innerHTML = html;
    if (!keepActive) ST.active = 0;
    if (ST.active >= ST.shown.length) ST.active = ST.shown.length - 1;
    applyActive(false);
    updateFoot();
  }

  function applyActive(scroll) {
    var els = resultsEl.querySelectorAll('.gs-item');
    for (var i = 0; i < els.length; i++) {
      var on = i === ST.active;
      els[i].classList.toggle('is-active', on);
      els[i].setAttribute('aria-selected', on ? 'true' : 'false');
      if (on && scroll && els[i].scrollIntoView) { try { els[i].scrollIntoView({ block: 'nearest' }); } catch (e) { /* noop */ } }
    }
  }
  function moveActive(d) {
    if (!ST.shown.length) return;
    var n = ST.shown.length;
    var cur = ST.active < 0 ? (d > 0 ? -1 : 0) : ST.active;
    ST.active = Math.max(0, Math.min(n - 1, cur + d));
    applyActive(true);
  }

  function updateFoot() {
    if (!footMeta) return;
    if (!IDX) { footMeta.textContent = ''; return; }
    if (!ST.q) { footMeta.textContent = '전수 색인 ' + fmt(IDX.stats.total) + '건'; return; }
    footMeta.textContent = '결과 ' + fmt(currentList().length) + '건' + (ST.elapsed ? ' · ' + ST.elapsed.toFixed(1) + 'ms' : '');
  }

  /* ------------------------------------------------------------ 빈 질의 홈 */
  function indexCell(k, n, d) {
    return '<div class="gs-index-cell"><span class="k">' + esc(k) + '</span><b>' + fmt(n) + '</b><span class="d">' + esc(d) + '</span></div>';
  }
  function renderHome() {
    if (!resultsEl) return;
    if (!IDX) { updateLoading(); return; }
    var s = IDX.stats;
    var recents = getRecent();
    var recHtml = recents.length ? '<div class="gs-home-sec"><div class="gs-home-h"><h4>최근 검색</h4><button type="button" class="gs-link" data-gs-recent-clear="1">전체 지우기</button></div><div class="gs-recents">' +
      recents.map(function (q) {
        return '<span class="gs-recent-wrap"><button type="button" class="gs-recent" data-gs-recent="' + esc(q) + '">' + esc(q) + '</button>' +
          '<button type="button" class="gs-recent-x" data-gs-recent-del="' + esc(q) + '" aria-label="' + esc(q) + ' 최근 검색 삭제">×</button></span>';
      }).join('') + '</div></div>' : '';
    var grid = '<div class="gs-home-sec"><div class="gs-home-h"><h4>전수 색인</h4><span class="gs-home-note">모두 실제 보유 데이터 · 처음 한 번만 받고 캐시</span></div><div class="gs-index-grid">' +
      indexCell('단체', s.org, 'orgs.json — 별칭·약칭·분류·대표·지역·도메인') +
      indexCell('의원', s.lawmaker, '22대 현역 — 정당·상임위·지역구·선수') +
      indexCell('기업', s.company, '포트폴리오+회원사 — 별칭 정규화 중복 0') +
      indexCell('인물', s.person, '임원·사무국·전관 ' + fmt(s.peopleRows) + '행 — 직함·소속') +
      indexCell('의안', s.bill, '국회 의안·입법예고') +
      indexCell('쟁점', s.issue, '단체 DB 부모 쟁점') +
      indexCell('뉴스', s.news, '규제 뉴스 스냅샷') +
      '</div></div>';
    var ex = ['인기협', '대한상공회의소', '넷플릭스', '김남근', 'ㄱㄴㄱ', 'ㅇㄱㅎ', 'AI 기본법'];
    var exHtml = '<div class="gs-home-sec"><div class="gs-home-h"><h4>예시</h4><span class="gs-home-note">초성·약칭·영문 별칭 모두</span></div><div class="gs-exlist">' +
      ex.map(function (q) { return '<button type="button" class="gs-ex" data-gs-ex="' + esc(q) + '">' + esc(q) + '</button>'; }).join('') + '</div></div>';
    resultsEl.innerHTML = '<div class="gs-home">' + recHtml + grid + exHtml + '</div>';
    updateFoot();
  }

  function updateLoading() {
    if (!resultsEl || !ST.open || IDX) return;
    if (LOAD_ERR) { renderError(); return; }
    var pct = Math.round((LOADED / FILES.length) * 100);
    resultsEl.innerHTML = '<div class="gs-loading"><div class="gs-loading-t">전수 색인을 불러오는 중… <b>' + LOADED + ' / ' + FILES.length + '</b></div>' +
      '<div class="gs-prog"><i style="width:' + pct + '%"></i></div>' +
      '<div class="gs-loading-s">단체 9,809 · 의원 301 · 기업 · 인물 · 의안 · 쟁점 · 뉴스 — 처음 한 번만 받고 캐시합니다.</div></div>';
    if (footMeta) footMeta.textContent = '색인 불러오는 중…';
  }

  function renderError() {
    if (!resultsEl) return;
    resultsEl.innerHTML = '<div class="gs-empty"><b>색인을 불러오지 못했습니다.</b><span>' + esc(LOAD_ERR ? String(LOAD_ERR.message || LOAD_ERR) : '') + '</span>' +
      '<button type="button" class="gs-retry" data-gs-retry="1">다시 시도</button></div>';
  }

  /* ------------------------------------------------------------ 결과 열기 */
  function goHash(r) {
    if (!r) return;
    var h = '#' + r;
    if (location.hash === h) {
      try { window.dispatchEvent(new HashChangeEvent('hashchange')); }
      catch (e) { try { window.dispatchEvent(new Event('hashchange')); } catch (e2) { /* noop */ } }
    } else {
      location.hash = r;
    }
  }

  function openItem(it) {
    if (!it) return;
    addRecent(ST.q || input.value);
    var useNet = it.action === 'network' && window.PANSE_NETWORK && window.PANSE_NETWORK.open;
    close(true);
    if (useNet) {
      try { window.PANSE_NETWORK.open(it.name); return; }
      catch (e) { if (window.console && console.error) console.error('[panse search] network open', e); }
    }
    goHash(it.route);
  }

  /* ------------------------------------------------------------ 전역 단축키 (capture) */
  function onKeyDown(e) {
    var key = e.key;
    var t = e.target || {};
    var tag = t.tagName;
    var editable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
    if ((e.metaKey || e.ctrlKey) && (key === 'k' || key === 'K')) {
      e.preventDefault(); e.stopPropagation();
      if (ST.open) { try { input.focus(); input.select(); } catch (err) { /* noop */ } }
      else open();
      return;
    }
    if (!ST.open) {
      if (key === '/' && !editable && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault(); e.stopPropagation();
        open();
      }
      return;
    }
    if (key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); moveActive(1); return; }
    if (key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); moveActive(-1); return; }
    if (key === 'Enter' && t === input) {
      if (e.isComposing || e.keyCode === 229) return;
      if (ST.shown.length) {
        e.preventDefault(); e.stopPropagation();
        var idx = ST.active >= 0 ? ST.active : 0;
        openItem(ST.shown[idx]);
      }
    }
  }

  /* ------------------------------------------------------------ init */
  function init() {
    trig = document.getElementById('gsearch-trigger');
    if (trig) {
      trig.addEventListener('click', function (e) { e.preventDefault(); open(); });
      trig.addEventListener('mouseenter', function () { if (!IDX && !LOADING) ensureIndex().catch(function () {}); });
      trig.addEventListener('focus', function () { if (!IDX && !LOADING) ensureIndex().catch(function () {}); });
    }
    document.addEventListener('keydown', onKeyDown, true);

    window.PANSE_SEARCH = {
      open: open,
      close: close,
      isReady: function () { return !!IDX; },
      stats: function () { return IDX ? IDX.stats : null; },
      search: function (q, cat) {
        if (!IDX) return null;
        var qRaw = String(q || '').trim();
        var qn = norm(qRaw), qCho = isChoso(qRaw) ? choOf(qRaw) : '', toks = qRaw.split(/\s+/).map(norm).filter(Boolean);
        var groups = { all: [], org: [], lawmaker: [], company: [], person: [], billissue: [], news: [] };
        IDX.items.forEach(function (it) {
          var sc = scoreItem(it, qn, qCho, toks);
          if (sc > 0) { it._sc = sc; groups.all.push(it); groups[it.cat].push(it); }
        });
        var by = function (a, b) { return (b._sc - a._sc) || (a.id - b.id); };
        Object.keys(groups).forEach(function (k) { groups[k].sort(by); });
        var sel = cat && cat !== 'all' ? (groups[cat] || []) : groups.all;
        return {
          q: qRaw,
          counts: { all: groups.all.length, org: groups.org.length, lawmaker: groups.lawmaker.length, company: groups.company.length, person: groups.person.length, billissue: groups.billissue.length, news: groups.news.length },
          top: sel.slice(0, 12).map(function (it) { return { kind: it.kind, title: it.title, sub: it.sub, route: it.route, score: Math.round(it._sc) }; })
        };
      }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
