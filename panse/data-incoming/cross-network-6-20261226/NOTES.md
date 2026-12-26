# cross-network-6-20261226 — 보유 데이터 2차 파생 교차 그래프

as_of: 2026-12-26. 동시출현·접촉·공동주최는 입장이 아니다. 층(layer) 분리: cooccurrence / membership / mismatch_candidate. 개인정보 원문 0건. 모든 행 source_url·as_of·confidence 포함(파생 행 source_url은 근거 원본 URL).

## 입력 분모 실측 대조표
| 입력 | 제시 | 실측(로컬 파일) | 출처 경로 |
|---|---|---|---|
| 세미나 | 23,483 | 23,483 (host 간선 79,930, people 간선 148,825) | workspace/proactivity/assembly-seminars-2026-12-25/seminars-all.csv |
| 의원 모임 | 188 | 고유 group_name 188 (batch 합계 194, membership 1,163행) | workspace/proactivity/lawmaker-groups-2026-12-26/batch*.csv |
| 증인/질의태도 | 603만 | 6,038,865 (manifest total_rows; 증인 소속 보강 472행 별도) | workspace/proactivity/questioning-attitude-2026-12-26/package/.../manifest-v3.json, missing-4axes axis-b |
| 입장 | 273 | stances.json 265 (불일치 -8, 지어내지 않음) + org-issues 행 4,100 | panse/data/stances.json, org-issues.json |
| 뉴스 | 3,855 | news.json 3,365 (불일치 -490) + org-news 행 2,053 | panse/data/news.json, org-news.json |
| 크로스엘리트 | 31모임 | 31모임, 223행 | workspace/proactivity/cross-elite-2026-12-26/submission/ |

## 산출 (신규 간선/노드)
- edges-cooccurrence-seminar-cohost-part01~64 (2,000행 단위 분할, GitHub blob 업로드 제한 대응).csv: 126,853간선. 같은 세미나 공동주최 쌍 집계, weight=공동주최 횟수, event_date=최근, first_date/last_date 병기, issue_tag=최빈 위원회, confidence 0.9.
- edges-cooccurrence-issue-month.csv: 2,525간선. 같은 쟁점·같은 달 움직임(org 입장/org-issues, bill 발의자, news 기업·단체 언급) 이종 타입 쌍, weight=겹친 달 수, confidence 0.6. (쟁점,월) 셀 엔티티 80개 초과 셀은 폭발 방지로 제외.
- edges-membership-portfolio.csv: 2,654간선(원본 완전중복 203행 제거). portfolio.json 기업-단체 관계 중 URL·날짜 있는 행만, layer=membership (동시출현 아님).
- bridge-nodes-top200.csv: 2개 이상 그룹 소속 노드 3,457개 중 상위 200. bridge_score = group_count × group_kind_count + co_member_count/100. 그룹 종류: 의원연구단체·정당위원회·외부모임·크로스엘리트·포트폴리오 단체·단체 people·세미나 위원회·증인 상대기관. 이름 기준이라 동명이인 혼입 가능.
- mismatch-candidates.csv: 124건 후보(단정 아님). stance 라벨 전환 감사 후보, 같은 부모쟁점 찬성/반대 공존, 질의태도 regulator_pressure 상위 vs bills.json 표본 발의 일치, 입장 같은 달 세미나 주최 공존. 질의태도는 정책 입장 아님, bills.json은 부분 층.
- summary.json: 실측·산출 카운트 rows.

## Top 10 브릿지
박지원 61.12(15그룹) / 이용우 52.57(13) / 조정훈 50.88(10) / 김영배 36.70(9) / 곽규택 36.70(9) / 김장겸 36.63(9) / 윤건영 33.53(11) / 한준호 32.67(8) / 민홍철 32.40(8) / 이주희 30.68(10)

## Top 10 공동주최 허브 쌍
남인순 의원실–이수진 의원실 103 / 김주영–이용우 97 / 김한정–설훈 89 / 이용우–정혜경 80 / 강선우–남인순 79 / 강선우–이수진 78 / 박정–안호영 77 / 서영석–이수진 74 / 양이원영–이수진 71 / 박정–이용우 70 (단위: 공동주최 세미나 수)

## Top 쟁점·월 동시움직임
김현정–한국핀테크산업협회(금융) 6개월 / 김현정–전국은행연합회(금융) 4 / 박상혁–한국핀테크산업협회(금융) 4 / 박상혁–한국정보보호산업협회(개인정보/정보보호) 3 / 이훈기–한국인터넷기업협회(온라인플랫폼/전기통신) 3

## 실패·누락
- 입장 273·뉴스 3,855 제시 분모를 로컬에서 찾지 못해 실측 265·3,365로 계산. GitHub data-incoming 브랜치 원본 대조는 업로드 단계에서 재시도(첫 API 호출 RemoteDisconnected).
- 제재·회전문 행동 데이터는 보유 파일에서 구조화 층을 찾지 못해 불일치 후보에 넣지 않음(지어내지 않음).
- 기업 노드는 portfolio/news 언급 범위만. 협회↔기업↔의원 삼각 동시출현은 쌍 간선으로 분해해 수록(삼각형 열거 아님).
- 동명이인 미분리(이름 기준), 세미나 host 표기 정규화 미완.
