/* 판세 병합 층: 내부 단체 DB 기능의 정적 재구현 (2026-12-25) */
(function(){
'use strict';
function esc(v){return String(v==null?'':v).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function fmt(n){return Number(n||0).toLocaleString('en-US');}
function bars(rows,max){return rows.map(function(r){return '<div class="mg-row"><span>'+esc(r[0])+'</span><i><b style="width:'+Math.max(2,Math.round(r[1]/max*100))+'%"></b></i><em>'+fmt(r[1])+'</em></div>';}).join('');}
function card(t,body){return '<section class="mg-card"><h3>'+esc(t)+'</h3>'+body+'</section>';}
var CACHE={};
/* 2026-12-26: 조항 묶음 10개에 실제 현행 조제목 병기 — 법제처 국가법령정보센터 DRF lawService 실측
   (조세특례제한법 법률 제21467호 시행 2026-09-18 · 지방세특례제한법 시행 2026-06-02 · 확인 2026-12-26) */
window.PANSE_CLAUSE_TITLE = {
  '조세특례제한법 제10조': '연구ㆍ인력개발비에 대한 세액공제',
  '조세특례제한법 제24조': '통합투자세액공제',
  '조세특례제한법 제126조의2': '신용카드 등 사용금액에 대한 소득공제',
  '조세특례제한법 제105조': '부가가치세 영세율의 적용',
  '조세특례제한법 제25조의6': '영상콘텐츠 제작비용에 대한 세액공제',
  '조세특례제한법 제106조의2': '농업ㆍ임업ㆍ어업용 및 연안여객선박용 석유류에 대한 부가가치세 등의 감면 등',
  '조세특례제한법 제100조의35': '현행 조문 없음 — 개정안 신설 제안 조항(국내생산 관련 세액공제)',
  '지방세특례제한법 제6조': '자경농민의 농지 등에 대한 감면',
  '조세특례제한법 제104조의36': '한국산업은행의 첨단전략산업기금 출연 시 손금산입 특례',
  '조세특례제한법 제72조': '조합법인 등에 대한 법인세 과세특례'
};
function clauseKw(name){ return window.PANSE_CLAUSE_TITLE[name] || ''; }
function netNum(name, n){ return '<button type="button" class="netnum' + (Number(n||0) === 0 ? ' zero' : '') + '" data-net="' + esc(name) + '" title="' + esc(name) + ' 연결 네트워크 맵 열기">' + fmt(n) + '</button>'; }
function load(name){if(!CACHE[name])CACHE[name]=fetch('data/'+name+'.json'+(window.PANSE_V?'?v='+window.PANSE_V:''),{cache:'no-cache'}).then(function(r){return r.json();});return CACHE[name];}
window.PANSE_MERGE={
 assembly:function(el){load('internal').then(function(d){var b=d.bills,f=d.fiscal,c=d.clauseBundles;
  el.innerHTML='<div class="mg-grid">'
  +card('의안 전수 집계 (내부 DB)','<p class="mg-big">'+fmt(b.total)+'건 · 발의자 간선 '+fmt(b.proposerEdges)+'</p>'+bars(b.byAge.map(function(r){return [r[0]+'대',r[1]];}),23655)+'<p class="mg-note">'+esc(b.note)+' 쟁점 매칭 '+fmt(b.matchedBills)+'건, 미매칭 '+fmt(b.unmatchedBills)+'건.</p>')
  +card('조항 쟁점 묶음 '+c.total+'개','<p>'+esc(c.coverage.scope)+' · 대상 '+fmt(c.coverage.targetBills)+' · 조항 추출 '+fmt(c.coverage.extractedBills)+'</p><table class="mg-table"><tr><th>묶음 (현행 조제목)</th><th>의안</th><th>대표발의 의원</th><th>계류</th></tr>'+c.top.map(function(r){return '<tr><td><a class="pf-link" href="#clause/'+encodeURIComponent(r[0])+'" title="'+esc(r[0])+'">'+esc(r[0])+'</a>'+(clauseKw(r[0])?'<br><span class="cl-kw">('+esc(clauseKw(r[0]))+')</span>':'')+'</td><td>'+r[1]+'</td><td>'+r[2]+'</td><td>'+r[3]+'</td></tr>';}).join('')+'</table><p class="mg-note">법률 단위가 아니라 조항이 어떻게 고쳐지는가로 묶는다. 괄호 안은 법제처 국가법령정보센터 현행 조제목 실측 — 조세특례제한법(법률 제21467호, 시행 2026-09-18)·지방세특례제한법(시행 2026-06-02), 확인 2026-12-26. 제100조의35는 현행 조문이 없어 신설 제안 조항으로 표기한다.</p>')
  +card('법안 비용추계 (추정)',bars(f.byBand,75861)+bars(f.byDirection,75861)+'<p class="mg-note">'+esc(f.note)+' 공식 추계 '+f.officialCount+'건, 구간 적중 '+f.validation.inBand+'/'+f.validation.compared+'.</p>')
  +card('주간 판세 리포트','<p>'+esc(d.weekly.label)+'</p><ul>'+d.weekly.battles.map(function(r){return '<li>'+esc(r[0])+' <span class="mg-chip">'+esc(r[1])+'</span></li>';}).join('')+'</ul><h4>말과 행동 간격</h4><ul>'+d.weekly.sayDoGap.map(function(r){return '<li>'+esc(r[0])+' — '+esc(r[1])+' / '+esc(r[2])+'</li>';}).join('')+'</ul>')
  +'</div>';});},
 people:function(el){load('internal').then(function(d){
  el.innerHTML='<div class="mg-controls"><input id="mg-lm-q" type="search" placeholder="의원 · 정당 · 상임위 · 지역구 검색" aria-label="의원 검색"></div><div id="mg-lm"></div><div class="mg-grid">'
  +card('인물 이동 이력 '+d.counts.personMoves+'건','<ul>'+d.personMoves.map(function(r){return '<li><b><a class="pf-link" href="#person/'+encodeURIComponent(r[0])+'">'+esc(r[0])+'</a></b> '+esc(r[1])+' → '+esc(r[2])+' <span class="mg-chip">'+esc(r[3])+'</span></li>';}).join('')+'</ul>')
  +card('실명 차등 공개',bars(d.influenceGrades.map(function(r){return [r[0]+' — '+r[2],r[1]];}),9185)+'<p class="mg-note">개인 연락처 P2 이상은 공개하지 않는다.</p>')
  +card('채용 진행 중 '+d.counts.jobsOpen+'건','<ul>'+d.jobsOpen.map(function(r){return '<li><a href="'+esc(r[3])+'" target="_blank" rel="noopener">'+esc(r[0])+' — '+esc(r[1])+'</a> <span class="mg-chip">마감 '+esc(r[2])+'</span></li>';}).join('')+'</ul>')
  +'</div>';
  function render(q){var rows=d.lawmakers.filter(function(m){return !q||(m.name+m.party+m.committee+m.district).indexOf(q)>=0;}).slice(0,60);
   document.getElementById('mg-lm').innerHTML='<p class="mg-note">현직 의원 '+d.lawmakers.length+'명 중 '+rows.length+'명 표시. 공동발의는 동의가 아니다.</p><table class="mg-table"><tr><th>의원</th><th>정당</th><th>상임위</th><th>지역구</th><th>대표발의</th><th>공동발의</th></tr>'+rows.map(function(m){return '<tr><td><b><a class="pf-link" href="#lawmaker/'+m.id+'">'+esc(m.name)+'</a></b> '+esc(m.terms)+'</td><td>'+esc(m.party)+'</td><td>'+esc(m.committee)+'</td><td>'+esc(m.district)+'</td><td>'+netNum(m.name,m.repBillCount)+'</td><td>'+netNum(m.name,m.coBillCount)+'</td></tr>';}).join('')+'</table>';}
  render('');document.getElementById('mg-lm-q').addEventListener('input',function(e){render(e.target.value.trim());});});},
 research:function(el){Promise.all([load('internal'),load('org-hierarchy'),load('statement-edges'),load('declaration-signatories'),load('decrees'),load('org-directions'),load('channels'),load('org-taxonomy'),load('sponsor-edges')]).then(function(a){var d=a[0];
  el.innerHTML='<div class="mg-grid">'
  +card('네트워크 전수 집계','<p class="mg-big">노드 '+fmt(d.network.nodes)+' · 간선 '+fmt(d.network.edges)+'</p>'+bars(d.network.pairKinds,9765)+'<p class="mg-note">'+esc(d.network.note)+'</p>')
  +card('국회 정책세미나 전수','<p class="mg-big">23,483건</p><p>주최 간선 79,930 · 사람 간선 148,825. 참석은 입장이 아니다.</p>')
  +card('의원-증인/참고인/진술인 쌍','<p class="mg-big">29,173건</p><p>의원×상대 집계 19,558행. 질의 태도는 미코딩이라 점수를 비운다.</p>')
  +card('협회 페이지 방향 행선지','<p class="mg-note">직접 주신 협회 페이지별 방향은 단체 프로파일 첫 화면에 있습니다. 표본·상위 100곳은 중간 상태, 원칙은 전 단체 공홈 전수조사입니다.</p><ul>'
  +'<li>채널 지도: 점검 '+(a[6].channelsChecked||909)+'칸 중 확인 '+(a[6].channelsConfirmed||235)+' · 빈칸 사유 '+(a[5].channelBlanks?a[5].channelBlanks.length:674)+' — <a class="pf-link" href="#org/'+encodeURIComponent('대한의사협회')+'">대한의사협회</a></li>'
  +'<li>성명·공동건의: 한경협 간선 '+(a[2].edges?a[2].edges.length:46)+'개, 의협 주간브리핑 안건 '+(a[5].briefingIssues?a[5].briefingIssues.length:43)+'건 — 공동 참여는 입장 동일이 아니다</li>'
  +'<li>위원회: '+(a[5].committees?a[5].committees.length:23)+'행(대한상의 13곳 포함) — <a class="pf-link" href="#org/'+encodeURIComponent('대한상공회의소')+'">대한상공회의소</a></li>'
  +'<li>위계 간선 '+(a[1].edges?a[1].edges.length:647)+'행(간호협회 산하 32행 포함) — <a class="pf-link" href="#org/'+encodeURIComponent('대한간호협회')+'">대한간호협회</a></li>'
  +'<li>후원·MOU 간선 '+(a[8].edges?a[8].edges.length:9)+'건 · 뒷배 분류 6축 '+(a[7].rows?a[7].rows.length:100)+'곳 중간 분류</li>'
  +'<li>선언 서명자 '+(a[3].signatories?a[3].signatories.length:112)+'명 — 서명은 그 사안 입장만 · 시행령 표본 '+(a[4].decrees?a[4].decrees.length:20)+'건</li>'
  +'<li>담당자 개인정보등급: P0·P1만 공개, P2 내부 전용, P3·P4 수집 금지</li></ul>')
  +card('빈칸·검증 현황',d.gap.map(function(r){return '<div class="mg-row"><span>'+esc(r[0])+'</span><i><b style="width:'+Math.round(r[1]/r[2]*100)+'%"></b></i><em>'+fmt(r[1])+'/'+fmt(r[2])+'</em></div>';}).join('')+'<p class="mg-note">출처 없는 값은 빈칸으로 둔다. 상위 100곳 확인 완료 66 · 부분 34.</p>')
  +card('공개하지 않은 것','<ul>'+d.notPublished.map(function(r){return '<li>'+esc(r)+'</li>';}).join('')+'</ul>')
  +'</div>';});},
 workspace:function(el){var KEY='panse_workspace_v1';var items=[];try{items=JSON.parse(localStorage.getItem(KEY)||'[]');}catch(e){}
  function save(){try{localStorage.setItem(KEY,JSON.stringify(items));}catch(e){}}
  function render(){el.innerHTML='<p class="mg-note">서버 없는 정적 웹앱이라 관심 단체·메모·제보 초안은 이 브라우저에만 저장됩니다. JSON으로 내보낼 수 있습니다.</p>'
   +'<div class="mg-controls"><input id="mg-ws-title" placeholder="관심 단체 · 쟁점 · 메모 제목"><input id="mg-ws-note" placeholder="메모 (개인 연락처 입력 금지)"><button id="mg-ws-add" type="button">추가</button><button id="mg-ws-export" type="button">JSON 내보내기</button></div>'
   +'<ul>'+items.map(function(it,i){return '<li><b>'+esc(it.title)+'</b> '+esc(it.note)+' <span class="mg-chip">'+esc(it.at)+'</span> <button type="button" data-del="'+i+'">삭제</button></li>';}).join('')+'</ul>';
   document.getElementById('mg-ws-add').onclick=function(){var t=document.getElementById('mg-ws-title').value.trim();if(!t)return;items.unshift({title:t,note:document.getElementById('mg-ws-note').value.trim(),at:new Date().toISOString().slice(0,10)});save();render();};
   document.getElementById('mg-ws-export').onclick=function(){var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(items,null,2)],{type:'application/json'}));a.download='panse-workspace.json';a.click();};
   el.querySelectorAll('[data-del]').forEach(function(b){b.onclick=function(){items.splice(+b.getAttribute('data-del'),1);save();render();};});}
  render();}
};
})();
