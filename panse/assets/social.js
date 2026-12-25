// 판세 소셜 반응 층: 레이더 우측 레일에 지표·표로 녹인다. 카드 나열 금지.
(function(){
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  var stanceKo={for:"찬성",against:"반대",concern:"우려",neutral:"해설"};
  function mount(d){
    var host=document.getElementById("radar-insight")||document.getElementById("view-radar");
    if(!host||document.getElementById("social-rail"))return;
    var el=document.createElement("section");el.id="social-rail";el.className="panel social-rail";
    var rows=d.issues.map(function(i){
      var st=Object.keys(i.stance).map(function(k){return stanceKo[k]+" "+i.stance[k];}).join(" · ");
      var pf=Object.keys(i.platforms).map(function(k){return k+" "+i.platforms[k];}).join(" · ");
      return "<tr><td>"+esc(i.issue)+"</td><td>"+i.posts+"</td><td>"+esc(st)+"</td><td>"+esc(pf)+"</td></tr>";
    }).join("");
    var tops=d.posts.slice().sort(function(a,b){return (b.likes||0)-(a.likes||0);}).slice(0,5).map(function(p){
      return '<li><a href="'+esc(p.url)+'" target="_blank" rel="noopener">'+esc(p.title)+"</a> <span>"+esc(p.platform)+" · "+esc(p.date)+" · "+esc(stanceKo[p.stance]||p.stance)+(p.likes?" · 좋아요 "+p.likes:"")+"</span></li>";
    }).join("");
    var chans=d.channels.map(function(c){
      return "<tr><td>"+esc(c.name)+"</td><td>"+(c.status.indexOf("collecting")===0?"수집 중 "+c.collected+"건":"막힘")+"</td><td>"+esc(c.method)+"</td></tr>";
    }).join("");
    el.innerHTML="<div class='panel-head'><h3>소셜 반응</h3><span class='sub'>채널 "+d.totals.channels+"곳 · 수집 중 "+d.totals.collecting+"곳 · 게시물 "+d.totals.posts+"건 · 언급 간선 "+d.totals.edges+"</span></div>"
      +"<p class='sub'>"+esc(d.note)+"</p>"
      +"<table class='social-table'><thead><tr><th>쟁점</th><th>수집</th><th>진영</th><th>채널</th></tr></thead><tbody>"+rows+"</tbody></table>"
      +"<h4>반응 큰 글</h4><ul class='social-top'>"+tops+"</ul>"
      +"<details><summary>채널 12곳 커버리지</summary><table class='social-table'><tbody>"+chans+"</tbody></table></details>";
    host.appendChild(el);
  }
  function load(){fetch("data/social.json").then(function(r){return r.json();}).then(mount).catch(function(){});}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",load);else load();
})();
