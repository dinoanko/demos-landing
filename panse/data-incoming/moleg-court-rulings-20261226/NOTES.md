# 법제처 MOLEG OpenAPI 사법 축 보완 수집 — 판례·헌재결정례·행정심판례·법령해석례 (2026-12-27)

안뮤 `사법 축 트랙1 배치1`(prec 300 · detc 300 · expc 2,100 · decc 300)과 겹치지 않게 **안뮤가 아직 전수로 훑지 않은 종을 통째로** 수집한 보완분입니다(중복은 `seq`(=일련번호)로 제거하면 됩니다).

## 실호출 실측 총량 (`law.go.kr/DRF/lawSearch.do`, `type=JSON`, `display=100`, `query=*`)
| target | totalCnt (실측) | 이번 수집 | 파일 |
|---|---|---|---|
| `prec` 판례 | **176,587** | 규제핵심 키워드 30종 제목검색 → 고유 **18,914** | `moleg_prec_regulatory.json/.csv` |
| `detc` 헌법재판소 결정례 | **38,795** | **전수 38,795** (날짜 확보 37,097 + 종국일자 '0' 1,698 별도) | `moleg_detc_all.json/.csv` (+ `moleg_detc_missing_date.jsonl`) |
| `decc` 행정심판례 | **35,449** | **전수 35,449** (의결일자 확보 34,969 + 공란 480 별도) | `moleg_decc_all.json/.csv` (+ `moleg_decc_missing_date.jsonl`) |
| `expc` 법령해석례 | **9,009** | **전수 9,009** (안뮤 2,100 잔여 포함 전량) | `moleg_expc_all.json/.csv` |
| 합 | **259,840** | 날짜 확보 99,989행 (+ 날짜 미상 2,178행 jsonl = 102,167) | |

- ※ 안뮤 보고서의 `decc 628,549`는 이 API 실측값(`totalCnt=35,449`)과 다릅니다. `query=*`·`search=2`·`display=100` 등 조합 모두 35,449로 동일 — `decc`는 35,449가 맞습니다(628,549는 다른 출처/집계로 보입니다).
- MOLEG 목록 API는 기간 필터가 없어 `query`(기본 제목검색)로만 수집.

## prec 규제핵심 키워드 30종 (제목검색 히트 수 → 중복 제거 18,914)
과징금 398 · 행정처분 1,298 · 취소소송 440 · 위헌 372 · 시정명령 556 · 영업정지 150 · 부과처분 14,098 · 과태료 98 · 공정거래 79 · 담합 8 · 부당지원 9 · 하도급 77 · 가맹사업 4 · 표시광고 13 · 전자상거래 6 · 개인정보 117 · 정보통신망 307 · 중대재해 9 · 징계 163 · 면허취소 707 · 영업취소 337 · 등록취소 906 · 시정조치 60 · 이행강제금 87 · 부당표시 4 · 기부채납 34 · 인허가 5 · 국토교통부 5 · 금융위원회 2 · 공정거래위원회 2  (합 23,251 → 고유 18,914, `matched_keywords` 열에 매칭 키워드 병기)
- `prec` 176,587 전수는 미수집(요청 범위 밖) — 키워드 밖 규제 판례가 필요하면 같은 collector로 키워드 추가 실행 가능.

## 스키마
- **expc**: `record_type`·`seq`(법령해석례일련번호)·`agenda_no`(안건번호)·`agenda_name`(안건명)·`reply_body`(회신기관명)·`inquiry_body`(질의기관명)·`reply_date`·`as_of`·`source_url`·`extracted_at`
- **detc**: `record_type`·`seq`(헌재결정례일련번호)·`case_number`·`case_name`·`decision_date`(종국일자)·`as_of`·`source_url`·`extracted_at`
- **decc**: `record_type`·`seq`(행정심판재결례일련번호)·`case_number`·`case_name`·`review_body`(재결청)·`disposition_body`(처분청)·`decision_type`(재결구분명)·`decision_date`(의결일자)·`disposition_date`·`as_of`·`source_url`·`extracted_at`
- **prec**: `record_type`·`seq`(판례일련번호)·`case_number`·`case_name`·`court`(법원명)·`decision_type`(판결유형)·`case_category`(사건종류명)·`source_db`(데이터출처명)·`decision_date`(선고일자)·`matched_keywords`·`as_of`·`source_url`·`extracted_at`
- `source_url` = 공개 상세 페이지: `https://www.law.go.kr/LSW/{prec|detc|decc|expc}InfoP.do?{precSeq|detcSeq|deccSeq|expcSeq}={seq}`
- 본문·판시사항 상세(DRF): `https://www.law.go.kr/DRF/lawService.do?OC=<MOLEG_OC>&target={target}&ID={seq}&type=JSON` (키는 볼트 `MOLEG_OC`, 파일에 미기재)

## 제외·유의
- `detc` 1,698건은 목록 API `종국일자="0"`(미상) → `moleg_detc_missing_date.jsonl`로 분리(검증기 대상 아님, 데이터 보존)
- `decc` 480건은 `의결일자`·`처분일자` 모두 공란(지방행정심판위원회분) → `moleg_decc_missing_date.jsonl`로 분리
- 상세 API(`lawService.do`)의 `종국일자`도 이들 건은 `0`으로 동일(실호출 확인)
- PII 0 · 빈칸 0(검증기 대상 파일) · 모든 행 `source_url` http(s) · `as_of` YYYY-MM-DD

## 검증
`python3 panse/data-incoming/validate_incoming.py panse/data-incoming/moleg-court-rulings-20261226` → **PASS** (4 JSON + 4 CSV, 99,989행)
