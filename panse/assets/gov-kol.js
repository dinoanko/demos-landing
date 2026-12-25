(function(){
  function esc(s){return String(s||"").replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  fetch("data/gov-kol.json").then(function(r){return r.json();}).then(function(d){
    var host=document.getElementById("view-people"); if(!host) return;
    var cur=d.people.filter(function(p){return p.layer==="현직"||p.layer==="현직-실무";});
    var work=cur.filter(function(p){return p.layer==="현직-실무";}).length;
    var vac=d.people.filter(function(p){return p.layer==="공석";});
    var former=d.people.filter(function(p){return p.layer==="전관";}).length;
    var byOrg={}; cur.forEach(function(p){(byOrg[p.org]=byOrg[p.org]||[]).push(p);});
    var orgs=Object.keys(byOrg).sort(function(a,b){return byOrg[b].length-byOrg[a].length||a.localeCompare(b,"ko");});
    var html='<div class="gov-kol"><h3>정부측 KOL — 현직 '+cur.length+'명</h3>'
      +'<p>대통령실·국무총리실·19부 장관차관·6처·19청·위원회·규제기관·공공기관장 + 실무 디렉팅 층(수석·비서관·실장·국장·핵심 과장) '+work+'명. 기준일 '+esc(d.stats.generatedAt)+' · 출처 있는 현직 '+d.stats.current_with_source+'/'+d.stats.current_total+' · 공석 '+vac.length+'자리 · 전관 층 '+former+'명 분리</p>'
      +'<table><thead><tr><th>소속</th><th>인원</th><th>이름·직위</th><th>담당 쟁점</th></tr></thead><tbody>';
    orgs.forEach(function(org){
      var ps=byOrg[org];
      html+='<tr><td>'+esc(org)+'</td><td>'+ps.length+'</td><td>'
        +ps.map(function(p){var n=esc(p.name)+" "+esc(p.title);return p.source_url?'<a href="'+esc(p.source_url)+'" target="_blank" rel="noopener">'+n+'</a>':n;}).join(" · ")
        +'</td><td>'+esc(ps.map(function(p){return p.issue;}).filter(Boolean).slice(0,2).join(" / "))+'</td></tr>';
    });
    html+='</tbody></table>';
    if(vac.length){html+='<p>공석: '+vac.map(function(p){return esc(p.org)+" "+esc(p.title);}).join(" · ")+'</p>';}
    html+='</div>';
    var head=host.querySelector(".view-head");
    if(head&&head.nextSibling) head.insertAdjacentHTML("afterend",html); else host.insertAdjacentHTML("afterbegin",html);
  }).catch(function(){});
})();
