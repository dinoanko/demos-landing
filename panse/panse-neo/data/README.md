# panse-neo/data — 2층 로컬 승격 데이터 (2026-12-29)

설계: `../FILLABLE-BLANKS.md` 2층. 원장은 `hidden_files/contact-10x-20261229`,
`revolving-door-30y`, `section67-20261229/v2`. 재현:
`hidden_files/fillable-audit-20261229/build-layer2.py`.
기존 `revolving.json`(v1 316행)·`section67.json`(v1 5,257행)은 그대로 두고
v2 파일을 새로 만들었다. `index.html` 연결은 별도 작업.

## 공통 규칙

- 봉투: `{as_of, source, note, total, …집계, rows:[…]}`. 빈 문자열 필드는
  슬림화를 위해 행에서 생략했다 — 읽는 쪽은 `row.x || ''`로 방어할 것.
- 접촉≠입장·동의, 동석≠찬성, 출석≠찬성. 접촉·증인 파일의
  `grade:"A_candidate"`는 마스터 대조 통과 후보층이라는 뜻이며
  실체 검증 완료가 아니다. 화면에 후보 등급을 표기할 것.
- 층 간 합산 금지: 동석(깊이1)·공동주최(깊이2)·증인(깊이3)은 같은 사건에서
  파생돼 겹친다. 파일별 행수를 더해 성과로 읽지 않는다.
- 개인정보 원문·기부자 실명 없음. 실명은 취업이력공시·공개 명단 등
  공개 출처분만. 전 행 `source_url` 보유(검증 완료).
- 용량: `seminars.json`(gzip 약 4.1MB)·`contact-copresence-a.json`
  (gzip 약 0.79MB)은 초기 로드에 넣지 말고 해당 탭 진입 시 지연 로딩 권장.
  나머지 7종 gzip 합계 약 0.55MB.

## 파일별 행수 전후·스키마·출처

| 파일 | 행수 (전→후) | 출처 원장 | 필터 |
|---|---|---|---|
| `revolving-v2.json` | neo 316 → **4,681** (신규 4,454 + v1 잔존 227, v1 중복 89 제거) | `revolving-door-30y/merged-v2.csv` 4,681 | 전수 |
| `aides.json` | aide 51페이지 → **548행·고유 이름 537명** (+이동 39건) | `06_aide_roster.csv` 548 + `06b_aide_movements.csv` 39 | 전수 |
| `contact-copresence-a.json` | 0 → **39,520** (events≥2는 11,228) | `01_contact_pairs_tiered.csv` 126,863 | A등급만 (B 후보 87,343 제외) |
| `contact-cohost-a.json` | 0 → **7,948** | `01b_cohost_cross_pairs.csv` 25,736 | A등급만 |
| `contact-host-lawmaker-a.json` | 0 → **3,783** | `01c_host_lawmaker_pairs.csv` 25,568 | A등급·라이브 clean 미반영만 |
| `witness-promoted-a.json` | 0 → **2,020** | `02b_witness_promoted_pairs.csv` 6,381 | A등급·라이브 clean 미반영만 |
| `seminars.json` | 회의 0 → **23,002** | `03_seminar_events.csv` 23,483 | control_no 보유분만 (481 제외) |
| `dues.json` | 0 → **1,370** (공개 125·비공개 확인 1,245) | `05_money_dues_portfolio.csv` 1,370 | 전수 |
| `section67-confirmed-v2.json` | 확정 16 → **31** (확정 24 + 강후보 7) | `section67-20261229/v2/v2-confirmed.csv` 31 | 확정층만, 후보 풀 77,836 미포함 |

### revolving-v2.json
행: `id(move2-####), year, person, from_org, from_role, to_org, to_role,
move_type, assembly_member, committee, retire_date, hire_date,
evidence_level, confidence, layer(정부/국회/지자체-서울/지자체-경북/v1기존),
is_new, batch, source_url, source_date`.
메타: `new_rows 4454, retained_v1_rows 227, named_rows 4633, unnamed_rows 48,
unique_names 2841(이름 기준, 동명이인 미분리; 성명+퇴직일 기준은 3,163명)`.
주의: 무기명 48행은 사람 페이지 없이 이동 기록으로만.
`confidence=low-*` 22행은 병합셀 귀속 추론이라 표시 분리.
`committee`·`assembly_member`는 대부분 빈칸(국회축 상임위 연결은 v1 기사행만).
1996~2014는 기명 공시 원천 부재 — 빈칸이 정직한 값.

### aides.json
행: `id(aide-####), name, member, party, committee, rank, source_url,
checked_date, note`. 별도 배열 `movements`(39건):
`id, name, movement_type, prev_affiliation, next_affiliation, period,
source_url, note, checked_date`.
메타: `unique_names 537, members 138, ranks{보좌관(4급) 275, 선임비서관(5급) 273}`.
주의: 22대 의원 300명 중 138명분(46%). 행은 이름+의원실 단위,
동명 11명분 미분리 — 이름만으로 병합 금지.

### contact-*.json / witness-promoted-a.json (공통 스키마)
행: `id, kind(pair_kind), a, axis_a, b, axis_b, events(증인은 witness_rows),
first_date, last_date, match(마스터 대조 방식), source_url`.
파일 메타에 `grade:"A_candidate", depth, edge_type, kinds{}` 집계.
- 동석 깊이1 `contact-copresence-a.json`: kind 분포 org-assembly 17,679 /
  gov-assembly 10,463 / company-assembly 5,510 / org-gov 3,610 /
  company-gov 1,480 / company-org 778. 좁혀 붙이려면 `events>=2` 필터(11,228행).
- 공동주최 깊이2 `contact-cohost-a.json`, 주최-의원 깊이2
  `contact-host-lawmaker-a.json`(라이브 clean 기반영 4,489행 제외분).
- 증인 깊이3 `witness-promoted-a.json`(기반영 1,696행 제외분).
주의: 이름 문자열이 키다(마스터 ID 없음). 동명 자동 조인 금지.

### seminars.json
행: `id(control_no), title, host, date, assembly(대수), place, presenters,
discussants, committee, source_url`. 날짜 오름차순.
메타: `assemblies{14:4, 15:4, 16:94, 17:1495, 18:2921, 19:4221, 20:6160,
21:4642, 22:3461}`.
주의: host/presenters/discussants는 원문 문자열. 사람 간선은 접촉 A등급
쌍이 정본이고, 이 파일은 회의 엔티티·역링크용. 원본 `temp_key`,
`source_file`, 시각 원문은 슬림화로 제외(상세는 source_url).

### dues.json
행: `id(dues-####), org, rank, status(found/partial/not_found),
status_label(공개/부분공개/비공개(확인함)), public, dues_text, tiers_n,
member_count_est, portfolio_pairs_live, source_url, as_of`.
메타: `public 125, statuses{found 47, partial 78, not_found 1245}`.
주의: `not_found`는 공식 홈페이지 비공개라는 사실이 값이다.
0원으로 표기하거나 추정하지 않는다. 금액 텍스트 보유는 79행.

### section67-confirmed-v2.json
행: `id(s67c-##), channel, type, actor, clause_issue, contact_date,
change_date, lawmaker, committee, grade(confirmed/candidate_strong), note,
source_url, source_date`.
메타: `confirmed 24, candidate_strong 7, stance_shift_confirmed 0,
policy_reflection_confirmed 24, candidate_pool_not_included 77836`.
주의: **입장변동 확정 0건**을 화면에 명시할 것. 후보 풀 77,836행
(v2-events.csv, 전 행 candidate)은 이 파일에 없으며 확정처럼 표시 금지.
강후보 7건은 공포·날짜 확인 전 승격 금지.
