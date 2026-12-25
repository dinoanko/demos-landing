/* 판세 돈 내고 볼 인사이트 10 — 메인 첫 화면 */
(function () {
  'use strict';
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  var css = '.pi-sec{max-width:1240px;margin:0 auto;padding:28px 20px 8px}' +
    '.pi-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:12px;margin-bottom:6px}' +
    '.pi-head h2{margin:0;font-size:26px;letter-spacing:-.02em}.pi-head p{margin:0;color:#5b5648;font-size:14px}' +
    '.pi-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;margin-top:16px}' +
    '.pi-card{border:1px solid #ddd6c8;background:#fffdf7;padding:16px;display:flex;flex-direction:column;gap:8px}' +
    '.pi-top{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#766F62}' +
    '.pi-grade{font-weight:800;padding:2px 8px;border:1px solid #111315}.pi-grade.a{background:#0E7A5F;color:#fff;border-color:#0E7A5F}' +
    '.pi-grade.b{background:#F3E9CF}.pi-grade.c{background:#fff;color:#BE2E1E;border-color:#BE2E1E}' +
    '.pi-card h3{margin:0;font-size:18px;line-height:1.35;letter-spacing:-.01em}' +
    '.pi-q{font-size:14px;color:#333}.pi-nums{font-size:14px;line-height:1.55;background:#fff;border-left:3px solid #BE2E1E;padding:8px 10px}' +
    '.pi-why{font-size:13px;color:#444;line-height:1.55}.pi-caveat{font-size:12px;color:#766F62;line-height:1.5}' +
    '.pi-foot{margin-top:auto;display:flex;justify-content:space-between;gap:10px;font-size:12px;color:#766F62;border-top:1px dotted #ddd6c8;padding-top:10px}' +
    '.pi-foot a{color:#111315;font-weight:700;text-decoration:none}.pi-foot a:hover{text-decoration:underline}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  function gradeCls(g) { return g.charAt(0) === 'A' ? 'a' : g.charAt(0) === 'B' ? 'b' : 'c'; }
  fetch('data/pay-insights.json' + (window.PANSE_V ? '?v=' + window.PANSE_V : '')).then(function (r) { return r.json(); }).then(function (d) {
    var sec = document.createElement('section');
    sec.className = 'pi-sec'; sec.id = 'pay-insights';
    sec.setAttribute('aria-label', '돈 내고 볼 인사이트 10');
    var cards = d.items.map(function (it) {
      return '<article class="pi-card"><div class="pi-top"><span>INSIGHT ' + it.n + ' · 돈 낼 사람: ' + esc(it.payer) + '</span>' +
        '<span class="pi-grade ' + gradeCls(it.grade) + '">' + esc(it.grade) + '</span></div>' +
        '<h3>' + esc(it.title) + '</h3><div class="pi-q">첫 질문 — ' + esc(it.q) + '</div>' +
        '<div class="pi-nums">' + esc(it.nums) + '</div><div class="pi-why">' + esc(it.why) + '</div>' +
        '<div class="pi-caveat">주의: ' + esc(it.caveat) + '</div>' +
        '<div class="pi-foot"><span>' + esc(it.src) + '</span><a href="' + esc(it.link) + '">' + esc(it.linkLabel) + ' →</a></div></article>';
    }).join('');
    sec.innerHTML = '<div class="pi-head"><h2>돈 내고 볼 인사이트 10</h2><p>' + esc(d.note) + ' 기준일 ' + esc(d.generatedAt) + '</p></div><div class="pi-grid">' + cards + '</div>';
    /* 2026-12-26: 메인 첫 화면을 정돈된 브리핑으로 바꾸면서 '돈 내고 볼 인사이트 10'은 ⑥ 횡단 분석(view-insights) 안으로 이동 */
    var ins = document.getElementById('view-insights');
    if (ins) {
      var head = ins.querySelector('.view-head');
      if (head && head.nextSibling) ins.insertBefore(sec, head.nextSibling); else ins.insertBefore(sec, ins.firstChild);
    } else {
      var nav = document.getElementById('viewtabs');
      if (nav && nav.parentNode) nav.parentNode.insertBefore(sec, nav);
    }
  }).catch(function () {});
})();
