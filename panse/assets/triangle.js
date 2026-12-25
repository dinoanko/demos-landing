/* 판세 메인: 기업 × 단체 × 정부 × 의회 네 축 매핑 스트립 (2026-12-25 정정)
   단체는 통로가 아니라 동등한 축이다. 여섯 쌍 간선 수와 빈 층을 표로 보여준다.
   데이터: data/quad.json (후보층은 라이브 간선 수와 합산하지 않는다). */
(function () {
  var host = document.getElementById('triangle-strip');
  if (!host) return;
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(n) { return Number(n || 0).toLocaleString('ko-KR'); }
  fetch('data/quad.json?v=' + (window.PANSE_V || ''))
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      var rows = (d.pairs || []).map(function (p) {
        var empty = Number(p.edges || 0) === 0;
        return '<tr' + (empty ? ' style="opacity:.65"' : '') + '>' +
          '<td style="padding:6px 8px 6px 0;white-space:nowrap"><strong>' + esc(p.label) + '</strong></td>' +
          '<td style="padding:6px 8px;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap"><strong>' + num(p.edges) + '</strong> 간선</td>' +
          '<td style="padding:6px 8px;white-space:nowrap">' + esc(p.status) + '</td>' +
          '<td style="padding:6px 0 6px 8px">' + esc(p.note) + '</td></tr>';
      }).join('');
      var cand = d.candidateLayer20261225;
      var candHtml = '';
      if (cand) {
        candHtml = '<p style="margin:10px 0 0;font-size:13px;opacity:.75">승격 후보층(라이브 간선 수와 합산 금지): ' +
          '단체 ↔ 의회 ' + num(cand['org-assembly']) + ' · 기업 ↔ 의회 ' + num(cand['company-assembly']) +
          ' · 정부 ↔ 의회 ' + num(cand['gov-assembly']) + ' 고유 쌍. ' + esc(cand.note) + '</p>';
      }
      var dl = d.displayLayers, dlHtml = '';
      if (dl && dl.layers) {
        var colors = { 'contact': '#2563eb', 'contact-sub': '#7c3aed', 'fiscal': '#b45309' };
        dlHtml = '<div style="margin:12px 0 0;font-size:13px;line-height:1.5">' +
          '<strong>빈 층 층별 표기</strong> <span style="opacity:.75">(' + esc(dl.asOf) + ' · ' + esc(dl.rule) + ')</span>' +
          dl.layers.map(function (L) {
            return '<div style="border-left:3px solid ' + (colors[L.kind] || '#888') + ';padding:4px 0 4px 10px;margin-top:6px">' +
              esc(L.label) + '<br><strong>단체 ↔ 정부 ' + num(L['org-gov']) + '쌍 · 기업 ↔ 정부 ' + num(L['company-gov']) + '쌍</strong>' +
              ' <span style="opacity:.75">' + esc(L.note) + '</span></div>';
          }).join('') + '</div>';
      }
      host.innerHTML =
        '<div style="max-width:1200px;margin:0 auto;padding:18px 20px 6px">' +
        '<div style="font-size:12px;letter-spacing:.14em;opacity:.65">메인 매핑 · ' + esc(d.generatedAt) + ' 실측</div>' +
        '<h2 style="margin:4px 0 2px;font-size:22px">' + esc(d.title) + '</h2>' +
        '<p style="margin:0 0 12px;opacity:.8;font-size:14px">' + esc(d.rule) + '</p>' +
        '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px;line-height:1.45">' +
        '<thead><tr style="border-bottom:2px solid currentColor;text-align:left">' +
        '<th style="padding:4px 8px 4px 0">쌍</th><th style="padding:4px 8px;text-align:right">간선</th>' +
        '<th style="padding:4px 8px">상태</th><th style="padding:4px 0 4px 8px">근거·빈 층 사유</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div>' +
        candHtml + dlHtml +
        '</div>';
    })
    .catch(function () { host.innerHTML = ''; });
})();
