/* 판세 프로파일 페이지: 단체·의원·기업·사람·쟁점·조항·의안·사건·성명·위원회 개별 페이지 (2026-12-25)
   해시 라우팅 #org/<oid|이름> #lawmaker/<id|이름> #company/<이름> #person/<이름>
   #issue/<P-id|이름> #clause/<묶음명> #bill/<id|의안번호> #event/<뉴스id> #statement/<id> #committee/<이름>
   모든 프로파일은 서로 링크로 연동된다. 데이터 없는 섹션은 미확인으로 표시한다. */
(function () {
  'use strict';
  var CACHE = {}, IDX = null, TOKEN = 0;
  var LABEL = { for: '찬성', conditional_for: '조건부 찬성', concern: '우려', against: '반대', neutral: '중립' };
  var TYPE_KO = { org: '단체', lawmaker: '의원', company: '기업', person: '사람', issue: '쟁점', clause: '조항 묶음', bill: '의안', event: '사건·행사', statement: '성명·입장', committee: '위원회' };

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function safeUrl(u) { u = String(u || ''); return /^https?:\/\//i.test(u) ? u : '#'; }
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
  function day(d) { return d ? String(d).slice(0, 10) : ''; }
  function load(name) {
    if (!CACHE[name]) CACHE[name] = fetch('data/' + name + '.json' + (window.PANSE_V ? '?v=' + window.PANSE_V : ''), {}).then(function (r) {
      if (!r.ok) throw new Error(name + ' HTTP ' + r.status); return r.json();
    }).catch(function (e) { CACHE[name] = null; throw e; });
    return CACHE[name];
  }
  function loadOpt(name) { return load(name).catch(function () { return null; }); }
  function enc(s) { return encodeURIComponent(String(s)); }
  function link(type, id, label, cls) {
    if (id == null || id === '') return esc(label || '');
    return '<a class="pf-link ' + (cls || '') + '" href="#' + type + '/' + enc(id) + '">' + esc(label == null ? id : label) + '</a>';
  }
  function ext(url, label) {
    if (!url) return '';
    return '<a class="pf-ext" href="' + esc(safeUrl(url)) + '" target="_blank" rel="noopener noreferrer">' + esc(label || (host(url) || '원문')) + ' ↗</a>';
  }
  function src(url, date) {
    var bits = [];
    if (date) bits.push(esc(day(date)));
    if (url) bits.push(ext(url));
    return bits.length ? ' <span class="pf-src">' + bits.join(' · ') + '</span>' : '';
  }
  function section(title, count, body, note) {
    var empty = !body;
    return '<section class="pf-sec"><h3>' + esc(title) + (count != null ? ' <span class="pf-count">' + fmt(count) + '</span>' : '') + '</h3>' +
      (note ? '<p class="pf-note">' + note + '</p>' : '') +
      (empty ? '<p class="pf-empty">미확인 — 연결된 공개 근거가 아직 없습니다.</p>' : body) + '</section>';
  }
  function list(items, limit) {
    if (!items.length) return '';
    limit = limit || 12;
    var head = items.slice(0, limit), rest = items.slice(limit);
    var html = '<ul class="pf-list">' + head.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>';
    if (rest.length) html += '<details class="pf-more"><summary>외 ' + fmt(rest.length) + '건 더 보기</summary><ul class="pf-list">' +
      rest.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></details>';
    return html;
  }
  function kv(rows) {
    var r = rows.filter(function (x) { return x && x[1] !== '' && x[1] != null; });
    if (!r.length) return '';
    return '<dl class="pf-kv">' + r.map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + x[1] + '</dd></div>'; }).join('') + '</dl>';
  }
  function chips(items) {
    if (!items.length) return '';
    return '<div class="pf-chips">' + items.join('') + '</div>';
  }
  function chip(html) { return '<span class="pf-chip">' + html + '</span>'; }
  function head(type, title, sub, stats, actions) {
    document.title = title + ' — 판세 PANSE';
    return '<div class="pf-head"><div class="pf-crumb"><button type="button" class="pf-back" onclick="history.back()">← 뒤로</button>' +
      '<span class="pf-type">' + esc(TYPE_KO[type] || type) + ' 프로파일</span>' +
      '<button type="button" class="pf-share" data-pf-share>링크 복사</button></div>' +
      '<h2>' + esc(title) + '</h2>' + (sub ? '<p class="pf-sub">' + sub + '</p>' : '') +
      (stats && stats.length ? '<div class="pf-stats">' + stats.map(function (s) {
        if (Array.isArray(s)) return '<div><b>' + esc(s[0]) + '</b><span>' + esc(s[1]) + '</span></div>';
        if (!s) return '';
        return '<div><button type="button" class="pf-num metric-num" data-metric="' + esc(s.m) + '"' + (s.org ? ' data-org="' + esc(s.org) + '"' : '') + ' data-value="' + esc(s.v) + '" title="지표 설명 보기">' + esc(s.v) + '</button><span>' + esc(s.l) + '</span></div>';
      }).join('') + '</div>' : '') +
      (actions || '') + '</div>';
  }  function clauseKw(name) { var m = window.PANSE_CLAUSE_TITLE || {}; return m[name] || ''; }
  function clauseLabel(name) { var kw = clauseKw(name); return link('clause', name, name) + (kw ? ' <span class="cl-kw">(' + esc(kw) + ')</span>' : ''); }

  function normName(s) { return String(s || '').replace(/\s*\([^)]*\)\s*/g, '').replace(/\s+/g, '').toLowerCase(); }

  /* ---------------------------------------------------------- indexes */
  function buildIndex(d) {
    if (IDX) return IDX;
    var ix = { orgByOid: {}, orgByName: {}, orgByNorm: {}, taxByName: {}, hierOut: {}, hierIn: {}, chanByOrg: {},
      portByOrg: {}, portByCompany: {}, feeByCompany: {}, ledgerByOrg: {}, ledgerByParent: {}, peopleByOrg: {}, peopleByName: {},
      orgNewsByOrg: {}, stanceByOrg: {}, stanceByIssue: {}, stmtOut: {}, stmtIn: {}, sponsorByOrg: {}, sponsorByCo: {},
      lawById: {}, lawByName: {}, billById: {}, billByNo: {}, billByProposer: {}, billByCommittee: {}, billByIssue: {},
      newsById: {}, newsByOrg: {}, newsByCo: {}, newsByIssue: {}, signByName: {}, witnessByLaw: {}, witnessByPerson: {},
      hostCount: {}, parentById: {}, parentByName: {}, companyNews: {}, graphByLabel: {}, dirCommittees: {}, chanBlankByOrg: {}, briefingByOrg: {}, signByAffil: {} };
    (d.orgs && d.orgs.orgs || []).forEach(function (o) {
      if (o.oid) ix.orgByOid[String(o.oid)] = o;
      ix.orgByName[o.name] = o; ix.orgByNorm[normName(o.name)] = o;
      if (o.aka) ix.orgByNorm[normName(o.aka)] = o;
    });
    (d.taxonomy && d.taxonomy.rows || []).forEach(function (r) { ix.taxByName[r.name] = r; });
    (d.hierarchy && d.hierarchy.edges || []).forEach(function (e) {
      (ix.hierOut[e.parent_org] = ix.hierOut[e.parent_org] || []).push(e);
      (ix.hierIn[e.child_org] = ix.hierIn[e.child_org] || []).push(e);
    });
    (d.channels && d.channels.channels || []).forEach(function (c) { (ix.chanByOrg[c.org] = ix.chanByOrg[c.org] || []).push(c); });
    if (d.portfolio) {
      var names = d.portfolio.orgNames || [];
      (d.portfolio.companies || []).forEach(function (c) {
        ix.portByCompany[c.n] = c;
        var seen = {};
        (c.o || []).forEach(function (r) {
          var nm = names[r[0]]; if (!nm) return;
          var key = nm + '|' + c.n + '|' + r[1] + '|' + r[4];
          if (seen[key]) return; seen[key] = 1;
          (ix.portByOrg[nm] = ix.portByOrg[nm] || []).push({ company: c.n, rel: r });
        });
      });
      (d.portfolio.feeRank || []).forEach(function (f) { ix.feeByCompany[f.n] = f; });
    }
    if (d.orgIssues) {
      (d.orgIssues.parents || []).forEach(function (p) { ix.parentById[p.id] = p; ix.parentByName[p.name] = p; });
      (d.orgIssues.rows || []).forEach(function (r) {
        (ix.ledgerByOrg[r[0]] = ix.ledgerByOrg[r[0]] || []).push(r);
        (ix.ledgerByParent[r[1]] = ix.ledgerByParent[r[1]] || []).push(r);
      });
    }
    (d.people && d.people.people || []).forEach(function (p) {
      (ix.peopleByOrg[p[0]] = ix.peopleByOrg[p[0]] || []).push(p);
      (ix.peopleByName[p[1]] = ix.peopleByName[p[1]] || []).push(p);
    });
    (d.orgNews && d.orgNews.rows || []).forEach(function (r) { (ix.orgNewsByOrg[r[0]] = ix.orgNewsByOrg[r[0]] || []).push(r); });
    (d.stances && d.stances.stances || []).forEach(function (s) {
      (ix.stanceByOrg[s.org] = ix.stanceByOrg[s.org] || []).push(s);
      (ix.stanceByIssue[s.issue] = ix.stanceByIssue[s.issue] || []).push(s);
    });
    (d.stmtEdges && d.stmtEdges.edges || []).forEach(function (e) {
      (ix.stmtOut[e.from_org] = ix.stmtOut[e.from_org] || []).push(e);
      (ix.stmtIn[e.to_org] = ix.stmtIn[e.to_org] || []).push(e);
    });
    (d.sponsor && d.sponsor.edges || []).forEach(function (e) {
      (ix.sponsorByOrg[e.org] = ix.sponsorByOrg[e.org] || []).push(e);
      (ix.sponsorByCo[e.counterparty] = ix.sponsorByCo[e.counterparty] || []).push(e);
    });
    (d.internal && d.internal.lawmakers || []).forEach(function (m) { ix.lawById[String(m.id)] = m; ix.lawByName[m.name] = m; });
    (d.bills && d.bills.bills || []).forEach(function (b) {
      ix.billById[b.id] = b; if (b.no) ix.billByNo[String(b.no)] = b;
      if (b.proposer) (ix.billByProposer[b.proposer] = ix.billByProposer[b.proposer] || []).push(b);
      if (b.committee) (ix.billByCommittee[b.committee] = ix.billByCommittee[b.committee] || []).push(b);
      (b.issues || []).forEach(function (i) { (ix.billByIssue[i] = ix.billByIssue[i] || []).push(b); });
    });
    (d.news && d.news.articles || []).forEach(function (a) {
      ix.newsById[String(a.id)] = a;
      (a.ent || []).forEach(function (e) { (ix.newsByOrg[e] = ix.newsByOrg[e] || []).push(a); });
      (a.co || []).forEach(function (c) { (ix.newsByCo[c] = ix.newsByCo[c] || []).push(a); });
      (a.iss || []).forEach(function (i) { (ix.newsByIssue[i] = ix.newsByIssue[i] || []).push(a); });
    });
    (d.companies && d.companies.companies || []).forEach(function (c) { ix.companyNews[c.name] = c; });
    (d.signatories && d.signatories.signatories || []).forEach(function (s) { (ix.signByName[s.person_name] = ix.signByName[s.person_name] || []).push(s); });
    (d.witness && d.witness.topAggregate || []).forEach(function (w) {
      (ix.witnessByLaw[w['의원']] = ix.witnessByLaw[w['의원']] || []).push(w);
      (ix.witnessByPerson[w['상대이름']] = ix.witnessByPerson[w['상대이름']] || []).push(w);
    });
    (d.seminars && d.seminars.topHosts || []).forEach(function (h) { ix.hostCount[h.name] = h.count; });
    if (d.graph) {
      var label = {}; (d.graph.nodes || []).forEach(function (n) { label[n.id] = n; });
      (d.graph.links || []).forEach(function (l) {
        [l.s, l.t].forEach(function (id) {
          var n = label[id]; if (!n) return;
          var other = label[id === l.s ? l.t : l.s];
          (ix.graphByLabel[n.l] = ix.graphByLabel[n.l] || []).push({ other: other, w: l.w, k: l.k });
        });
      });
    }
    if (d.directions) {
      (d.directions.committees || []).forEach(function (c) { (ix.dirCommittees[c['단체']] = ix.dirCommittees[c['단체']] || []).push(c); });
      (d.directions.channelBlanks || []).forEach(function (c) { (ix.chanBlankByOrg[c.org] = ix.chanBlankByOrg[c.org] || []).push(c); });
      (d.directions.briefingIssues || []).forEach(function (b) { (ix.briefingByOrg[b.org] = ix.briefingByOrg[b.org] || []).push(b); });
    }
    (d.signatories && d.signatories.signatories || []).forEach(function (sg) { if (sg.affiliation) (ix.signByAffil[sg.affiliation] = ix.signByAffil[sg.affiliation] || []).push(sg); });
    IDX = ix; return ix;
  }
  function findOrg(ix, key) {
    return ix.orgByOid[String(key)] || ix.orgByName[key] || ix.orgByNorm[normName(key)] || null;
  }
  function orgLink(ix, name) {
    var o = findOrg(ix, name);
    return o ? link('org', o.oid || o.name, name) : link('org', name, name);
  }
  function personLink(name) { return link('person', name, name); }
  function lawLink(ix, name) {
    var m = ix.lawByName[name];
    return link('lawmaker', m ? m.id : name, name + (m ? ' 의원' : ''));
  }
  function billLink(b) { return link('bill', b.id, b.title); }
  function newsLink(a) { return link('event', a.id, a.t); }
  function stanceItem(ix, s) {
    return '<span class="pf-pill">' + esc(LABEL[s.label] || s.label) + '</span> ' + link('statement', s.id, s.subject || s.quote || s.issue) +
      ' <span class="pf-meta">' + link('issue', s.issue, s.issue) + (s.billRef ? ' · ' + esc(s.billRef) : '') + '</span>' + src(s.url, s.date);
  }
  function ledgerItem(ix, r) {
    var p = (d_parent(ix, r[1]));
    return '<span class="pf-pill">' + esc(r[3]) + '</span> ' + esc(r[2]) +
      ' <span class="pf-meta">' + (p ? link('issue', p.id, p.name) + ' · ' : '') + esc(r[5] || '') + ' · ' + esc(r[8] || '') + (r[9] ? ' · ' + esc(r[9]) : '') + '</span>' + src(r[6], r[7]);
  }
  function d_parent(ix, idx) { return ix._parents ? ix._parents[idx] : null; }

  /* 타입별 지연 로드: 프로파일 하나에 필요한 데이터 층만 받는다 (정적 파일 수십만 개 대신 JSON+해시 라우팅) */
  var FILES = { orgs: 'orgs', taxonomy: 'org-taxonomy', hierarchy: 'org-hierarchy', channels: 'channels', portfolio: 'portfolio',
    orgIssues: 'org-issues', people: 'people', orgNews: 'org-news', stances: 'stances', stmtEdges: 'statement-edges',
    sponsor: 'sponsor-edges', internal: 'internal', bills: 'bills', news: 'news', companies: 'companies',
    signatories: 'declaration-signatories', witness: 'witness-pairs', seminars: 'seminars', graph: 'graph', decrees: 'decrees', meta: 'meta', stocks: 'stocks', lawAssets: 'lawmaker-assets', directions: 'org-directions' };
  var NEED = {
    org: ['orgs','taxonomy','hierarchy','channels','portfolio','orgIssues','people','orgNews','stances','stmtEdges','sponsor','internal','news','seminars','graph','directions','signatories','decrees'],
    lawmaker: ['internal','bills','witness','seminars','news','orgs','lawAssets'],
    company: ['portfolio','companies','news','sponsor','people','graph','stocks'],
    person: ['people','signatories','witness','internal','seminars','orgs'],
    issue: ['orgIssues','stances','bills','news','graph','orgs'],
    clause: ['internal','bills','orgIssues','orgs'],
    bill: ['bills','orgIssues','stances','news','internal','orgs'],
    event: ['news','orgs'],
    statement: ['stances','stmtEdges','orgs'],
    committee: ['hierarchy','internal','bills','witness','seminars','orgs']
  };
  function loadAll(type) {
    var keys = NEED[type] || Object.keys(FILES);
    return Promise.all(keys.map(function (k) { return loadOpt(FILES[k]); })).then(function (vals) {
      var d = {}; keys.forEach(function (k, i) { d[k] = vals[i]; });
      IDX = null;
      var ix = buildIndex(d);
      ix._parents = d.orgIssues ? d.orgIssues.parents : [];
      return { d: d, ix: ix };
    });
  }

  /* ---------------------------------------------------------- renderers */
  function renderOrg(ctx, key) {
    var d = ctx.d, ix = ctx.ix, o = findOrg(ix, key);
    var name = o ? o.name : key;
    var tax = ix.taxByName[name];
    var hierOut = ix.hierOut[name] || [], hierIn = ix.hierIn[name] || [];
    var committees = hierOut.filter(function (e) { return /위원회|협의회|분과|TF/.test(e.hierarchy_type || '') || /위원회|협의회/.test(e.child_org || ''); });
    var port = ix.portByOrg[name] || [];
    var ledger = ix.ledgerByOrg[name] || [];
    var stances = ix.stanceByOrg[name] || [];
    var ppl = ix.peopleByOrg[name] || [];
    var onews = ix.orgNewsByOrg[name] || [];
    var news = ix.newsByOrg[name] || [];
    var chans = ix.chanByOrg[name] || [];
    var stmt = (ix.stmtOut[name] || []).concat(ix.stmtIn[name] || []);
    var sponsor = ix.sponsorByOrg[name] || [];
    var hostN = ix.hostCount[name] || ix.hostCount[name + ' 의원실'] || 0;
    var graph = (ix.graphByLabel[name] || []).slice().sort(function (a, b) { return b.w - a.w; });
    var jobs = (d.internal && d.internal.jobsOpen || []).filter(function (j) { return j[0] === name; });
    var dirCom = ix.dirCommittees[name] || [];
    var chanBlank = ix.chanBlankByOrg[name] || [];
    var chanChecked = chans.length + chanBlank.length > 0;
    var briefing = ix.briefingByOrg[name] || [];
    var signAffil = ix.signByAffil[name] || [];
    var decrees = (d.decrees && d.decrees.decrees) || [];
    var hierReal = hierOut.filter(function (e) { return e.child_org; });
    var hierBlank = hierOut.filter(function (e) { return !e.child_org; });
    var CENSUS = '표본·상위 100곳은 중간 상태입니다. 원칙은 모든 협회·단체 홈페이지에 들어가 다 찾아오는 전수조사입니다(2026-12-25 확정).';
    function emptyWhy(why, path) { return '<p class="pf-empty">빈칸 — ' + why + '</p><p class="pf-note">수집 경로: ' + path + ' ' + CENSUS + '</p>'; }
    var chanTypes = (d.directions && d.directions.channelTypes) || ['보도자료','성명·입장','주간브리핑/정례브리핑','위원회 명단','산하단체·지부','회원 명단','임원진','행사·세미나','채용'];
    var chanBody = chanChecked ? list(chanTypes.map(function (t) {
        var c = chans.filter(function (x) { return x.channel_type === t; })[0];
        if (c) return '<b>' + esc(t) + '</b> ' + ext(c.url) + ' <span class="pf-meta">' + [c.total_count ? '총 ' + c.total_count + '건' : '', c.period, c.attachment_format, c.note].filter(Boolean).map(esc).join(' · ') + '</span>' + src('', c.checked_date);
        var b = chanBlank.filter(function (x) { return x.channel_type === t; })[0];
        return '<b>' + esc(t) + '</b> <span class="pf-meta">빈칸 — ' + esc(b ? b.note : '점검 기록 없음') + '</span>' + src('', b && b.checked_date);
      }), 9)
      : emptyWhy('이 단체는 공홈 채널 점검 101곳에 아직 없습니다. 채널이 없다는 뜻이 아닙니다.', '공홈 보도자료·성명·주간브리핑·위원회·산하단체·회원·임원진·행사·채용 게시판 9종을 직접 확인해 URL과 건수, 첨부 형식을 기록합니다.');
    var comBody = (dirCom.length || committees.length) ? list(dirCom.map(function (c) {
        return link('committee', c['위원회'], c['위원회']) + ' <span class="pf-meta">' + [c['분야'], c['위원장'] ? '위원장 ' + c['위원장'] + (c['위원장_소속'] ? '(' + c['위원장_소속'] + ')' : '') : '위원장 미확인·공석', c['부위원장_공개'] ? '부위원장 ' + c['부위원장_공개'] : '', c['위원명단_공개'] ? '위원명단 ' + c['위원명단_공개'] : '', c['소관팀'] ? '소관 ' + c['소관팀'] : '', c['비고']].filter(Boolean).map(esc).join(' · ') + '</span>' + src(c['출처URL'], c['확인일']);
      }).concat(committees.map(function (e) {
        return link('committee', e.child_org, e.child_org) + ' <span class="pf-meta">' + esc(e.hierarchy_type || '') + ' · 위계 간선 기준</span>' + src(e.evidence_url, e.checked_date);
      })))
      : emptyWhy('위원회·협의회 명단을 아직 확인하지 못했습니다.', '공홈 위원회·협의회 페이지에서 위원장·부위원장·위원·자문위원·간사의 성명·소속·직위를 확인합니다. 위원회 입장은 소속 기업 입장이 아닙니다.');
    var dirStrip = '<section class="pf-sec"><h3>협회 페이지에서 잡은 것</h3><p class="pf-note">직접 주신 협회 페이지별 방향이 이 프로파일 어디에 있는지 한눈에 봅니다. ' + CENSUS + '</p>' +
      chips([['채널 지도', chans.length + '/' + chanTypes.length], ['성명·공동건의', stmt.length + briefing.length], ['위원회', dirCom.length + committees.length],
        ['위계', hierReal.length + hierIn.length], ['후원·MOU', sponsor.length], ['뒷배 분류 6축', tax ? '있음' : '빈칸'],
        ['세미나 주최', hostN], ['소속 서명자', signAffil.length], ['시행령 표본', decrees.length]].map(function (x) {
        return chip('<b>' + esc(x[0]) + '</b> ' + esc(x[1])); })) + '</section>';

    var basic = o ? kv([
      ['대표자', o.rep ? personLink(o.rep) + (o.repTitle ? ' <span class="pf-meta">' + esc(o.repTitle) + '</span>' : '') : '미확인'],
      ['분야', o.cluster ? esc(o.cluster) : '미확인'],
      ['지역', o.region ? esc(o.region) : '미확인'],
      ['주소', o.address ? esc(o.address) : '미확인'],
      ['홈페이지', o.website ? ext(o.website, host(o.website)) : '미확인'],
      ['회원수', o.members ? esc(o.members) + (o.memberBasis ? ' <span class="pf-meta">' + esc(o.memberBasis) + '</span>' : '') : '미확인'],
      ['검증 상태', o.verif ? esc(o.verif) + (o.checked ? ' <span class="pf-meta">확인 ' + esc(o.checked) + '</span>' : '') : '미확인'],
      ['등록부', o.registry ? esc(o.registry) + (o.registryBasis ? ' <span class="pf-meta">' + esc(o.registryBasis) + '</span>' : '') : ''],
      ['형태·상태', [o.form, o.entityStatus].filter(Boolean).map(esc).join(' · ')],
      ['순위', o.rank ? fmt(o.rank) + '위' + (o.top100 ? ' · 상위 100곳' : '') : ''],
      ['별칭', o.aka ? esc(o.aka) : ''],
      ['설명', o.desc ? esc(o.desc) : ''],
      ['검증 메모', o.verifNote ? esc(o.verifNote) : ''],
      ['비고', o.note ? esc(o.note) : '']
    ]) : '<p class="pf-empty">단체 DB 9,809곳에서 이 이름의 단체를 찾지 못했습니다. 아래 연결 기록만 이름 기준으로 모았습니다.</p>';
    if (o && o.verifSrc) basic += '<p class="pf-note">검증 출처: ' + String(o.verifSrc).split(';').map(function (u) { return ext(u.trim()); }).join(' ') + '</p>';
    if (o && o.srcs && o.srcs.length) basic += '<p class="pf-note">출처: ' + o.srcs.map(function (u) { return ext(u); }).join(' ') + '</p>';
    if (o && o.links) {
      var groups = Object.keys(o.links).filter(function (k) { return o.links[k] && o.links[k].length; }).map(function (k) {
        return '<div class="pf-subsec"><b>' + esc({ members: '회원사', press: '보도자료', greeting: '인사', bylaws: '정관' }[k] || k) + ' 링크 ' + o.links[k].length + '</b>' +
          list(o.links[k].map(function (l) { return ext(l.url, (l.anchor || l.url).slice(0, 90)); }), 8) + '</div>';
      }).join('');
      if (groups) basic += groups;
    }

    var taxBody = tax ? kv([
      ['뒷배 유형', esc(tax.backer_type || '미확인')], ['회원 주체', esc(tax.member_subject || '미확인')],
      ['회원 경로', esc(tax.membership_path || '미확인')], ['대표 범위', esc(tax.representation_scope || '미확인')],
      ['설립 근거', esc(tax.legal_basis || '미확인')], ['돈 출처', tax.money_source ? esc(tax.money_source) : '미확인 — 결산 근거 없음'],
      ['근거 등급', esc(tax.evidence_grade || '') + (tax.note ? ' <span class="pf-meta">' + esc(tax.note) + '</span>' : '')]
    ]) + '<p class="pf-note">상위 100곳 중간 분류 — 전 단체 전수조사 대상입니다' + src(tax.evidence_url, tax.checked_at) + '</p>' : '';

    var netSec = '<section class="pf-sec ogpf" aria-label="네트워크 분석"><h3>네트워크 분석 <span class="pf-count">힘기반 공유노드 그래프</span></h3>' +
      '<p class="pf-note">이 단체를 중심으로 <b>회원사·소속 기업 → 접점 의원 → 쟁점</b> 연결을 힘기반 그래프로 그립니다. 공개 확인 데이터만 쓰고, 채워진 것이 없으면 0곳(공개 명단 미확인)으로 적습니다. 접촉·소속은 입장·동의 아님.</p>' +
      '<div data-orgnet-mount data-orgnet-name="' + esc(name) + '"><div class="og-loading">네트워크 분석을 불러오는 중…</div></div></section>';

    return head('org', name, [o && o.cluster, o && o.region, o && o.verif].filter(Boolean).map(esc).join(' · '),
      [{ v: fmt(chans.length) + '/' + chanTypes.length, l: '확인 채널', m: 'org.channels', org: name }, { v: fmt(stmt.length + briefing.length), l: '성명·브리핑 안건', m: 'org.stmt', org: name }, { v: fmt(dirCom.length + committees.length), l: '위원회', m: 'org.com', org: name },
       { v: fmt(hierReal.length + hierIn.length), l: '위계 간선', m: 'org.hier', org: name }, { v: fmt(sponsor.length), l: '후원·MOU', m: 'org.spon', org: name }, { v: fmt(port.length), l: '포트폴리오 기업 연결', m: 'org.port', org: name }]) +
      '<div class="pf-grid">' + netSec + dirStrip +
      section('채널 지도 — 공홈 게시판 9종', chans.length, chanBody,
        '보도자료·성명·주간브리핑·위원회·산하단체·회원·임원진·행사·채용. 빈칸은 없다는 뜻이 아니라 확인 못 했다는 뜻이며 사유를 같이 적습니다.') +
      section('성명·공동건의·주간브리핑 안건', stmt.length + briefing.length,
        (briefing.length ? '<div class="pf-subsec"><b>주간브리핑 안건 ' + briefing.length + '건</b>' + list(briefing.map(function (b) {
          return '<span class="pf-pill">' + esc(b.stance) + '</span> ' + esc(b.issue) + ' <span class="pf-meta">' + esc(b.date) + ' · ' + esc(b.title) +
            (b.allied_orgs ? ' · 연대 ' + esc(b.allied_orgs) : '') + (b.mp_contact ? ' · ' + esc(b.mp_contact) : '') + '</span>' +
            (b.evidence ? '<br><span class="pf-meta">근거: ' + esc(b.evidence) + '</span>' : '') + src(b.source_url, b.checked_date);
        }), 12) + '</div>' : '') +
        (stmt.length ? list(stmt.map(function (e) {
          var other = e.from_org === name ? e.to_org : e.from_org;
          return orgLink(ix, other) + ' <span class="pf-meta">' + esc(e.edge_type) + ' · ' + esc(e.issue_bill || '') + '</span>' + src(e.source, e.date);
        })) : '') +
        (!stmt.length && !briefing.length ? emptyWhy('성명·공동건의 간선이 아직 없습니다. 한경협 성명 게시판 표본 30건에서 뽑은 간선 46개가 현재 층입니다.', '공홈 성명·보도자료 게시판 전수를 열어 공동건의·공동성명·공동주최·연대참여 상대 단체를 간선으로 기록합니다. 공동 참여는 입장 동일이 아닙니다.') : ''),
        '공동 참여는 입장 동일이 아닙니다. 브리핑 안건은 반대·수정요구·건의·우려·찬성을 나눠 적습니다.') +
      section('위원회·협의회 — 움직이는 조직의 저류', dirCom.length + committees.length, comBody,
        '대한상의 위원회처럼 위원장·위원 명단이 공개된 곳은 성명·소속·직위까지 적습니다. 위원회 입장은 소속 기업 입장이 아닙니다.') +
      section('위계 — 산하·지부·분회·회원단체', hierReal.length + hierIn.length,
        (hierReal.length ? list(hierReal.map(function (e) {
          return orgLink(ix, e.child_org) + ' <span class="pf-meta">' + esc(e.hierarchy_type || '') + (e.region ? ' · ' + esc(e.region) : '') + (e.note ? ' · ' + esc(e.note) : '') + '</span>' + src(e.evidence_url, e.checked_date);
        })) : '') +
        (hierIn.length ? '<div class="pf-subsec"><b>상위 단체</b>' + list(hierIn.map(function (e) {
          return orgLink(ix, e.parent_org) + ' <span class="pf-meta">' + esc(e.hierarchy_type || '') + '</span>' + src(e.evidence_url, e.checked_date);
        })) + '</div>' : '') +
        (hierBlank.length ? '<p class="pf-note">빈칸 사유: ' + hierBlank.map(function (e) { return esc(e.note || '산하·지부 명단 미확인'); }).join(' ') + '</p>' : '') +
        (!hierReal.length && !hierIn.length ? emptyWhy('산하단체·지부·분회 위계를 아직 확인하지 못했습니다.', '공홈 산하단체·지부 페이지와 회칙에서 중앙회-지부-분회, 협회-산하단체, 출연기관을 나눠 기록합니다. 산하단체 입장은 모단체 입장이 아닙니다.') : ''),
        '산하단체 입장을 모단체 입장으로 단정하지 않습니다. 개수 충돌은 병기합니다.') +
      section('후원·협찬·기부·MOU', sponsor.length,
        sponsor.length ? list(sponsor.map(function (e) {
          return link('company', e.counterparty, e.counterparty) + ' <span class="pf-meta">' + esc(e.edge_type) + ' · ' + esc(e.event || '') +
            (e.amount_krw ? ' · ' + fmt(e.amount_krw) + '원 공개' : ' · 금액 비공개') + (e.intermediary ? ' · 경유 ' + esc(e.intermediary) : '') + '</span>' + src(e.source_url, e.date);
        })) : emptyWhy('후원 간선이 아직 없습니다. 현재 층은 대한간호협회 표본 9건뿐입니다.', '공홈 후원사·파트너 페이지, 행사 협찬, MOU·기부 보도자료, 기부금 공개, 제휴 페이지를 확인합니다. 금액은 공개된 것만, 현물 상당액과 현금은 합산하지 않습니다.'),
        '후원 기업 입장을 단체 입장으로 단정하지 않습니다. 경유기관을 빼면 중복 계상이 됩니다.') +
      section('뒷배 분류 6축', null,
        taxBody || emptyWhy('뒷배 분류가 아직 없습니다. 상위 100곳만 중간 분류된 상태입니다.', '정관·회원 명단·결산 근거로 뒷배 유형, 회원 주체, 회원 경로, 돈 출처, 설립 근거, 대표 범위를 판정합니다. 돈 출처는 결산 근거 없으면 빈칸으로 둡니다.'),
        '기업이 뒷배인지 직역이 뒷배인지 여섯 축으로 나눈 분류입니다.') +
      section('국회 정책세미나 주최', hostN || null,
        hostN ? '<p>국회 정책세미나 주최 간선 <b>' + fmt(hostN) + '건</b> (전수 23,483건 중 상위 주최 200 목록 기준). 참석·발제는 입장이 아닙니다.</p>'
              : emptyWhy('상위 주최 200 목록에 이 단체가 없습니다. 주최가 없다는 뜻은 아닙니다.', '국회도서관 정책세미나 전수 23,483건에서 주최·발제·토론 간선을 단체별로 집계합니다.'),
        '주최·참석·발제는 입장이 아닙니다.') +
      section('소속 서명자 — 선언문 연서명', signAffil.length,
        signAffil.length ? list(signAffil.map(function (sg) {
          return personLink(sg.person_name) + ' <span class="pf-meta">' + esc(sg.issue) + ' · ' + esc(sg.stance) + ' · ' + esc(sg.signed_period) + '</span>' + src(sg.source_url, sg.checked_date);
        })) : emptyWhy('이 단체 소속으로 확인된 서명자가 아직 없습니다. 현재 층은 선언문 1건 서명자 112명입니다.', '선언문 원문과 연서명 명단을 열어 소속을 확인합니다. 서명은 그 사안 입장만 기록하고 성향으로 일반화하지 않습니다.'),
        '서명은 그 사안 입장만 기록합니다.') +
      section('시행령·하위법령 추적', decrees.length,
        '<p class="pf-note">법률은 방향, 시행령은 계산입니다. 이 단체와 직접 연결된 시행령 간선은 아직 없고, 아래는 부처별 표본 ' + decrees.length + '건입니다. 핵심 조항 미확인 ' +
          decrees.filter(function (x) { return x.key_article_change === '미확인'; }).length + '건은 미확인으로 둡니다.</p>' +
        list(decrees.map(function (x) {
          return esc(x.decree) + ' <span class="pf-meta">' + esc(x.ministry) + ' · ' + esc(x.stage) + ' · ' + esc(x.promulgation_date || '') + ' · 핵심 조항 ' + esc(x.key_article_change || '미확인') + '</span>' + src(x.source_url, x.checked_date);
        }), 8),
        '수집 경로: 국가법령정보 신구법·조문별 변경이력, 국민참여입법센터, 부처 입법예고. 고시·별표도 같은 장부에 올립니다.') +
      section('기본 정보', null, basic) +
      section('포트폴리오 기업', port.length, list(port.map(function (x) {
        var r = x.rel;
        return link('company', x.company, x.company) + ' <span class="pf-meta">' + esc(r[1] || '') + (r[2] ? ' · ' + esc(r[2]) : '') + (r[6] ? ' · ' + esc(r[6]) : '') + '</span>' + src(r[5], r[4]);
      }), 20)) +
      section('쟁점·입장 원장', ledger.length, list(ledger.map(function (r) { return ledgerItem(ix, r); }), 20),
        '조항이 특정되지 않은 근거는 같은 쟁점 찬반으로 세지 않습니다.') +
      section('입장 후보 (파이프라인)', stances.length, list(stances.map(function (s) { return stanceItem(ix, s); }), 20)) +
      section('사람 — 담당자 개인정보등급 적용', ppl.length, list(ppl.map(function (p) {
        return personLink(p[1]) + ' <span class="pf-meta">' + esc(p[2] || '') + ' · ' + esc(p[3] || '') + (p[4] ? ' · 전 ' + esc(p[4]) : '') + (p[5] ? ' ' + esc(p[5]) : '') + (p[10] ? ' · ' + esc(p[10]) : '') + '</span>' + src(p[7], p[8]);
      }), 20), 'P0 공개 직무(이름·소속·직위)와 P1 업무 창구만 공개합니다. P2 개인 업무 연락처는 내부 전용, P3 개인 연락처와 P4 민감·추론은 수집 금지라 화면에 없습니다.') +
      section('기사·행사 (단체 DB)', onews.length, list(onews.map(function (r) {
        return '<span class="pf-pill">' + esc(r[1]) + '</span> ' + esc(r[2]) + ' <span class="pf-meta">' + esc(r[3] || '') + (r[6] ? ' · ' + esc(r[6]) : '') + (r[7] ? ' · ' + esc(r[7]) : '') + '</span>' + src(r[5], r[4]);
      }), 20)) +
      section('규제 뉴스 언급', news.length, list(news.map(function (a) {
        return newsLink(a) + ' <span class="pf-meta">' + esc(a.e) + ' · ' + esc(a.u) + ' · ' + (a.iss || []).map(function (i) { return link('issue', i, i); }).join(' ') + '</span>' + src(a.url, a.ts);
      }), 20)) +
      section('관계망 연결', graph.length, list(graph.map(function (g) {
        if (!g.other) return '';
        var t = { org: 'org', company: 'company', issue: 'issue', bill: 'bill' }[g.other.t] || 'org';
        return link(t, g.other.l, g.other.l) + ' <span class="pf-meta">' + esc(g.k) + ' · 가중 ' + g.w + '</span>';
      }).filter(Boolean), 20)) +
      section('채용', jobs.length, list(jobs.map(function (j) {
        return ext(j[3], j[1]) + ' <span class="pf-meta">마감 ' + esc(j[2]) + '</span>';
      }))) +
      '</div>';
  }
  function renderLawmaker(ctx, key) {
    var d = ctx.d, ix = ctx.ix;
    var m = ix.lawById[String(key)] || ix.lawByName[key] || null;
    var name = m ? m.name : key;
    var bills = ix.billByProposer[name] || [];
    var witness = ix.witnessByLaw[name] || [];
    var hostN = ix.hostCount[name + ' 의원실'] || 0;
    var clauses = (d.internal && d.internal.clauseBundles && d.internal.clauseBundles.top || []);
    var news = (d.news && d.news.articles || []).filter(function (a) { return (a.t + ' ' + (a.ent || []).join(' ')).indexOf(name) >= 0; });
    var committeeBills = m ? (ix.billByCommittee[m.committee] || []) : [];
    var asset = d.lawAssets && d.lawAssets.lawmakers ? d.lawAssets.lawmakers[name] : null;
    var sameCommittee = m ? (d.internal.lawmakers || []).filter(function (x) { return x.committee === m.committee && x.name !== name; }) : [];
    var basic = m ? kv([
      ['정당', esc(m.party || '미확인')], ['상임위', m.committee ? link('committee', m.committee, m.committee) : '미확인'],
      ['지역구', esc(m.district || '미확인')], ['선수', esc(m.terms || '미확인')],
      ['대표발의', fmt(m.repBillCount) + '건 <span class="pf-meta">내부 DB 전수 집계</span>'],
      ['공동발의', fmt(m.coBillCount) + '건 <span class="pf-meta">공동발의는 동의가 아닙니다</span>'],
      ['발언 언급', fmt(m.mentionTotal) + '건 <span class="pf-meta">언급은 입장이 아닙니다</span>'],
      ['성명·출처', '성명 ' + fmt(m.statementCount) + ' · 출처 ' + fmt(m.sourceCount)]
    ]) : '<p class="pf-empty">현직 의원 301명 명단에서 찾지 못했습니다. 이름 기준 기록만 모았습니다.</p>';
    return head('lawmaker', name + (m ? ' 의원' : ''), m ? [m.party, m.committee, m.district, m.terms].filter(Boolean).map(esc).join(' · ') : '이름 기준 합산',
      [[fmt(m ? m.repBillCount : bills.length), '대표발의'], [fmt(m ? m.coBillCount : 0), '공동발의'], [fmt(witness.length), '증인 쌍 집계행'],
       [fmt(hostN), '세미나 주최'], [fmt(news.length), '뉴스 언급']]) +
      '<p class="pf-note pf-warn">동명이인은 분리하지 않아 이름 기준 합산입니다. 개인 관계로 단정하지 마세요.</p><div class="pf-grid">' +
      section('기본 정보', null, basic) +
      section('재산공개 보유 종목 포트폴리오', asset && asset.stocks ? asset.stocks.length : null,
        asset && asset.stocks && asset.stocks.length ? list(asset.stocks.map(function (x) {
          return link('company', x.name, x.name) + ' <span class="pf-meta">' + (x.shares ? fmt(x.shares) + '주 · ' : '') + (x.value ? fmt(x.value) + '원' : '가액 미확인') + '</span>';
        }), 40) + '<p class="pf-note">신고 기준일 ' + esc(asset.declaredAt || '미확인') + ' · 원천 ' + esc((d.lawAssets && d.lawAssets.source) || '공직윤리시스템 PETI·국회공보') + (asset.sourceUrl ? ' ' + ext(asset.sourceUrl) : '') + '</p>' : '',
        '한국은 거래내역이 비공개라 연 1회 재산공개 스냅샷만 있습니다. 거래 피드·수익률 백테스트는 원천이 없어 만들지 않습니다.') +
      section('신고 총액 시계열', asset && asset.history ? asset.history.length : null,
        asset && asset.history && asset.history.length ? list(asset.history.map(function (h) {
          return esc(h.declaredAt) + ' <span class="pf-meta">총액 ' + (h.total ? fmt(h.total) + '원' : '미확인') + '</span>';
        })) : (asset && asset.total ? '<p>신고 총액 <b>' + fmt(asset.total) + '원</b> (신고 기준일 ' + esc(asset.declaredAt || '미확인') + ')</p>' : '')) +
      section('상임위-보유 종목 직무 관련성', null,
        asset && asset.stocks && asset.stocks.length && m ? '<p>상임위 ' + link('committee', m.committee, m.committee) + '와 보유 종목 ' + asset.stocks.length + '개의 직무 관련성은 주식백지신탁 심사위원회 판정 사항입니다. 판세는 관련성을 단정하지 않고 보유 사실과 상임위만 병기합니다.</p>' : '',
        '관련성 단정 금지 — 심사 판정과 보유 사실을 분리합니다.') +
      section('주식백지신탁 심사 대상', null,
        asset ? '<p>' + esc(asset.blindTrust || (asset.blindTrustReviewTargetBySnapshot ? '신고 스냅샷 기준 보유 주식 3천만원 초과 — 심사대상 추정 (위반·신탁 여부 아님)' : '미확인')) + '</p><p class="pf-note">본인·배우자·직계존비속 보유 주식 합계 3천만원을 초과하면 직무 관련성 심사 대상입니다.</p>' : '',
        '3천만원 기준, 신고 스냅샷 기준입니다.') +
      section('디지털자산 신고', null,
        asset && asset.digitalAssets ? '<p>' + esc(typeof asset.digitalAssets === 'string' ? asset.digitalAssets : JSON.stringify(asset.digitalAssets)) + '</p>' : '') +
      section('후원금', null,
        asset && asset.donations ? '<p>' + esc(typeof asset.donations === 'string' ? asset.donations : JSON.stringify(asset.donations)) + '</p>' : '',
        '정치후원금 공개 자료 수집 범위 안에서만 표시합니다.') +
      section('발의 의안 (공개 스냅샷)', bills.length, list(bills.map(function (b) {
        return billLink(b) + ' <span class="pf-meta">' + esc(b.stage || '') + ' · ' + (b.committee ? link('committee', b.committee, b.committee) : '') + ' · 의안번호 ' + esc(b.no || '') + '</span>' + src(b.url, b.date);
      }), 30), '전체 대표·공동발의 전수는 위 집계 숫자가 기준입니다.') +
      section('조항 묶음 접점', clauses.length, list(clauses.map(function (c) {
        return clauseLabel(c[0]) + ' <span class="pf-meta">의안 ' + c[1] + '건 · 대표발의 의원 ' + c[2] + '명 · 계류 ' + c[3] + '건</span>';
      })), '조항 묶음 상위 10개입니다. 의원별 조항 연결 전수는 아직 공개 데이터에 없습니다.') +
      section('증인·참고인·진술인 쌍', witness.length, list(witness.map(function (w) {
        return personLink(w['상대이름']) + ' <span class="pf-meta">' + esc(w['상대구분']) + (w['상대소속'] ? ' · ' + esc(w['상대소속']) : '') + (w['상대직위'] ? ' ' + esc(w['상대직위']) : '') +
          ' · 질의 ' + esc(w['질의횟수']) + '회 · 회의 ' + esc(w['회의수']) + '개 · ' + esc(w['위원회'] || '') + ' · ' + esc(w['대수']) + '대</span>' +
          src('', w['최근일시']);
      }), 30), '질의 태도는 정책 입장이 아닙니다. 점수는 미코딩이라 비웠습니다.') +
      section('세미나 주최', hostN || null, hostN ? '<p>국회 정책세미나 주최 <b>' + fmt(hostN) + '건</b> (' + esc(name) + ' 의원실, 상위 주최 목록 기준). 주최·참석은 입장이 아닙니다.</p>' : '') +
      section('단체 접점·입장 근거', news.length, list(news.map(function (a) {
        return newsLink(a) + ' <span class="pf-meta">' + (a.ent || []).map(function (e) { return orgLink(ix, e); }).join(' ') + '</span>' + src(a.url, a.ts);
      }), 20), '뉴스 언급 기준 접점입니다. 발언 언급을 입장으로 표기하지 않습니다.') +
      section('공동발의 네트워크', null, m ? '<p>공동발의 <b>' + fmt(m.coBillCount) + '건</b> (내부 DB 전수 집계). 공동발의자 간선 전수는 공개 스냅샷에 없어 의원별 네트워크는 미수집입니다. 공동발의는 동의가 아닙니다.</p>' : '') +
      section('같은 상임위 의원', sameCommittee.length, list(sameCommittee.map(function (x) { return lawLink(ix, x.name) + ' <span class="pf-meta">' + esc(x.party) + ' · ' + esc(x.district) + '</span>'; }), 30)) +
      section('상임위 계류·처리 의안', committeeBills.length, list(committeeBills.slice(0, 60).map(function (b) {
        return billLink(b) + ' <span class="pf-meta">발의 ' + lawLink(ix, b.proposer) + ' · ' + esc(b.stage || '') + '</span>' + src(b.url, b.date);
      }), 20)) +
      '</div>';
  }

  function stockSection(ctx, name) {
    var st = ctx.d.stocks;
    if (!st || !st.stocks) return section('주가 (상장)', null, '', '주가 스냅샷 데이터가 아직 없습니다.');
    var s = st.stocks[name];
    if (!s) return section('주가 (상장)', null, '', '상장 정보 미확인 — 비상장이거나 종목 매칭 근거가 없어 빈칸으로 둡니다.');
    var series = s.series || [];
    var spark = '';
    if (series.length > 1) {
      var vals = series.map(function (x) { return x[1]; });
      var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals), range = (max - min) || 1;
      var pts = series.map(function (x, i) {
        return (i / (series.length - 1) * 260).toFixed(1) + ',' + (46 - (x[1] - min) / range * 40).toFixed(1);
      }).join(' ');
      spark = '<svg class="pf-spark" viewBox="0 0 260 52" role="img" aria-label="주가 추이"><polyline points="' + pts + '" fill="none" stroke="currentColor" stroke-width="2"/></svg>' +
        '<p class="pf-note">' + esc(series[0][0]) + ' ' + fmt(series[0][1]) + '원 → ' + esc(series[series.length - 1][0]) + ' ' + fmt(series[series.length - 1][1]) + '원</p>';
    }
    var ret = s.returns ? kv([['1개월 수익률', s.returns.m1 != null ? esc(s.returns.m1) + '%' : ''], ['3개월 수익률', s.returns.m3 != null ? esc(s.returns.m3) + '%' : ''], ['1년 수익률', s.returns.y1 != null ? esc(s.returns.y1) + '%' : '']]) : '';
    return section('주가 (상장)', null, kv([
      ['종목코드', esc(s.code || '미확인')], ['시장', esc(s.market || '미확인')], ['상장 종목명', s.listedName && s.listedName !== name ? esc(s.listedName) : ''],
      ['종가', s.close ? fmt(s.close) + '원' + (s.changePct != null ? ' <span class="pf-meta">' + esc(s.changePct) + '%</span>' : '') : '미확인'],
      ['시가총액', s.marcap ? (typeof s.marcap === 'number' ? fmt(s.marcap) + '원' : esc(s.marcap)) : '미확인'],
      ['시총 순위', s.rank ? fmt(s.rank) + '위' : '']
    ]) + spark + ret +
      '<p class="pf-note">스냅샷 기준일 ' + esc(st.asOf || '') + ' · 출처 ' + esc(st.source || '') + (st.sourceUrl ? ' ' + ext(st.sourceUrl) : '') + '. 실시간 시세가 아닙니다.</p>');
  }

  function renderCompany(ctx, key) {
    var d = ctx.d, ix = ctx.ix, name = key;
    var port = ix.portByCompany[name];
    var orgNames = d.portfolio ? d.portfolio.orgNames || [] : [];
    var rels = port ? port.o || [] : [];
    var orgSet = {}; rels.forEach(function (r) { orgSet[orgNames[r[0]]] = 1; });
    var cn = ix.companyNews[name];
    var news = ix.newsByCo[name] || [];
    var fee = ix.feeByCompany[name];
    var sponsor = ix.sponsorByCo[name] || [];
    var graph = (ix.graphByLabel[name] || []).slice().sort(function (a, b) { return b.w - a.w; });
    var peopleHere = (d.people && d.people.people || []).filter(function (p) { return (p[4] || '').indexOf(name) >= 0; });
    return head('company', name, cn ? (cn.tier === 'listed' ? '상장 (뉴스 매칭 분류)' : '비상장·미분류 (뉴스 매칭 분류)') : '기업 포트폴리오 기준',
      [[fmt(Object.keys(orgSet).length), '연결 단체'], [fmt(rels.length), '관계 증거'], [fmt(news.length), '뉴스 매칭'], [fmt(sponsor.length), '후원·MOU 간선']]) +
      '<div class="pf-grid">' +
      stockSection(ctx, name) +
      section('소속·연결 단체', rels.length, list(rels.map(function (r) {
        var nm = orgNames[r[0]] || '';
        return orgLink(ix, nm) + ' <span class="pf-meta">' + esc(r[1] || '') + (r[2] ? ' · ' + esc(r[2]) : '') + (r[6] ? ' · ' + esc(r[6]) : '') + '</span>' + src(r[5], r[4]);
      }), 30), '단체 입장을 기업 입장으로 단정하지 않습니다.') +
      section('회비 추정', fee ? 1 : null, fee ? kv([
        ['가입 단체', fmt(fee.k) + '곳'], ['추정액', fmt(fee.lo) + '원' + (fee.hi && fee.hi !== fee.lo ? ' ~ ' + fmt(fee.hi) + '원' : '')],
        ['등급 구성', (fee.t || []).map(function (t) { return esc(t[0]) + ' ' + t[1]; }).join(', ')],
        ['단체', String(fee.orgs || '').split(';').map(function (x) { return orgLink(ix, x.trim()); }).join(' ')],
        ['기준', esc(fee.est || '') + ' · ' + esc(fee.part || '')]
      ]) + src('', fee.d) : '', '간선 데이터 기반 추정치입니다.') +
      section('후원·협찬·MOU', sponsor.length, list(sponsor.map(function (e) {
        return orgLink(ix, e.org) + ' <span class="pf-meta">' + esc(e.edge_type) + ' · ' + esc(e.event || '') + (e.amount_krw ? ' · ' + fmt(e.amount_krw) + '원 공개' : '') + '</span>' + src(e.source_url, e.date);
      }))) +
      section('뉴스 매칭', news.length, list(news.map(function (a) {
        return newsLink(a) + ' <span class="pf-meta">' + esc(a.e) + ' · ' + (a.iss || []).map(function (i) { return link('issue', i, i); }).join(' ') + ' ' +
          (a.ent || []).map(function (e) { return orgLink(ix, e); }).join(' ') + '</span>' + src(a.url, a.ts);
      }), 30)) +
      section('쟁점 (뉴스 분류)', cn && cn.issues ? cn.issues.length : null,
        cn && cn.issues ? chips(cn.issues.map(function (i) { return chip(link('issue', i, i)); })) : '') +
      section('사람 접점', peopleHere.length, list(peopleHere.map(function (p) {
        return personLink(p[1]) + ' <span class="pf-meta">' + orgLink(ix, p[0]) + ' ' + esc(p[2] || '') + ' · 전 ' + esc(p[4] || '') + ' ' + esc(p[5] || '') + '</span>' + src(p[7], p[8]);
      }))) +
      section('관계망 연결', graph.length, list(graph.map(function (g) {
        if (!g.other) return '';
        var t = { org: 'org', company: 'company', issue: 'issue', bill: 'bill' }[g.other.t] || 'company';
        return link(t, g.other.l, g.other.l) + ' <span class="pf-meta">' + esc(g.k) + ' · 가중 ' + g.w + '</span>';
      }).filter(Boolean), 20)) +
      '</div>';
  }

  function renderPerson(ctx, key) {
    var d = ctx.d, ix = ctx.ix, name = key;
    var rows = ix.peopleByName[name] || [];
    var sign = ix.signByName[name] || [];
    var witness = ix.witnessByPerson[name] || [];
    var law = ix.lawByName[name];
    var moves = (d.internal && d.internal.personMoves || []).filter(function (r) { return r[0] === name; });
    var topPeople = (d.seminars && d.seminars.topPeople || []).filter(function (p) { return p.name === name; });
    var orgsRep = (d.orgs && d.orgs.orgs || []).filter(function (o) { return o.rep === name; });
    return head('person', name, law ? '의원 프로파일과 연결됩니다' : '이름 기준 합산',
      [[fmt(rows.length), '단체 직위 기록'], [fmt(witness.length), '증인 쌍 집계행'], [fmt(sign.length), '선언 서명'], [fmt(orgsRep.length), '단체 대표']]) +
      '<p class="pf-note pf-warn">동명이인은 분리하지 않아 이름 기준 합산입니다. 개인 연락처는 담지 않습니다.</p><div class="pf-grid">' +
      (law ? section('의원', 1, '<p>' + lawLink(ix, name) + ' — ' + esc(law.party) + ' · ' + link('committee', law.committee, law.committee) + ' · ' + esc(law.district) + '</p>') : '') +
      section('단체 직위·이력', rows.length, list(rows.map(function (p) {
        return orgLink(ix, p[0]) + ' <span class="pf-meta">' + esc(p[2] || '') + ' · ' + esc(p[3] || '') + (p[4] ? ' · 전 ' + esc(p[4]) : '') + (p[5] ? ' ' + esc(p[5]) : '') + (p[10] ? ' · ' + esc(p[10]) : '') + '</span>' + src(p[7], p[8]);
      }), 30)) +
      section('단체 대표', orgsRep.length, list(orgsRep.map(function (o) {
        return orgLink(ix, o.name) + ' <span class="pf-meta">' + esc(o.repTitle || '대표') + ' · ' + esc(o.cluster || '') + ' · ' + esc(o.verif || '') + '</span>';
      }))) +
      section('증인·참고인·진술인 질의', witness.length, list(witness.map(function (w) {
        return lawLink(ix, w['의원']) + ' <span class="pf-meta">' + esc(w['상대구분']) + (w['상대소속'] ? ' · ' + esc(w['상대소속']) : '') + (w['상대직위'] ? ' ' + esc(w['상대직위']) : '') +
          ' · 질의 ' + esc(w['질의횟수']) + '회 · ' + esc(w['위원회'] || '') + '</span>' + src('', w['최근일시']);
      }), 30), '질의 태도는 정책 입장이 아닙니다.') +
      section('선언 서명', sign.length, list(sign.map(function (s) {
        return esc(s.issue) + ' <span class="pf-meta">' + esc(s.affiliation || '소속 미확인') + ' · ' + esc(s.stance) + ' · ' + esc(s.signed_period) + '</span>' + src(s.source_url, s.checked_date);
      })), '서명은 그 사안 입장만 기록합니다. 정치성향으로 일반화하지 않습니다.') +
      section('인물 이동', moves.length, list(moves.map(function (r) {
        return esc(r[1]) + ' → ' + esc(r[2]) + ' <span class="pf-meta">' + esc(r[3]) + '</span>';
      }))) +
      section('세미나 발제·토론', topPeople.length ? topPeople[0].count : null,
        topPeople.length ? '<p>국회 정책세미나 사람 간선 상위 목록 기준 <b>' + fmt(topPeople[0].count) + '건</b>. 참석은 입장이 아닙니다.</p>' : '') +
      '</div>';
  }

  function renderIssue(ctx, key) {
    var d = ctx.d, ix = ctx.ix;
    var p = ix.parentById[key] || ix.parentByName[key] || null;
    var name = p ? p.name : key;
    var rows = p ? (ix.ledgerByParent[(d.orgIssues.parents || []).indexOf(p)] || []) : [];
    var stances = ix.stanceByIssue[name] || [];
    var bills = ix.billByIssue[name] || [];
    var news = ix.newsByIssue[name] || [];
    var graph = (ix.graphByLabel[name] || []).slice().sort(function (a, b) { return b.w - a.w; });
    var basic = p ? kv([
      ['법률', esc(p.law || '미확인')], ['단체', fmt(p.orgN) + '곳'], ['근거', fmt(p.evN) + '행'],
      ['찬성', fmt(p['for'])], ['반대', fmt(p.against)], ['우려·수정요구', fmt(p.concern)], ['건의', fmt(p.propose)], ['모니터링', fmt(p.monitor)],
      ['찬반 공존', p.split ? '예 — 같은 쟁점에서 갈립니다' : '아니오']
    ]) : '<p class="pf-empty">부모 쟁점 373개에서 찾지 못했습니다. 뉴스·입장 분류 이름 기준으로 모았습니다.</p>';
    return head('issue', name, p ? esc(p.law || '') : '쟁점 분류',
      [[fmt(p ? p.orgN : 0), '단체'], [fmt(rows.length), '입장 원장 행'], [fmt(stances.length), '입장 후보'], [fmt(bills.length), '의안'], [fmt(news.length), '뉴스']]) +
      '<div class="pf-grid">' +
      section('기본 정보', null, basic, '법률 단위 통계는 기술적 통계입니다. 쟁점 구분은 조항 묶음이 기준입니다.') +
      section('단체 입장 원장', rows.length, list(rows.map(function (r) {
        return orgLink(ix, r[0]) + ' — ' + ledgerItem(ix, r);
      }), 30)) +
      section('참여 단체', p && p.orgs ? p.orgs.length : null,
        p && p.orgs ? chips(p.orgs.map(function (o) { return chip(orgLink(ix, o)); })) : '') +
      section('입장 후보', stances.length, list(stances.map(function (s) {
        return orgLink(ix, s.org) + ' — ' + stanceItem(ix, s);
      }), 30)) +
      section('의안', bills.length, list(bills.map(function (b) {
        return billLink(b) + ' <span class="pf-meta">발의 ' + lawLink(ix, b.proposer) + ' · ' + esc(b.stage || '') + '</span>' + src(b.url, b.date);
      }), 30)) +
      section('뉴스', news.length, list(news.map(function (a) {
        return newsLink(a) + ' <span class="pf-meta">' + (a.ent || []).map(function (e) { return orgLink(ix, e); }).join(' ') + ' ' +
          (a.co || []).map(function (c) { return link('company', c, c); }).join(' ') + '</span>' + src(a.url, a.ts);
      }), 30)) +
      section('관계망 연결', graph.length, list(graph.map(function (g) {
        if (!g.other) return '';
        var t = { org: 'org', company: 'company', issue: 'issue', bill: 'bill' }[g.other.t] || 'issue';
        return link(t, g.other.l, g.other.l) + ' <span class="pf-meta">' + esc(g.k) + ' · 가중 ' + g.w + '</span>';
      }).filter(Boolean), 30)) +
      '</div>';
  }

  function renderClause(ctx, key) {
    var d = ctx.d, ix = ctx.ix, name = key;
    var cb = d.internal && d.internal.clauseBundles || {};
    var top = (cb.top || []).filter(function (c) { return c[0] === name; })[0];
    var statute = name.replace(/\s*제.*$/, '');
    var bills = (d.bills && d.bills.bills || []).filter(function (b) { return b.title.indexOf(statute) >= 0; });
    var ledger = (d.orgIssues && d.orgIssues.rows || []).filter(function (r) { return (r[5] || '').indexOf(statute) >= 0; });
    return head('clause', name + (clauseKw(name) ? ' (' + clauseKw(name) + ')' : ''), '조항이 어떻게 고쳐지는가로 묶은 원자 쟁점' + (clauseKw(name) ? ' · 현행 조제목: ' + clauseKw(name) : ''),
      [[fmt(top ? top[1] : 0), '묶음 의안'], [fmt(top ? top[2] : 0), '대표발의 의원'], [fmt(top ? top[3] : 0), '계류'], [fmt(cb.total || 0), '전체 묶음']]) +
      '<div class="pf-grid">' +
      section('묶음 정보', null, kv([
        ['법률', esc(statute)], ['수집 범위', esc(cb.coverage ? cb.coverage.scope : '미확인')],
        ['대상 의안', cb.coverage ? fmt(cb.coverage.targetBills) + '건 · 조항 추출 ' + fmt(cb.coverage.extractedBills) + '건' : '미확인'],
        ['이 묶음', top ? '의안 ' + top[1] + '건 · 대표발의 의원 ' + top[2] + '명 · 계류 ' + top[3] + '건' : '상위 10개 밖이라 공개 스냅샷에 상세 없음']
      ]), '같은 조항 번호라도 제목·행위·수혜자가 다르면 다른 묶음입니다.') +
      section('관련 법률 의안 (공개 스냅샷)', bills.length, list(bills.map(function (b) {
        return billLink(b) + ' <span class="pf-meta">발의 ' + lawLink(ix, b.proposer) + ' · ' + esc(b.stage || '') + '</span>' + src(b.url, b.date);
      }), 30)) +
      section('단체 입장 근거 (법률명 기준)', ledger.length, list(ledger.map(function (r) {
        return orgLink(ix, r[0]) + ' — ' + ledgerItem(ix, r);
      }), 30), '조항이 특정되지 않은 근거는 이 묶음 찬반으로 세지 않습니다.') +
      section('다른 조항 묶음', (cb.top || []).length, list((cb.top || []).map(function (c) {
        return link('clause', c[0], c[0]) + (clauseKw(c[0]) ? ' <span class="cl-kw">(' + esc(clauseKw(c[0])) + ')</span>' : '') + ' <span class="pf-meta">의안 ' + c[1] + '건 · 계류 ' + c[3] + '건</span>';
      }))) +
      '</div>';
  }

  function renderBill(ctx, key) {
    var d = ctx.d, ix = ctx.ix;
    var b = ix.billById[key] || ix.billByNo[String(key)] || null;
    if (!b) return head('bill', key, '의안을 찾지 못했습니다', []) + '<div class="pf-grid">' + section('의안', null, '') + '</div>';
    var lawName = b.title.replace(/\s*(일부개정법률안|개정법률안|제정법률안|법률안|일부개정령안|개정령안).*$/, '');
    var ledger = (d.orgIssues && d.orgIssues.rows || []).filter(function (r) { return (r[5] || '').indexOf(lawName) >= 0; });
    var stances = (d.stances && d.stances.stances || []).filter(function (s) { return (s.billRef || '').indexOf(lawName) >= 0; });
    var news = (d.news && d.news.articles || []).filter(function (a) { return a.t.indexOf(lawName) >= 0; });
    var clauses = (d.internal && d.internal.clauseBundles && d.internal.clauseBundles.top || []).filter(function (c) { return c[0].indexOf(lawName) >= 0; });
    return head('bill', b.title, [b.stage, b.committee, b.date].filter(Boolean).map(esc).join(' · '),
      [[esc(b.no || '미확인'), '의안번호'], [fmt(ledger.length), '단체 입장 근거'], [fmt(stances.length), '입장 후보'], [fmt(news.length), '뉴스 언급']]) +
      '<div class="pf-grid">' +
      section('기본 정보', null, kv([
        ['의안번호', esc(b.no || '미확인')],
        ['발의·소관', b.proposer ? lawLink(ix, b.proposer) : '미확인'],
        ['상임위·소관', b.committee ? link('committee', b.committee, b.committee) : '미확인'],
        ['단계', esc(b.stage || '미확인')], ['날짜', esc(day(b.date) || '미확인')],
        ['쟁점', (b.issues || []).map(function (i) { return link('issue', i, i); }).join(' ') || '미확인 — 태그 없음'],
        ['태그', (b.tags || []).map(esc).join(' · ')],
        ['원문', b.url ? ext(b.url, host(b.url)) : '미확인']
      ]) + (b.hist && b.hist.length ? '<div class="pf-subsec"><b>단계 이력</b>' + list(b.hist.map(function (h) {
        return esc(day(h.obs)) + ' · ' + esc(h.stage || '') + (h.proc && h.proc !== h.stage ? ' · ' + esc(h.proc) : '');
      })) + '</div>' : '')) +
      section('조항 묶음', clauses.length, list(clauses.map(function (c) {
        return link('clause', c[0], c[0]) + (clauseKw(c[0]) ? ' <span class="cl-kw">(' + esc(clauseKw(c[0])) + ')</span>' : '') + ' <span class="pf-meta">의안 ' + c[1] + '건 · 계류 ' + c[3] + '건</span>';
      }))) +
      section('단체 입장 근거 (법률명 기준)', ledger.length, list(ledger.map(function (r) {
        return orgLink(ix, r[0]) + ' — ' + ledgerItem(ix, r);
      }), 30), '조항 특정 여부는 원문에서 확인해야 합니다.') +
      section('입장 후보', stances.length, list(stances.map(function (s) {
        return orgLink(ix, s.org) + ' — ' + stanceItem(ix, s);
      }), 30)) +
      section('뉴스', news.length, list(news.map(function (a) {
        return newsLink(a) + ' <span class="pf-meta">' + (a.ent || []).map(function (e) { return orgLink(ix, e); }).join(' ') + '</span>' + src(a.url, a.ts);
      }), 30)) +
      section('비용추계', null, d.internal && d.internal.fiscal ?
        '<p>추계는 방향·자릿수 구간·등급으로만 표시합니다. 공식 추계 ' + fmt(d.internal.fiscal.officialCount) + '건, 구간 적중 ' +
        fmt(d.internal.fiscal.validation.inBand) + '/' + fmt(d.internal.fiscal.validation.compared) + '. 이 의안 개별 추계는 공개 스냅샷에 없습니다.</p>' : '') +
      '</div>';
  }

  function renderEvent(ctx, key) {
    var d = ctx.d, ix = ctx.ix;
    var a = ix.newsById[String(key)];
    if (!a) return head('event', key, '사건·행사를 찾지 못했습니다', []) + '<div class="pf-grid">' + section('사건·행사', null, '') + '</div>';
    var related = (d.news.articles || []).filter(function (x) { return x.id !== a.id && x.cl && x.cl === a.cl; });
    return head('event', a.t, [a.e, a.u, a.o, day(a.ts)].filter(Boolean).map(esc).join(' · '),
      [[esc(a.u || ''), '신호 등급'], [fmt(a.sc || 0), '점수'], [fmt(related.length), '같은 사건 기사']]) +
      '<div class="pf-grid">' +
      section('기본 정보', null, kv([
        ['유형', esc(a.e || '미확인')], ['신호 등급', esc(a.u || '미확인')], ['출처 매체', esc(a.o || '미확인')],
        ['일시', esc(String(a.ts || '').replace('T', ' ').slice(0, 16) || '미확인')],
        ['원문', a.url ? ext(a.url, host(a.url)) : '미확인']
      ])) +
      section('쟁점', (a.iss || []).length, chips((a.iss || []).map(function (i) { return chip(link('issue', i, i)); }))) +
      section('등장 단체', (a.ent || []).length, chips((a.ent || []).map(function (e) { return chip(orgLink(ix, e)); }))) +
      section('등장 기업', (a.co || []).length, chips((a.co || []).map(function (c) { return chip(link('company', c, c)); }))) +
      section('확장 엔티티', (a.te || []).length, list((a.te || []).map(function (t) { return esc(t[0]) + ' <span class="pf-meta">' + esc(t[1]) + '</span>'; }))) +
      section('같은 사건 기사', related.length, list(related.map(function (x) {
        return newsLink(x) + ' <span class="pf-meta">' + esc(x.o || '') + '</span>' + src(x.url, x.ts);
      }), 30)) +
      '</div>';
  }

  function renderStatement(ctx, key) {
    var d = ctx.d, ix = ctx.ix;
    var s = (d.stances && d.stances.stances || []).filter(function (x) { return x.id === key; })[0];
    var shift = (d.stances && d.stances.shifts || []).filter(function (x) { return x.id === key; })[0];
    var edges = (d.stmtEdges && d.stmtEdges.edges || []).filter(function (e) { return String(e.sample_id) === String(key); });
    if (s) {
      var sameOrg = (ix.stanceByOrg[s.org] || []).filter(function (x) { return x.id !== s.id; });
      var sameIssue = (ix.stanceByIssue[s.issue] || []).filter(function (x) { return x.id !== s.id; });
      return head('statement', s.subject || s.quote || s.issue, [s.org, LABEL[s.label] || s.label, s.date].filter(Boolean).map(esc).join(' · '),
        [[esc(LABEL[s.label] || s.label), '입장'], [fmt(sameOrg.length), '같은 단체 입장'], [fmt(sameIssue.length), '같은 쟁점 입장']]) +
        '<div class="pf-grid">' +
        section('입장 근거 4요소', null, kv([
          ['단체', orgLink(ix, s.org)], ['쟁점', link('issue', s.issue, s.issue)],
          ['법안·조항 참조', esc(s.billRef || '미확인 — 조항 특정 없음')],
          ['입장', esc(LABEL[s.label] || s.label)], ['날짜', esc(day(s.date) || '미확인')],
          ['원문 인용', esc(s.quote || '미확인')], ['근거', esc(s.basis || '미확인')],
          ['출처', s.url ? ext(s.url, host(s.url)) : '미확인'], ['신뢰도', s.conf != null ? esc(s.conf) : '']
        ])) +
        section('같은 단체 다른 입장', sameOrg.length, list(sameOrg.map(function (x) { return stanceItem(ix, x); }), 30)) +
        section('같은 쟁점 다른 단체', sameIssue.length, list(sameIssue.map(function (x) { return orgLink(ix, x.org) + ' — ' + stanceItem(ix, x); }), 30)) +
        '</div>';
    }
    if (edges.length) {
      var e0 = edges[0];
      return head('statement', e0.issue_bill || ('성명 표본 ' + key), [e0.from_org, e0.date].filter(Boolean).map(esc).join(' · '),
        [[fmt(edges.length), '공동 참여 간선']]) +
        '<div class="pf-grid">' + section('공동 참여 간선', edges.length, list(edges.map(function (e) {
          return orgLink(ix, e.from_org) + ' → ' + orgLink(ix, e.to_org) + ' <span class="pf-meta">' + esc(e.edge_type) + ' · ' + esc(e.issue_bill || '') + '</span>' + src(e.source, e.date);
        })), '공동 참여는 입장 동일이 아닙니다.') + '</div>';
    }
    if (shift) {
      return head('statement', shift.org + ' 입장 반전 후보', esc(shift.issue || ''), [[fmt(shift.days || 0), '간격 일수']]) +
        '<div class="pf-grid">' + section('반전 검수', null, kv([
          ['단체', orgLink(ix, shift.org)], ['쟁점', link('issue', shift.issue, shift.issue)],
          ['이전', esc(LABEL[shift.from.label] || shift.from.label) + ' · ' + esc(day(shift.from.date)) + ' ' + ext(shift.from.url)],
          ['이후', esc(LABEL[shift.to.label] || shift.to.label) + ' · ' + esc(day(shift.to.date)) + ' ' + ext(shift.to.url)]
        ]), '확정·후보·오탐 제외 3단 표기를 따릅니다.') + '</div>';
    }
    return head('statement', key, '성명·입장을 찾지 못했습니다', []) + '<div class="pf-grid">' + section('성명·입장', null, '') + '</div>';
  }

  function renderCommittee(ctx, key) {
    var d = ctx.d, ix = ctx.ix, name = key;
    var hier = (d.hierarchy && d.hierarchy.edges || []).filter(function (e) { return e.child_org === name || e.parent_org === name; });
    var lawmakers = (d.internal && d.internal.lawmakers || []).filter(function (m) { return m.committee === name; });
    var bills = ix.billByCommittee[name] || [];
    var seminar = (d.seminars && d.seminars.byCommittee || []).filter(function (c) { return c.name === name; })[0];
    var witness = (d.witness && d.witness.topAggregate || []).filter(function (w) { return w['위원회'] === name; });
    var parentOrg = hier.filter(function (e) { return e.child_org === name; });
    return head('committee', name, parentOrg.length ? '소속 ' + parentOrg.map(function (e) { return e.parent_org; }).join(', ') : '위원회·협의회',
      [[fmt(lawmakers.length), '의원'], [fmt(bills.length), '의안'], [fmt(witness.length), '증인 쌍 집계행'], [fmt(seminar ? seminar.count : 0), '정책세미나']]) +
      '<div class="pf-grid">' +
      section('소속·위계', hier.length, list(hier.map(function (e) {
        return orgLink(ix, e.parent_org) + ' → ' + (e.child_org === name ? esc(e.child_org) : orgLink(ix, e.child_org)) +
          ' <span class="pf-meta">' + esc(e.hierarchy_type || '') + (e.note ? ' · ' + esc(e.note) : '') + '</span>' + src(e.evidence_url, e.checked_date);
      }))) +
      section('의원', lawmakers.length, list(lawmakers.map(function (m) {
        return lawLink(ix, m.name) + ' <span class="pf-meta">' + esc(m.party) + ' · ' + esc(m.district) + ' · 대표발의 ' + fmt(m.repBillCount) + '</span>';
      }), 40)) +
      section('의안', bills.length, list(bills.map(function (b) {
        return billLink(b) + ' <span class="pf-meta">발의 ' + lawLink(ix, b.proposer) + ' · ' + esc(b.stage || '') + '</span>' + src(b.url, b.date);
      }), 30)) +
      section('증인·참고인·진술인 쌍', witness.length, list(witness.map(function (w) {
        return lawLink(ix, w['의원']) + ' → ' + personLink(w['상대이름']) + ' <span class="pf-meta">' + esc(w['상대구분']) + ' · 질의 ' + esc(w['질의횟수']) + '회</span>' + src('', w['최근일시']);
      }), 30), '질의 태도는 정책 입장이 아닙니다.') +
      section('정책세미나', seminar ? seminar.count : null,
        seminar ? '<p>이 상임위 정책세미나 <b>' + fmt(seminar.count) + '건</b> (전수 23,483건 중). 참석은 입장이 아닙니다.</p>' : '') +
      '</div>';
  }

  var RENDER = { org: renderOrg, lawmaker: renderLawmaker, company: renderCompany, person: renderPerson,
    issue: renderIssue, clause: renderClause, bill: renderBill, event: renderEvent, statement: renderStatement, committee: renderCommittee };

  function parseHash() {
    var h = (location.hash || '').replace(/^#/, '');
    var m = h.match(/^(org|lawmaker|company|person|issue|clause|bill|event|statement|committee)\/(.+)$/);
    if (!m) return null;
    var key = m[2];
    try { key = decodeURIComponent(key); } catch (e) { /* keep raw */ }
    return { type: m[1], key: key };
  }

  function render() {
    var route = parseHash();
    var el = document.getElementById('view-profile');
    if (!route || !el) return false;
    var token = ++TOKEN;
    el.innerHTML = '<div class="pf-loading">프로파일을 불러오는 중… 단체·기업·쟁점·의안 층을 한 번에 모읍니다.</div>';
    loadAll(route.type).then(function (ctx) {
      if (token !== TOKEN) return;
      try {
        el.innerHTML = RENDER[route.type](ctx, route.key);
        if (route.type === 'org' && window.PANSE_ORGNET) { try { window.PANSE_ORGNET.mountProfile(el); } catch (e) { console.error('[panse orgnet]', e); } }
      } catch (err) {
        console.error('[panse profile]', err);
        el.innerHTML = '<div class="pf-loading">프로파일을 그리지 못했습니다. 새로고침해 주세요.</div>';
      }
      window.scrollTo(0, 0);
    }).catch(function (err) {
      console.error('[panse profile load]', err);
      if (token === TOKEN) el.innerHTML = '<div class="pf-loading">데이터를 불러오지 못했습니다. 잠시 후 새로고침해 주세요.</div>';
    });
    return true;
  }

  document.addEventListener('click', function (e) {
    var share = e.target.closest('[data-pf-share]');
    if (share) {
      var url = location.href;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () { share.textContent = '복사됨'; });
      } else { share.textContent = url; }
      return;
    }
    var org = e.target.closest('[data-org]');
    if (org && !e.target.closest('#view-profile')) {
      e.preventDefault(); e.stopPropagation();
      location.hash = 'org/' + enc(org.getAttribute('data-org'));
      return;
    }
    var comp = e.target.closest('[data-comp],[data-org-live-comp]');
    if (comp && !e.target.closest('#view-profile')) {
      e.preventDefault(); e.stopPropagation();
      location.hash = 'company/' + enc(comp.getAttribute('data-comp') || comp.getAttribute('data-org-live-comp'));
    }
  }, true);

  window.PANSE_PROFILE = { parseHash: parseHash, render: render, link: link };
})();
