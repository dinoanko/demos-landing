// 판세 의원 전수 층: 15~22대 고유 의원을 국회 섹션 지표·표로 녹인다. 카드 나열 금지.
(function(){
  function esc(s){return String(s==null?"":s).replace(/[&<>\"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function num(n){return Number(n||0).toLocaleString("ko-KR");}
  var loaded=false;
  function mount(d){
    var host=document.getElementById("view-assembly"); if(!host||document.getElementById("lawmakers-15-22"))return;
    var m=d.meta;
    var ageRows=Object.keys(m.by_age).map(function(a){return "<tr><td>"+a+"대</td><td>"+num(m.by_age[a])+"명</td></tr>";}).join("");
    function netNum(nm,n){return '<button type="button" class="netnum'+(Number(n||0)===0?' zero':'')+'" data-net="'+esc(nm)+'" title="'+esc(nm)+' 연결 네트워크 맵 열기">'+num(n)+'</button>';}
    var top=d.persons.slice().sort(function(x,y){return y.bills_lead-x.bills_lead;}).slice(0,20).map(function(p){
      return "<tr><td>"+esc(p.name)+"</td><td>"+esc(p.terms_15_22)+"대</td><td>"+esc(p.parties)+"</td><td>"+netNum(p.name,p.bills_lead)+"</td><td>"+netNum(p.name,p.bills_co)+"</td><td>"+netNum(p.name,p.seminar_host_edges)+"</td><td>"+netNum(p.name,p.witness_questions)+"</td></tr>";
    }).join("");
    var html='<section class="panel" id="lawmakers-15-22"><div class="panel-head"><h3>의원 전수 15~22대</h3>'
      +'<span class="sub">고유 '+num(m.unique_persons)+'명 · 대수행 '+num(m.term_rows)+' · 대표발의 '+num(m.bills_lead)+'건 · 공동발의 '+num(m.bills_co)+'건(동의 아님) · 세미나 주최 간선 '+num(m.seminar_host_edges_joined)+' · 증인 질의 '+num(m.witness_questions_joined)+'</span></div>'
      +'<p class="sub">출처: '+esc(m.source)+' · 확인일 '+esc(m.checked_date)+' · 재선 의원은 한 사람으로 묶고 동명이인은 의원코드로 분리 · 대수별 인원은 보궐·승계 포함 재직자 전수</p>'
      +'<table><thead><tr><th>대수</th><th>재직 의원</th></tr></thead><tbody>'+ageRows+'</tbody></table>'
      +'<h4>대표발의 많은 의원 <small style="font-weight:400;opacity:.7">— 숫자를 누르면 그 의원의 연결 네트워크 맵(의안·쟁점·증인·세미나·공동발의)이 열립니다</small></h4><table><thead><tr><th>이름</th><th>대수</th><th>정당 이력</th><th>대표발의</th><th>공동발의</th><th>세미나 주최</th><th>증인 질의</th></tr></thead><tbody>'+top+'</tbody></table></section>';
    var head=host.querySelector(".view-head");
    if(head) head.insertAdjacentHTML("afterend",html); else host.insertAdjacentHTML("afterbegin",html);
  }
  function load(){ if(loaded)return; loaded=true; fetch("data/lawmakers.json").then(function(r){return r.json();}).then(mount).catch(function(){}); }
  document.addEventListener("click",function(e){ if(e.target.closest&&e.target.closest("#tab-assembly")) load(); });
  window.addEventListener("hashchange",function(){ if(location.hash.indexOf("assembly")>=0) load(); });
  if(location.hash.indexOf("assembly")>=0) load();
})();
