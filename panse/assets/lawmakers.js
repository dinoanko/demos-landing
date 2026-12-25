// 판세 의원 전수 층 v2 (2026-12-26): 15~22대 고유 의원 표 — 세미나 주최 건수를 맨 앞·강조(기본 정렬 = 세미나 주최순).
// 숫자를 누르면 그 의원의 세미나 공동주최·로비 관계(기본 탭) 드로어가 열린다.
(function(){
  function esc(s){return String(s==null?"":s).replace(/[&<>\"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'\"':"&quot;","'":"&#39;"}[c];});}
  function num(n){return Number(n||0).toLocaleString("ko-KR");}
  var loaded=false;
  function mount(d){
    var host=document.getElementById("view-assembly"); if(!host||document.getElementById("lawmakers-15-22"))return;
    var m=d.meta;
    var ageRows=Object.keys(m.by_age).map(function(a){return "<tr><td>"+a+"대</td><td>"+num(m.by_age[a])+"명</td></tr>";}).join("");
    function netNum(nm,n,title){return '<button type="button" class="netnum'+(Number(n||0)===0?' zero':'')+'" data-net="'+esc(nm)+'" title="'+esc(title||(nm+" 연결 네트워크 맵 열기"))+'">'+num(n)+'</button>';}
    var state={sort:"seminar", q:"", limit:30};
    var persons=d.persons.slice();
    var maxSem=1; persons.forEach(function(p){ if(Number(p.seminar_host_edges||0)>maxSem) maxSem=Number(p.seminar_host_edges); });
    function rows(){
      var q=state.q.trim();
      var list=persons.filter(function(p){ return !q || p.name.indexOf(q)>=0; });
      if(state.sort==="seminar") list.sort(function(x,y){ return (Number(y.seminar_host_edges||0)-Number(x.seminar_host_edges||0)) || (Number(y.bills_lead||0)-Number(x.bills_lead||0)); });
      else list.sort(function(x,y){ return (Number(y.bills_lead||0)-Number(x.bills_lead||0)) || (Number(y.seminar_host_edges||0)-Number(x.seminar_host_edges||0)); });
      return list;
    }
    function render(){
      var list=rows(); var shown=list.slice(0,state.limit);
      var body=shown.map(function(p){
        var sem=Number(p.seminar_host_edges||0);
        var bar=sem? '<i class="sem-bar" style="width:'+Math.max(3,Math.round(sem/maxSem*60))+'px"></i>' : '';
        return "<tr><td>"+esc(p.name)+"</td><td>"+esc(p.terms_15_22)+"대</td><td>"+esc(p.parties)+"</td>"
          +'<td class="sem-col">'+netNum(p.name,sem,p.name+" 힘기반 공유노드 그래프 열기 (의원→협회·단체→기업 2홉)")+bar+"</td>"
          +"<td>"+netNum(p.name,p.bills_lead,p.name+" 연결 네트워크 맵 열기")+"</td>"
          +"<td>"+netNum(p.name,p.bills_co,p.name+" 연결 네트워크 맵 열기")+"</td>"
          +"<td>"+netNum(p.name,p.witness_questions,p.name+" 연결 네트워크 맵 열기")+"</td></tr>";
      }).join("");
      var wrap=document.getElementById("lm-table-wrap");
      if(!wrap) return;
      wrap.innerHTML='<table class="lm-table"><thead><tr><th>이름</th><th>대수</th><th>정당 이력</th><th class="sem-col">세미나 주최</th><th>대표발의</th><th>공동발의</th><th>증인 질의</th></tr></thead><tbody>'+body+"</tbody></table>"
        +'<p class="sub" style="margin-top:6px">'+num(list.length)+"명 중 "+num(shown.length)+"명 표시"
        +(list.length>shown.length? ' · <button type="button" class="text-btn" id="lm-more">더 보기 (+30)</button>':'')
        +"</p>";
      var mb=document.getElementById("lm-more");
      if(mb) mb.addEventListener("click",function(){ state.limit+=30; render(); });
    }
    var html='<section class="panel" id="lawmakers-15-22"><div class="panel-head"><h3>의원 전수 15~22대</h3>'
      +'<span class="sub">고유 '+num(m.unique_persons)+'명 · 대수행 '+num(m.term_rows)+' · 대표발의 '+num(m.bills_lead)+'건 · 공동발의 '+num(m.bills_co)+'건(동의 아님) · 세미나 주최 간선 '+num(m.seminar_host_edges_joined)+' · 증인 질의 '+num(m.witness_questions_joined)+'</span></div>'
      +'<p class="sub">출처: '+esc(m.source)+' · 확인일 '+esc(m.checked_date)+' · 재선 의원은 한 사람으로 묶고 동명이인은 의원코드로 분리 · 대수별 인원은 보궐·승계 포함 재직자 전수</p>'
      +'<table><thead><tr><th>대수</th><th>재직 의원</th></tr></thead><tbody>'+ageRows+'</tbody></table>'
      +'<h4>세미나 주최 많은 의원 <span class="lm-tools">'
      +'<button type="button" data-lmsort="seminar" class="active">세미나 주최순</button>'
      +'<button type="button" data-lmsort="lead">대표발의순</button>'
      +'<input type="search" class="lm-search" id="lm-q" placeholder="의원 이름 검색" aria-label="의원 이름 검색">'
      +'</span></h4>'
      +'<p class="sub">세미나 주최 건수를 맨 앞에 두었습니다. 어떤 숫자를 눌러도 그 의원의 <b>의원 → 협회·단체 → 기업 2홉 힘기반 공유노드 그래프</b>가 먼저 열립니다(같은 기업은 노드 1개로 통합 · 생략 0). 세미나 전체·의안·쟁점·증인은 드로어 칩·토글에서, 공동발의는 맨 아래 접힌 보조 참고로 이어집니다.</p>'
      +'<div id="lm-table-wrap"></div></section>';
    var head=host.querySelector(".view-head");
    if(head) head.insertAdjacentHTML("afterend",html); else host.insertAdjacentHTML("afterbegin",html);
    render();
    var tools=document.querySelectorAll("#lawmakers-15-22 [data-lmsort]");
    for(var i=0;i<tools.length;i++){ tools[i].addEventListener("click",function(e){
      state.sort=e.target.getAttribute("data-lmsort"); state.limit=30;
      for(var j=0;j<tools.length;j++) tools[j].classList.toggle("active", tools[j]===e.target);
      render();
    }); }
    var qel=document.getElementById("lm-q");
    if(qel) qel.addEventListener("input",function(e){ state.q=e.target.value||""; state.limit=30; render(); });
  }
  function load(){ if(loaded)return; loaded=true; fetch("data/lawmakers.json"+(window.PANSE_V?"?v="+window.PANSE_V:"")).then(function(r){return r.json();}).then(mount).catch(function(){}); }
  document.addEventListener("click",function(e){ if(e.target.closest&&e.target.closest("#tab-assembly")) load(); });
  window.addEventListener("hashchange",function(){ if(location.hash.indexOf("assembly")>=0) load(); });
  if(location.hash.indexOf("assembly")>=0) load();
})();
