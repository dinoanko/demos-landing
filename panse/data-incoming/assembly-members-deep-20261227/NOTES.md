# 22대 국회의원 전수 심층 수집 — 소속위원회·보좌진·약력 소속·본회의 표결·연구단체·포럼·재산공개 6칸 (2026-12-27)

상진 님 지시(2026-12-27 01:40) + 추가 URL 3건(연구단체 활동내역·NARO 의원연구단체·의원실행사 scheduleMemna)에 따라
**제22대 현직 국회의원 전수(국회 OpenAPI 22대 인적사항 list_total_count=299명, 2026-12-27 조회)**를 공식 페이지·내부 JSON API로 수집·정규화했습니다.
브라우저 도구 없이 순수 Python(`requests`) + `vault`(vault `ASSEMBLY_API_KEY`, 값 미기재) + `gh`로만 수집했습니다.

> **명단 수 실측**: 국회 OpenAPI `nwvrqwxyaytdsfvhu`(22대 의원 인적사항) `list_total_count = 299`명(2026-12-27).
> 제22대 의석 300석 대비 1석 차이(공석)이며, ALLNAMEMBER 22대 임기 이력 321명은 임기 중 퇴임·승계를 포함하므로 **현직 299명**만 수집했습니다.
> ("301명"은 브리프의 상한 표현 — 실측 현직은 299명.)

## 파일 목록과 행 수

| 파일 | 내용 | 행 수 |
|---|---|---:|
| `members_deep_profiles.json` | 의원 299명 전수 통합 프로필(위원회·보좌진·약력·약력 소속·연구단체·활동·포럼·표결·재산 6칸) | 299 |
| `staff_edges.jsonl` | 의원 ↔ 보좌진 성명·직책(보좌관/선임비서관/비서관) 엣지 | 2,619 (보좌관 584 · 선임비서관 589 · 비서관 1,446) |
| `bio_affiliation_edges.jsonl` | 의원 ↔ 약력 출신 기관(학교·정부부처·청와대·국정원·공공기관·대학·연구소·로펌·기업·정당·군) 엣지 | 1,338 |
| `research_group_activity_edges.jsonl` | 의원 ↔ 연구단체 활동(가입 연구단체·활동보고서·연구용역보고서·세미나영상·토론회·정책자료) 엣지 | 28,405 |
| `forum_memberships.json` | NARO 의원연구단체 72개 단체별 소속 의원 명단(대표·연구책임·구성) + 엣지 rows | 72단체 / 779 엣지 |
| `forum_membership_edges.jsonl` | 위 779개 포럼 멤버십 엣지(jsonl) | 779 |
| `vote_summary_by_member.json` | 의원별 본회의 표결 집계(찬성·반대·기권·불참 추정) + 핵심 표결 내역 | 299 |
| `vote_bills_key.json` | 핵심(쟁점·규제) 가결 법안 134건 목록(표결현황) | 134 |
| `vote_edges_key_bills.jsonl` | 핵심 법안 × 의원 299명 표결 엣지(bill_id ↔ mona_cd ↔ vote_result) | 40,066 |
| `vplatform_seminar_probe.json` | vplatform 세미나 영상페이지 주최 실측 + 의원별 세미나 영상 cid/sid 교차 매핑 | 3,396 |
| `members-assets-schema.json` | 재산공개 6칸 공식 스키마 + 299명 슬롯 | 299 |
| `schedule_memna_events.json` | 국회 의원실행사(scheduleMemna.do) 전체 목록 33,683건 + 팝업 상세 2,011건 | 33,683 |

모든 행에 `source_url`·`as_of`(`2026-12-27`)·`extracted_at`·`evidence_tier="official"` 포함. (PII 제외 — 아래 유의)

## 수집 소스·엔드포인트 실측

### 1) 의원 기본·보좌진·약력
- `https://open.assembly.go.kr/portal/openapi/nwvrqwxyaytdsfvhu` (22대 의원 인적사항, 인증키는 vault `ASSEMBLY_API_KEY`) → `list_total_count=299`. `MONA_CD`·`HG_NM`·`ENG_NM`·`POLY_NM`·`ORIG_NM`·`CMIT_NM`·`STAFF`(보좌관)·`SECRETARY`(선임비서관)·`SECRETARY2`(비서관)·`MEM_TITLE`·`ASSEM_ADDR` 등.
- **의원 소개페이지** `https://www.assembly.go.kr/members/22nd/<ENG_ID>` (ENG_ID 대부분 `ENG_NM` 공백 제거, 불일치 2명은 `memberProfile.do`의 `hdn_openNaId`로 보정 — 예: 강승규→`KangSeungKyoo`, 구자근→`KUJAKEUN`) → 299/299 HTTP 200.
  - 파싱: 선거구·소속위원회·당선횟수·사무실 호실·개별 홈페이지·**보좌관/선임비서관/비서관 성명**·**주요약력 `<pre>` 원문(bio_raw)**.
  - **PII 제외**: 페이지에 있는 이메일·사무실 전화는 저장하지 않음. 보좌진은 「성명 + 공적 직책(보좌관/선임비서관/비서관) + 의원실 소속」 엣지만 저장(연락처 0).

### 2) 본회의 표결 (의원별 실제 기록)
- 의원별: `POST/GET https://www.assembly.go.kr/portal/assm/assmPrpl/findAssmVoteResult.json?monaCd=<MONA_CD>&age=22&pageUnit=2000` → 299명 전원 **418,004건** 표결 기록(찬성 399,796 · 반대 11,330 · 기권 6,878; 기록에 없으면 보표=불참).
- 법안별: `https://open.assembly.go.kr/portal/openapi/ncocpgfiaoituanbr?AGE=22` (의안별 표결현황) → **1,970건**(원안가결 1,360 · 수정가결 607 · 부결 3; 2024-07-04~2026-12-23).
- **22대 표결 유니버스 = 1,974건** = 표결현황 1,970 + 표결현황에 없는 탄핵소추안 4건(2024-07-02, 의원 기록 billUrl에서 확인).
- 의원별 집계: `vote_counts = {찬성, 반대, 기권}`, `participated`, `absent_estimated = 1,974 − participated`, `participation_rate`, `first_vote_date`·`last_vote_date`, `absent_since_first_vote_estimate`(재임 전 표결 보정치).
  - 예: 박선원 1,700건(찬성 1,640 · 반대 19 · 기권 41) / 불참 추정 274 / 참여율 86.12%.
  - 승계·보궐 의원(예: 한동훈 2026-06-11 첫 표결 190건, 송영길 153건)은 `absent_since_first_vote_estimate` 병기.
- **핵심 가결 법안 134건** 선정: ① 가결(원안·수정) 법률안 중 반대 ≥30 ② 2026-01-01 이후 가결 법률안 중 반대 ≥10 ③ 규제 키워드(75개) 포함 가결 법률안 중 반대 ≥10.
  → `vote_edges_key_bills.jsonl`: 134 × 299 = **40,066 엣지**(표결은 찬성/반대/기권, 미참여는 `불참`).
- ⚠ 찬성·공동발의는 동의·지지로 해석하지 않음. 불참은 차감 추정치(원 기록에 보표 없음).

### 3) 연구단체 활동내역 (추가 URL 1: `rptMst.do`)
- 페이지 `https://www.assembly.go.kr/portal/assm/assmRpt/rptMst.do?monaCd=<MONA_CD>&st=22&viewType=CONTBODY`의 `<script>`에서 내부 JSON 6종을 확인해 299명 전수 호출:
  - `findStudyOrg.json`(연구단체 활동내역) → 1,573행 중 제22대 779행(`regdaesu=22`)·전 대수 이력 포함 전체 1,573행 → `study_group_membership` 엣지
  - `findAssmRptOreport.json`(연구단체 활동보고서) → 14,252행 → `research_group_activity_report`
  - `findAssmRptReshr.json`(연구용역 결과보고서) → 1,123행 → `research_service_report`
  - `findAssmVideo.json`(정책세미나 영상) → 11,864행 → `policy_seminar_video` (cid/sid/eventdt/title/hostList/additionalhostnm 포함)
  - `findAssmRptPolcd.json`(정책자료실) → 335행 → `policy_doc`
  - `findAssmRptDisccs.json`(토론회 개최내역) → 52행 → `debate_host`
- 합계 **28,405 엣지**. 의원별 요약은 `members_deep_profiles.json.research_activity`.

### 4) 의원연구단체(NARO) 소속 명단 (추가 URL 2: `dataA.do?cntsDivCd=NARO&menuNo=600242`)
- 목록: `https://www.assembly.go.kr/portal/cnts/cntsCont/dataA.do?menuNo=600242&cntsDivCd=NARO&daesuCd=22` → **제22대 72개 단체**(8페이지).
- 상세: `...dataA.do?menuNo=600242&cntsDivCd=NARO&reSeqNo=<reSeqNo>` 72개 전수 파싱 → 대표의원·연구책임의원·구성의원(정당)·연구목적·분야.
- **779 멤버십 엣지**(대표의원 105 · 연구책임의원 87 · 구성의원 587), 294명 매칭(현직 299명 중 5명은 등록 단체 없음: 안상훈·이진숙·송영길·한기호·강승규).
- 공식 상세페이지에 구성의원 항목이 **비어 있는 단체 4개**: 국회 검찰개혁포럼(800070)·조세 금융 포럼(800047)·국가교통망혁신포럼(800037)·대한민국 전환과 미래 포럼(800025) — 공식 데이터 공백 그대로 기록.
- 동명이인 `박지원` 2명(해남완도진도 / 군산김제부안): rptMst 연구단체 활동내역의 `reSeqNo` 교차로 6건 모두 해소.
- `members_deep_profiles.json`의 `forums` 필드로 의원별 연결.

### 5) vplatform 세미나 영상페이지 주최 실측
- `GET https://vplatform.assembly.go.kr/video/seminar/FULL?cid=103396&sid=146904` → HTTP 200이지만 **2,143바이트 SPA 껍데기**(`<div id="root">`, 정적 HTML에 제목·주최 없음).
- SPA 번들 `/static/js/main.4af150ec.js`에서 API 경로 확인 → **실제 호출은 `POST https://vplatform.assembly.go.kr/api/api/cms/content/contentInfo`**(axios baseURL `/api` + 경로 `/api/cms/...` → 이중 `/api`; 단일 `/api`는 404), payload `{"cid":103396,"sid":146904,"contentType":"FULL"}`.
- 응답 `data[0].data`에 `seminarTitle`·**`hostList`(공동주최 의원실 전체)**·`sponsorNm`·**`posterText`(주최·주관·일시·장소·좌장·패널)**·`eventDt`·`beginTime`·`endTime`·`fcltName`·`policyNm`·`posterPath`·`thumbFile`·`videoFile1~3`·`attend[]`·`file[]` 반환.
- **핵심 발견**: 의원 페이지 `findAssmVideo.json`의 `hostList`는 **조회한 의원실 1곳만**(예: "강경숙 의원실") 반환하지만, vplatform `contentInfo.hostList`는 **공동주최 전체 명단**("강경숙 의원실,강득구 의원실,…")을 반환 → 주최 실측은 vplatform API가 정확.
  - 예(골든 cid 103396 / sid 146904): 제목 "3,000만 외국인 관광객 시대 왜 의료관광이 핵심인가?" · 일시 2026-11-24 10:30~12:30 · hostList "정연욱 의원실,조계원 의원실" · 주관 "대한성형외과의사회, 대한피부과의사회, …" · posterText "주최: 조계원, 정연욱".
- **교차 매핑**: 의원별 rpt 영상 목록의 cid/sid **3,396건(중복 제거)**을 vplatform contentInfo와 1:1 매칭(오류 0, 11,864 의원-영상 행이 3,396 세미나로 수렴). 공동주최 2곳 이상 1,729건.
  - 로컬 `panse/data/seminars.json`·`seminar-lobby.json`에는 cid/sid 필드가 없어(실측 0건) 직접 조인 불가 — 위 매핑으로 대체.

### 6) 의원실행사(scheduleMemna.do) — 추가 URL 3
- 페이지: `https://www.assembly.go.kr/portal/assm/memna/scheduleMemna.do?menuNo=600096` (JS로 목록·팝업 로드).
- script에서 확인한 내부 XHR JSON:
  - `POST /portal/assm/memna/list.json` (params: menuNo=600096, pageIndex, scheduleDivCd, beginDate, endDate, searchKey, searchVal, **_csrf 메타토큰**; `pageUnit=1000` 허용) → **33,683건 전수**(2020~2026; 국회행사 17,914 · 기자회견 9,003 · 위원회 4,987 · 발언(국회의장) 1,289 · 본회의 302 · 국회부의장 129 · 공청회 54 · 전원위 5).
  - `POST /portal/assm/memna/view.json` (uniqId, _csrf) → `result.conts`(HTML 이스케이프, 본문에 **연락처·이메일 포함** → 문의 줄 삭제+마스킹 저장).
  - `GET /portal/assm/memna/findMemnaSchlDay.json?meetYear=&meetMonth=` (월 캘린더), `findSchl.json?schlDivId=S00` (일자별).
- `contsYn=Y` 또는 첨부 2,011건 팝업 상세 수집 → `schedule_memna_events.json.rows[].detail`.
- **포스터/웹자보 이미지 URL**:
  - 목록 JSON `imgUrl`/`thumbImgUrl`(첨부파일) — **152건**(고유 152): 지도형식 이미지 **142건**(jpg 126·png 15·jpeg 1) + PDF 10건. `poster_img_url`·`poster_thumb_url`·`orig_file_nm` 필드.
  - 팝업 상세 `conts` 내 외부 이미지 URL: 4건. base64 인라인 이미지만 있는 행 4건(외부 URL 아님, 카운트만 `img_data_count`로 기록).
  - 이미지 OCR/비전 추출은 다음 전용 배치.

### 7) 재산공개 6칸 스키마 (`members-assets-schema.json`)
- 6고정 슬롯: ① `stock_portfolio` ② `total_asset_timeseries` ③ `committee_stock_overlap` ④ `blind_trust_review` ⑤ `digital_assets` ⑥ `political_donations`.
- 값 매핑 원천: 기존 `panse/data/lawmaker-assets.json`(보도 전재 **표본 9명**, 2025-12-31 신고·2026-03-26 공개). 나머지 290명은 전 슬롯 `status: "unverified"`(허위 값 0).
- 슬롯별 채워진 의원 / 미확인:
  - `stock_portfolio`: 4 / 295 (안철수·고동진·백종헌·윤상현 — 종목별 내역 부분 확인)
  - `total_asset_timeseries`: 9 / 290 (단일 시점 1점 — 시계열 아님)
  - `committee_stock_overlap`: 4 / 295 (**사실만 병기** — 현 상임위원회 + 보유 종목명, `judgement=null`, 직무 관련성 판정 없음)
  - `blind_trust_review`: 5 / 294 (4명 스냅샷 3,000만원 초과 추정 + 최수진은 변동사유 '백지신탁' 기재만, 추정치 null)
  - `digital_assets`: 1 / 298 (박충권 — 이더리움·디스체인·비트코인, 배우자 명의)
  - `political_donations`: 0 / 299 (재산공개 항목 아님 — 정치자금법 회계보고서 별도, 수집 범위 밖)
- **금지 규칙 반영**: `상임위-보유 종목 직무 관련성`은 사실과 심사 판정을 분리(단정 금지), 거래내역·수익률 백테스트 미생성.

## 골든 검증 — `PARKSUNWON` (박선원, MONA_CD `VZA76236`)
- 페이지 `https://www.assembly.go.kr/members/22nd/PARKSUNWON` HTTP 200 · 인천 부평구을 · 국방위원회, 정보위원회 · 의원회관 630호.
- 보좌관 `강화수, 신동일` · 선임비서관 `김지혜, 전은희` · 비서관 `김태인, 이혜인, 김민지, 천서현, 이승섭` — 브리프 기대값 일치.
- 약력 소속(bio_affiliations): 영산포상업고등학교·연세대학교·워릭대학교(이상 school) · 청와대·국가안보실(blue_house) · 외교부(재외공관)(government) · 국가정보원(nis) · 연세대학교(university) · 브루킹스연구소(research_institute) · 더불어민주당(party) — 원문 라인(raw_line) 첨부.
- 연구단체(22대): 「국회한반도평화포럼」 · 국가 미래비전 포럼. 포럼(NARO): 국회한반도평화포럼 **연구책임의원**, 국가 미래비전 포럼 구성의원.
- 활동: 정책세미나 영상 31 · 연구단체 활동보고서 21 · 연구용역 결과보고서 7.
- 표결: 1,700건(찬성 1,640 · 반대 19 · 기권 41), 불참 추정 274, 참여율 86.12%; 핵심 134법안 중 찬성 121·기권 7·불참 6.

## 방법론·주의
- **약력 소속 자동 구조화**: 공식 소개페이지 약력 원문 라인을 정규식·사전(정당 27종·정부부처 50여·공공기관 등)으로 유형 분류. 수작업 전수 검수가 아님이므로 각 엣지에 `raw_line` 원문을 남겨 재검증 가능.
  - 유형별: school 486 · party 321 · government 196 · blue_house 96 · public_institution 69 · university 63 · research_institute 38 · law_firm 32 · military 19 · company 14 · nis 4.
  - `university` = 대학에 교수·강사·겸임·객원 등 직을 가진 라인, 나머지 학교 라인은 `school`.
  - 국회 상임위·특위·국정조사 라인은 출신 기관이 아니므로 제외.
- **PII**: 이메일·전화·주민번호 패턴은 저장 전 일괄 마스킹(검증기 PII 0 통과). 보좌진 연락처 없음. 의원 회관 전화·이메일 없음.
- **약력 공백 의원 4명**: 노종면·박정훈·전현희·천하람 — 공식 소개페이지 `<pre>` 약력이 비어 있음(`bio_status="empty_on_official_page"`, `bio_affiliations=[]`). API `MEM_TITLE`도 공백.
- **보좌진 미공개 6명**: 김미애·김태규·나경원·정점식·용혜인·이학영 — 공식 OpenAPI의 STAFF/SECRETARY/SECRETARY2가 모두 null(공식 페이지도 공백).
- **표결 유니버스 차이**: 의안별 표결현황(1,970)은 탄핵소추안 4건(2024-07-02)을 포함하지 않아 의원별 기록의 billUrl에서 함께 유니버스(1,974)로 합산.
- **시점**: 모든 데이터는 2026-12-27 조회 스냅샷. 표결은 2026-12-23까지, vplatform 세미나는 2024~2026(일부 2023), scheduleMemna는 2020~2026.
- **동명이인**: 현직 299명 중 `박지원` 2명. 포럼 매칭은 study reSeqNo 교차로 해소. 다른 동명이인은 없음.

## 검증
```
python3 panse/data-incoming/validate_incoming.py panse/data-incoming/assembly-members-deep-20261227
```
→ **PASS** (JSON 7개: forum_memberships(779), members-assets-schema(299), members_deep_profiles(299), schedule_memna_events(33,683), vote_bills_key(134), vote_summary_by_member(299), vplatform_seminar_probe(3,396)). `.jsonl` 5개는 검증기 대상 아님(형식 동일하게 source_url·as_of·extracted_at·evidence_tier 포함).

## 재현 스크립트 (작업 scratch)
`/workspace/scratch/assembly-members-deep/` — `collect2.py`(의원 299명·rpt 6종·표결 수집), `vp_enrich.py`(vplatform contentInfo 3,396건), `memna_details.py`(의원실행사 상세 2,011건), `bio_affil.py`(약력 소속 파서), `build_outputs.py`(본 폴더 빌더).
