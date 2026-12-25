/* 판세 메인: 기업 × 정부 × 의회 삼각 매핑 스트립 (2026-12-25)
   단체는 기업이 손대는 통로다. 축별 간선 수와 빈 층을 표로 보여준다. */
(function () {
  var host = document.getElementById('triangle-strip');
  if (!host) return;
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(n) { return Number(n || 0).toLocaleString('ko-KR'); }
  fetch('data/triangle.json?v=' + (window.PANSE_V || ''))
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      var rows = d.axes.map(function (ax) {
        var layers = ax.layers.map(function (l) {
          return '<tr><td>' + esc(l.name) + '</td><td style="text-align:right;font-variant-numeric:tabular-nums">' +
            num(l.count) + '</td><td>' + esc(l.note) + '</td></tr>';
        }).join('');
        return '<div style="flex:1 1 260px;min-width:240px">' +
          '<div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:2px solid currentColor;padding-bottom:4px">' +
          '<strong>' + esc(ax.label) + '</strong>' +
          '<span style="font-variant-numeric:tabular-nums"><strong>' + num(ax.edges) + '</strong> 간선 · ' + esc(ax.status) + '</span></div>' +
          '<table style="width:100%;border-collapse:collapse;font-size:13px;line-height:1.45">' + layers + '</table></div>';
      }).join('');
      host.innerHTML =
        '<div style="max-width:1200px;margin:0 auto;padding:18px 20px 6px">' +
        '<div style="font-size:12px;letter-spacing:.14em;opacity:.65">메인 매핑 · ' + esc(d.generatedAt) + ' 실측</div>' +
        '<h2 style="margin:4px 0 2px;font-size:22px">' + esc(d.title) + '</h2>' +
        '<p style="margin:0 0 12px;opacity:.8;font-size:14px">' + esc(d.rule) + '</p>' +
        '<div style="display:flex;gap:22px;flex-wrap:wrap">' + rows + '</div>' +
        '<p style="margin:10px 0 0;font-size:13px;opacity:.75">빈 층: ' + d.gaps.map(esc).join(' · ') + '</p>' +
        '</div>';
    })
    .catch(function () { host.innerHTML = ''; });
})();
