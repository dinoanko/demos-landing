/* 판세 BGOV 벤치마크 층 (2026-12-25)
   Bloomberg Government 기능의 한국판: 뉴스 얼굴 / 입법 추적·알림 / 디렉토리 /
   지출 인텔리전스(빈칸+사유) / 워크스페이스 / 출처 붙은 AI 질의(추출형).
   원칙: 출처·날짜 없는 값은 빈칸, 개인 연락처 P2 이상 미수록, 합산 점수 없음. */
(function () {
'use strict';
var CACHE = {};
function load(name) {
  if (!CACHE[name]) CACHE[name] = fetch('data/' + name + '.json' + (window.PANSE_V ? '?v=' + window.PANSE_V : ''), { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(name + ' ' + r.status); return r.json(); });
  return CACHE[name];
}
function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
function safeUrl(u) { u = String(u || ''); return /^https?:\/\//i.test(u) ? u : '#'; }
function store(key, fallback) { try { var v = JSON.parse(localStorage.getItem(key) || 'null'); return v == null ? fallback : v; } catch (e) { return fallback; } }
function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) {} }
function card(t, body, note) {
  return '<section class="mg-card bg-card"><h3>' + esc(t) + '</h3>' + body +
    (note ? '<p class="mg-note">' + note + '</p>' : '') + '</section>';
}
function srcLink(url, label) {
  if (!url || url === '#') return '<span class="mg-chip">출처 미확인</span>';
  return '<a href="' + esc(safeUrl(url)) + '" target="_blank" rel="noopener">' + esc(label || '원문') + '</a>';
}

/* ---------- 1. 뉴스 얼굴: 히어로 아래 전면 스트립 ---------- */
function frontPage() {
  var hero = document.querySelector('.hero');
  if (!hero || document.getElementById('bg-front')) return;
  var el = document.createElement('section');
  el.id = 'bg-front'; el.className = 'bg-front';
  el.setAttribute('aria-label', '오늘의 판세 전면');
  el.innerHTML = '<div class="bg-front-inner"><p class="mg-note">전면을 불러오는 중…</p></div>';
  hero.parentNode.insertBefore(el, hero.nextSibling);
  Promise.all([load('news'), load('insights'), load('meta')]).then(function (a) {
    var arts = (a[0].articles || []).filter(function (x) { return x.u === 'High'; })
      .sort(function (x, y) { return String(y.ts).localeCompare(String(x.ts)); }).slice(0, 5);
    var kpis = (a[1].kpis || []).slice(0, 3);
    var snap = (a[2] && a[2].snapshotLabel) || '';
    el.innerHTML = '<div class="bg-front-inner">'
      + '<div class="bg-front-head"><span class="bg-eyebrow">오늘의 전면 · 뉴스가 얼굴, 데이터가 뒷단</span>'
      + '<span class="mg-chip">스냅샷 ' + esc(snap) + '</span></div>'
      + '<div class="bg-front-grid"><ol class="bg-headlines">'
      + arts.map(function (x) {
          return '<li><a href="' + esc(safeUrl(x.url)) + '" target="_blank" rel="noopener">' + esc(x.t) + '</a>'
            + '<span>' + esc(x.o || '') + ' · ' + esc(String(x.ts || '').slice(0, 10)) + ' · High</span></li>';
        }).join('')
      + '</ol><div class="bg-front-kpis">'
      + kpis.map(function (k) { return '<div><b>' + esc(k.v) + '</b><span>' + esc(k.l) + '</span><small>' + esc(k.s || '') + '</small></div>'; }).join('')
      + '<a class="bg-front-more" href="#insights">횡단 분석 전체 보기 →</a>'
      + '<a class="bg-front-more" href="#bgov">입법 추적·디렉토리·AI 질의 →</a>'
      + '</div></div></div>';
  }).catch(function () { el.innerHTML = '<div class="bg-front-inner"><p class="mg-note">전면 데이터를 불러오지 못했습니다.</p></div>'; });
}

/* ---------- 2. 입법 추적 타임라인 + 알림 구독(로컬) ---------- */
var SUB_KEY = 'panse_bgov_subs_v1';
function stageKind(s) {
  s = String(s || '');
  // 2026-12-26: '위원회:대안반영폐기(2026-12-21)' 처럼 날짜별로 쪼개진 행을 한 줄 '대안반영폐기 (흡수)'로 통합
  if (s.indexOf('대안반영폐기') >= 0) return '대안반영폐기 (흡수)';
  if (s.indexOf('입법예고') === 0) return '입법예고';
  if (s.indexOf('계류') === 0) return '상임위 계류';
  if (s.indexOf('본회의') === 0) return '본회의 (수정·원안가결)';
  if (s.indexOf('처리') === 0) return '처리 완료 (원안·수정·철회)';
  if (s.indexOf('위원회:') === 0) return '위원회 단계';
  if (s.indexOf('시드') === 0) return '과거 이력 시드';
  return s || '미확인';
}
function daanBreak(bills) {
  var bySrc = {}, byDate = {};
  bills.forEach(function (b) {
    var s = String(b.stage || '');
    if (s.indexOf('대안반영폐기') < 0) return;
    var src = s.indexOf('위원회:') === 0 ? '위원회 단계' : '처리 단계';
    bySrc[src] = (bySrc[src] || 0) + 1;
    var m = s.match(/\((\d{4}-\d{2}-\d{2})\)/);
    if (m) byDate[m[1]] = (byDate[m[1]] || 0) + 1;
  });
  return { bySrc: bySrc, byDate: byDate };
}
function billRow(b) {
  var hist = (b.hist || []).slice().sort(function (x, y) { return String(x.obs).localeCompare(String(y.obs)); });
  var tl = hist.length
    ? '<ol class="bg-timeline">' + hist.map(function (h) {
        return '<li><b>' + esc(h.stage || h.proc || '') + '</b><span>' + esc(String(h.obs || '').slice(0, 10))
          + (h.note ? ' · ' + esc(h.note) : '') + '</span> ' + srcLink(h.url, '단계 원문') + '</li>';
      }).join('') + '</ol>'
    : '<p class="mg-note">단계 이력 미수집 — 현재 단계만 표시합니다.</p>';
  return '<details class="bg-bill"><summary><b>' + esc(b.title) + '</b> '
    + '<span class="mg-chip">' + esc(stageKind(b.stage)) + '</span> <span class="mg-chip">' + esc(b.stage || '') + '</span>'
    + '<span class="bg-bill-meta">' + esc(b.proposer || '') + ' · ' + esc(b.committee || '') + ' · ' + esc(b.date || '날짜 미확인') + '</span></summary>'
    + tl + '<p>' + srcLink(b.url, '의안 원문') + ' <a class="pf-link" href="#bill/' + encodeURIComponent(b.id || b.title) + '">의안 프로파일</a></p></details>';
}
function renderTracking(el, bills) {
  var subs = store(SUB_KEY, []);
  var byKind = {};
  bills.forEach(function (b) { var k = stageKind(b.stage); byKind[k] = (byKind[k] || 0) + 1; });
  var max = Math.max.apply(null, Object.keys(byKind).map(function (k) { return byKind[k]; }).concat([1]));
  var dn = daanBreak(bills);
  function mgRow(k) {
    return '<span>' + esc(k) + '</span><i><b style="width:' + Math.round(byKind[k] / max * 100) + '%"></b></i><em>' + fmt(byKind[k]) + '</em>';
  }
  var dist = Object.keys(byKind).sort(function (x, y) { return byKind[y] - byKind[x]; }).map(function (k) {
    if (k === '대안반영폐기 (흡수)') {
      var dates = Object.keys(dn.byDate).sort(function (a, b) { return String(b).localeCompare(String(a)); });
      var srcs = Object.keys(dn.bySrc).map(function (s) { return '<span class="mg-chip">' + esc(s) + ' ' + fmt(dn.bySrc[s]) + '</span>'; }).join(' ');
      return '<details class="mg-dn"><summary class="mg-row">' + mgRow(k) + '</summary>' +
        '<div class="mg-dn-body">' + srcs +
        ' <span class="mg-note">날짜별(상위 8): ' + dates.slice(0, 8).map(function (d) { return esc(d) + ' ' + fmt(dn.byDate[d]); }).join(' · ') +
        (dates.length > 8 ? ' …' : '') + '</span></div></details>';
    }
    return '<div class="mg-row">' + mgRow(k) + '</div>';
  }).join('');
  function matched() {
    if (!subs.length) return [];
    return bills.filter(function (b) {
      var hay = (b.title + ' ' + (b.proposer || '') + ' ' + (b.committee || '') + ' ' + (b.issues || []).join(' ')).toLowerCase();
      return subs.some(function (s) { return hay.indexOf(String(s).toLowerCase()) >= 0; });
    }).sort(function (x, y) { return String(y.date).localeCompare(String(x.date)); }).slice(0, 30);
  }
  function draw() {
    var m = matched();
    el.innerHTML =
      card('입법 추적 — 발의부터 처리까지', dist,
        '의안 ' + fmt(bills.length) + '건 단계 분포. 대안반영폐기는 날짜별로 쪼개지 않고 <b>대안반영폐기 (흡수) 한 줄</b>로 합쳐 읽습니다(행을 누르면 처리·위원회 단계와 날짜별 내역 펼침). 교착이 아니라 흡수입니다. 법률 단위 통계는 기술적 통계입니다.')
      + card('내 알림 구독 (이 브라우저에만 저장)',
        '<div class="mg-controls"><input id="bg-sub-q" placeholder="키워드 · 상임위 · 발의자 (예: 정무위원회, 플랫폼)">'
        + '<button id="bg-sub-add" type="button">구독 추가</button></div>'
        + '<p>' + (subs.length ? subs.map(function (s, i) {
            return '<span class="mg-chip">' + esc(s) + ' <button type="button" data-unsub="' + i + '" aria-label="구독 해제">×</button></span> ';
          }).join('') : '<span class="mg-note">구독이 없습니다. 키워드를 넣으면 맞는 의안이 아래에 모입니다.</span>') + '</p>'
        + '<div id="bg-sub-hits">' + (subs.length
            ? (m.length ? m.map(billRow).join('') : '<p class="mg-note">구독과 맞는 의안이 없습니다.</p>')
            : '') + '</div>',
        '서버 없는 정적 웹앱이라 실시간 푸시는 없습니다. 스냅샷 갱신 때 이 화면에서 다시 대조합니다.')
      + card('최근 단계 변화 의안',
        bills.filter(function (b) { return (b.hist || []).length > 1; })
          .sort(function (x, y) { return String(y.date).localeCompare(String(x.date)); }).slice(0, 15).map(billRow).join('')
          || '<p class="mg-note">단계 이력이 2건 이상인 의안이 없습니다.</p>',
        '타임라인은 수집 관측 시점 기준입니다. 단계 원문 링크가 기준입니다.');
    var add = document.getElementById('bg-sub-add');
    if (add) add.onclick = function () {
      var v = document.getElementById('bg-sub-q').value.trim();
      if (!v || subs.indexOf(v) >= 0) return;
      subs.push(v); save(SUB_KEY, subs); draw();
    };
    el.querySelectorAll('[data-unsub]').forEach(function (btn) {
      btn.onclick = function () { subs.splice(+btn.getAttribute('data-unsub'), 1); save(SUB_KEY, subs); draw(); };
    });
  }
  draw();
}

/* ---------- 3. 디렉토리 검색 강화 ---------- */
function renderDirectory(el, people, internal) {
  var rows = (people.people || []).map(function (r) {
    return { org: r[0], name: r[1], title: r[2], kind: r[3], prev: r[4], url: r[7], date: r[8], src: r[9] };
  });
  var lawmakers = (internal.lawmakers || []).map(function (m) {
    return { org: m.party, name: m.name, title: m.committee, kind: '국회의원', prev: m.district, url: '', date: '', src: '내부 DB 스냅샷', id: m.id };
  });
  var all = lawmakers.concat(rows);
  el.innerHTML = card('디렉토리 — 의원 · 단체 사람 통합 검색',
    '<div class="mg-controls"><input id="bg-dir-q" type="search" placeholder="이름 · 소속 · 직위 · 상임위 검색" aria-label="디렉토리 검색"></div>'
    + '<div id="bg-dir-out"></div>',
    'BGOV 디렉토리는 매일 갱신되지만 판세는 스냅샷 기준입니다. 개인 연락처 P2 이상은 싣지 않고, 출처·확인일이 없는 행은 그 사실을 표시합니다.');
  function draw(q) {
    q = String(q || '').toLowerCase();
    var hits = all.filter(function (r) {
      return !q || (r.name + ' ' + r.org + ' ' + r.title + ' ' + r.kind).toLowerCase().indexOf(q) >= 0;
    }).slice(0, 50);
    document.getElementById('bg-dir-out').innerHTML =
      '<p class="mg-note">전체 ' + fmt(all.length) + '행 중 ' + hits.length + '행 표시 (의원 ' + fmt(lawmakers.length) + ' · 단체 사람 ' + fmt(rows.length) + ')</p>'
      + '<table class="mg-table"><tr><th>이름</th><th>소속</th><th>직위·상임위</th><th>구분</th><th>출처·확인일</th></tr>'
      + hits.map(function (r) {
          var name = r.id != null
            ? '<a class="pf-link" href="#lawmaker/' + r.id + '">' + esc(r.name) + '</a>'
            : '<a class="pf-link" href="#person/' + encodeURIComponent(r.name) + '">' + esc(r.name) + '</a>';
          return '<tr><td><b>' + name + '</b></td><td>' + esc(r.org || '') + '</td><td>' + esc(r.title || '')
            + (r.prev ? ' <span class="mg-chip">' + esc(r.prev) + '</span>' : '') + '</td><td>' + esc(r.kind || '')
            + '</td><td>' + (r.url ? srcLink(r.url, r.src || '출처') : esc(r.src || '출처 미확인'))
            + (r.date ? ' · ' + esc(r.date) : ' · 날짜 미확인') + '</td></tr>';
        }).join('') + '</table>';
  }
  draw('');
  document.getElementById('bg-dir-q').addEventListener('input', function (e) { draw(e.target.value.trim()); });
}

/* ---------- 4. 지출 인텔리전스: 빈칸 + 사유 + 인접 층 ---------- */
function renderSpending(el, sponsor) {
  var edges = (sponsor && sponsor.edges) || [];
  var disclosed = edges.filter(function (e) { return e.amount_krw; });
  el.innerHTML = card('지출 인텔리전스 — 예산 요구부터 계약까지',
    '<p class="mg-big">나라장터 층: 미수집 (빈칸)</p>'
    + '<p>BGOV 지출 층에 해당하는 한국 원천은 나라장터 입찰·낙찰·계약입니다. 공공데이터포털 활용신청이 끝나지 않아 '
    + '표본조차 적재하지 않았습니다. 없는 숫자를 만들지 않습니다.</p>'
    + '<table class="mg-table"><tr><th>연결 예정 필드</th><th>원천</th><th>상태</th></tr>'
    + '<tr><td>입찰공고 · 기초금액 · 수요기관</td><td>나라장터 입찰공고 API</td><td>활용신청 대기</td></tr>'
    + '<tr><td>낙찰 업체 · 낙찰금액 · 낙찰률</td><td>나라장터 낙찰정보 API</td><td>활용신청 대기</td></tr>'
    + '<tr><td>계약금액 · 사업자등록번호</td><td>나라장터 계약정보 API</td><td>활용신청 대기</td></tr>'
    + '<tr><td>행사 용역 필터 (세부품명 8014198901)</td><td>조회기간 7일 제한 → 매일 증분 필요</td><td>설계 완료</td></tr></table>',
    '조회기간이 7일로 제한돼 매일 증분 수집이 전제입니다. 운영계정 트래픽 증액도 필요합니다.')
    + card('인접 층 — 후원·협찬·MOU 간선 표본',
      '<p class="mg-big">' + fmt(edges.length) + '건 · 금액 공개 ' + fmt(disclosed.length) + '건</p>'
      + '<ul>' + edges.slice(0, 9).map(function (e) {
          return '<li><b>' + esc(e.counterparty || '') + '</b> → ' + esc(e.org || '') + ' <span class="mg-chip">'
            + esc(e.edge_type || '') + '</span> ' + esc(e.date || '날짜 미확인')
            + (e.amount_krw ? ' · ' + fmt(e.amount_krw) + '원 (공개)' : ' · 금액 비공개')
            + (e.intermediary ? ' · 경유 ' + esc(e.intermediary) : '') + ' ' + srcLink(e.source_url, '출처') + '</li>';
        }).join('') + '</ul>',
      '후원 기업 입장을 단체 입장으로 단정하지 않습니다. 경유기관을 빼면 중복 계상이 됩니다.');
}

/* ---------- 5. 워크스페이스 확장: 보드 ---------- */
var BOARD_KEY = 'panse_bgov_boards_v1';
function renderBoards(el) {
  var boards = store(BOARD_KEY, []);
  function draw() {
    el.innerHTML = card('워크스페이스 — 보드 (내 작업실 확장)',
      '<div class="mg-controls"><input id="bg-board-name" placeholder="새 보드 이름 (예: 플랫폼법 대응)">'
      + '<button id="bg-board-add" type="button">보드 만들기</button>'
      + '<button id="bg-board-export" type="button">JSON 내보내기</button>'
      + '<label class="mg-chip">JSON 가져오기 <input id="bg-board-import" type="file" accept="application/json" hidden></label></div>'
      + (boards.length ? boards.map(function (b, bi) {
          return '<div class="bg-board"><h4>' + esc(b.name) + ' <span class="mg-chip">' + b.items.length + '건</span> '
            + '<button type="button" data-board-del="' + bi + '">보드 삭제</button></h4>'
            + '<ul>' + b.items.map(function (it, ii) {
                return '<li>' + esc(it.text) + ' <span class="mg-chip">' + esc(it.at) + '</span> '
                  + '<button type="button" data-item-del="' + bi + ':' + ii + '">삭제</button></li>';
              }).join('') + '</ul>'
            + '<div class="mg-controls"><input data-board-input="' + bi + '" placeholder="항목 추가 (단체 · 쟁점 · 메모, 개인 연락처 금지)">'
            + '<button type="button" data-board-item="' + bi + '">추가</button></div></div>';
        }).join('') : '<p class="mg-note">보드가 없습니다. 쟁점별로 단체·의안·메모를 모아 두는 자리입니다.</p>'),
      '서버 없는 정적 웹앱이라 보드는 이 브라우저에만 저장됩니다. 팀 공유는 JSON 내보내기·가져오기로 합니다.');
    document.getElementById('bg-board-add').onclick = function () {
      var v = document.getElementById('bg-board-name').value.trim(); if (!v) return;
      boards.unshift({ name: v, items: [] }); save(BOARD_KEY, boards); draw();
    };
    document.getElementById('bg-board-export').onclick = function () {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(boards, null, 2)], { type: 'application/json' }));
      a.download = 'panse-boards.json'; a.click();
    };
    document.getElementById('bg-board-import').onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      f.text().then(function (t) {
        try { var v = JSON.parse(t); if (Array.isArray(v)) { boards = v; save(BOARD_KEY, boards); draw(); } } catch (err) {}
      });
    };
    el.querySelectorAll('[data-board-del]').forEach(function (btn) {
      btn.onclick = function () { boards.splice(+btn.getAttribute('data-board-del'), 1); save(BOARD_KEY, boards); draw(); };
    });
    el.querySelectorAll('[data-board-item]').forEach(function (btn) {
      btn.onclick = function () {
        var bi = +btn.getAttribute('data-board-item');
        var input = el.querySelector('[data-board-input="' + bi + '"]');
        var v = input.value.trim(); if (!v) return;
        boards[bi].items.unshift({ text: v, at: new Date().toISOString().slice(0, 10) });
        save(BOARD_KEY, boards); draw();
      };
    });
    el.querySelectorAll('[data-item-del]').forEach(function (btn) {
      btn.onclick = function () {
        var p = btn.getAttribute('data-item-del').split(':');
        boards[+p[0]].items.splice(+p[1], 1); save(BOARD_KEY, boards); draw();
      };
    });
  }
  draw();
}

/* ---------- 6. AI 질의: 추출형, 출처 링크 필수 ---------- */
function renderAsk(el) {
  el.innerHTML = card('판세 AI 질의 — 출처 붙은 추출 답변',
    '<div class="mg-controls"><input id="bg-ask-q" placeholder="예: 플랫폼, 정무위원회, 대한의사협회, 특사경">'
    + '<button id="bg-ask-go" type="button">질의</button></div><div id="bg-ask-out">'
    + '<p class="mg-note">뉴스·의안·입장·디렉토리 JSON을 검색해 근거 문장과 원문 링크만 모아 답합니다. '
    + '생성형 요약이 아니며, 근거가 없으면 없다고 답합니다.</p></div>',
    'BGOV AI는 기사·입법·지출 기록에서 출처 링크와 함께 답합니다. 판세는 지출 층이 비어 있어 그 범위는 답하지 않습니다.');
  function ask() {
    var q = document.getElementById('bg-ask-q').value.trim();
    var out = document.getElementById('bg-ask-out');
    if (!q) return;
    out.innerHTML = '<p class="mg-note">검색 중…</p>';
    Promise.all([load('news'), load('bills'), load('stances')]).then(function (a) {
      var ql = q.toLowerCase();
      function hit(s) { return String(s || '').toLowerCase().indexOf(ql) >= 0; }
      var news = (a[0].articles || []).filter(function (x) { return hit(x.t) || hit((x.ent || []).join(' ')) || hit((x.iss || []).join(' ')); })
        .sort(function (x, y) { return String(y.ts).localeCompare(String(x.ts)); }).slice(0, 5);
      var bills = (a[1].bills || []).filter(function (b) { return hit(b.title) || hit(b.proposer) || hit(b.committee); })
        .sort(function (x, y) { return String(y.date).localeCompare(String(x.date)); }).slice(0, 5);
      var stances = (a[2].stances || []).filter(function (s) { return hit(s.org) || hit(s.issue) || hit(s.quote) || hit(s.billRef); })
        .sort(function (x, y) { return String(y.date).localeCompare(String(x.date)); }).slice(0, 5);
      if (!news.length && !bills.length && !stances.length) {
        out.innerHTML = '<p><b>근거 없음.</b> “' + esc(q) + '”에 맞는 뉴스·의안·입장이 스냅샷에 없습니다. 추측으로 답하지 않습니다.</p>';
        return;
      }
      out.innerHTML =
        '<p>“<b>' + esc(q) + '</b>” 근거 — 뉴스 ' + news.length + ' · 의안 ' + bills.length + ' · 입장 ' + stances.length + '건 (상위 표본)</p>'
        + (news.length ? '<h4>뉴스</h4><ul>' + news.map(function (x) {
            return '<li><a href="' + esc(safeUrl(x.url)) + '" target="_blank" rel="noopener">' + esc(x.t) + '</a> <span class="mg-chip">'
              + esc(x.o || '') + ' · ' + esc(String(x.ts || '').slice(0, 10)) + '</span></li>';
          }).join('') + '</ul>' : '')
        + (bills.length ? '<h4>의안</h4>' + bills.map(billRow).join('') : '')
        + (stances.length ? '<h4>입장</h4><ul>' + stances.map(function (s) {
            return '<li><b>' + esc(s.org || '') + '</b> <span class="mg-chip">' + esc(s.label || '') + '</span> '
              + esc(s.quote || s.subject || '') + ' ' + srcLink(s.url, '원문') + ' <span class="mg-chip">' + esc(s.date || '날짜 미확인') + '</span></li>';
          }).join('') + '</ul>' : '')
        + '<p class="mg-note">입장 후보는 자동 추출·검수 필요 표시가 붙은 층입니다. 공동 참여·언급을 입장으로 단정하지 않습니다.</p>';
    }).catch(function () { out.innerHTML = '<p class="mg-note">데이터를 불러오지 못했습니다.</p>'; });
  }
  document.getElementById('bg-ask-go').onclick = ask;
  document.getElementById('bg-ask-q').addEventListener('keydown', function (e) { if (e.key === 'Enter') ask(); });
}

/* ---------- 탭 본체 ---------- */
var INITED = false;
function render(el) {
  if (!el || INITED) return;
  INITED = true;
  el.innerHTML = '<div id="bg-ask"></div><div class="mg-grid" id="bg-track"></div>'
    + '<div id="bg-dir"></div><div class="mg-grid" id="bg-spend"></div><div id="bg-boards"></div>'
    + '<section class="mg-card bg-card"><h3>구현하지 못한 BGOV 기능과 사유</h3><ul>'
    + '<li>실시간 알림 푸시 — 서버 없는 정적 웹앱. 구독은 로컬 저장 + 스냅샷 대조로 대체.</li>'
    + '<li>디렉토리 매일 갱신 — 원천 수집 파이프라인 스냅샷 주기에 종속. 확인일 표기로 대체.</li>'
    + '<li>지출 전수 (예산→계약) — 나라장터 활용신청 미완료. 빈칸+스키마로 표시.</li>'
    + '<li>생성형 AI 답변 — 추출형 질의로 대체. 근거 없으면 답하지 않음.</li>'
    + '<li>팀 워크스페이스 공유 — 로컬 보드 + JSON 내보내기·가져오기로 대체.</li>'
    + '</ul></section>';
  renderAsk(document.getElementById('bg-ask'));
  renderBoards(document.getElementById('bg-boards'));
  load('bills').then(function (d) { renderTracking(document.getElementById('bg-track'), d.bills || []); });
  Promise.all([load('people'), load('internal')]).then(function (a) {
    renderDirectory(document.getElementById('bg-dir'), a[0], a[1]);
  });
  load('sponsor-edges').then(function (d) { renderSpending(document.getElementById('bg-spend'), d); })
    .catch(function () { renderSpending(document.getElementById('bg-spend'), null); });
}
window.PANSE_BGOV = { render: render };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', frontPage);
else frontPage();
})();
