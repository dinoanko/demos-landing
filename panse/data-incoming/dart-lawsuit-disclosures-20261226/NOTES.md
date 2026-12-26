# OpenDART 상장사 소송 공시 5년치 전수 — 2021-12-26 ~ 2026-12-26 (2026-12-27 수집)

## 무엇이 몇 행인지
- **`lawsuit_disclosures.json` / `.csv` — 5,610행 (고유 rcept_no 5,610 · 중복 0)**
  - 시장 구분: 코스닥(K) 2,827 · 유가증권(Y) 1,408 · 기타(E, 상장폐지 등) 1,279 · 코넥스(N) 96
  - **KRX 상장사 2,775개사 유니버스(`dart-cross-network-20261226/universe.json`) 매칭 4,331행** (`in_universe_2775=true`) · 고유 기업 657곳(그중 유니버스 536곳)
  - 연도: 2021년 13 · 2022년 786 · 2023년 1,001 · 2024년 1,217 · 2025년 1,287 · 2026년 1,306
  - 공시유형: 거래소공시(I) 5,245 · 주요사항보고(B) 365
  - 유형 분류(`disclosure_kind`): `lawsuit_ruling` 2,430 · `lawsuit_filing` 2,379 · `other` 474 · `major_report` 306 · `class_action` 21
  - 진행단계(`stage`): 판결·결정 2,799 · 제기·신청 2,757 · 항소·상고·항고 24 · 기타 30

## 수집 방법 (실측)
- 원천: **OpenDART `https://opendart.fss.or.kr/api/list.json`** (국내 IP + 볼트 `DART_API_KEY`)
- **전수 스캔: 21개 분기 창 × pblntf_ty B·I = 311,275행 스캔** (B 39,846 · I 271,429; corp_code 없이 최대 3개월 제약 → 분기 분할, 100행/페이지, 3,136페이지)
  - 페이지 합계 = `totalCnt` 합계 311,275 = 수집행 311,275 (누락·중복 0, 고유 rcept_no 311,275)
- 제목 키워드 필터: `소송|판결|가처분|항고|상고|항소|재항고|손해배상|소장|중재|화해` → **5,610행** (스캔분의 1.80%)
  - 키워드별 히트(중복 포함): 소송 5,207 · 판결 2,507 · 가처분 1,396 · 항고 176 · 항소 59 · 손해배상 46 · 재항고 21 · 상고 16 · 중재 9 · 소장 6 · 화해 3
  - **`과징금`·`위헌`·`행정소송`은 B·I 제목 311,275행 전체에서 0건** (DART 공시 제목에는 해당 어휘가 쓰이지 않음 — 참고)
  - 제외: 도산절차 공시(파산신청 197·회생절차 781 등 제목의 순수 도산 공시), 횡령·배임·검찰기소/고발 등 비소송 제재 공시, 제목 키워드 미해당 305,665행
- **원문 파싱: `document.xml`(공시서류 원본파일) 5,610건 요청 → 5,607건 확보** (3건은 DART `status 014 파일이 존재하지 않음`: rcept_no 20240131801122 · 20251105000227 · 20260930900265 — 목록 필드는 유지, 상세 필드만 공란)
  - 원문 텍스트 → 번호 라벨(사건의 명칭·사건번호·원고(신청인)·청구내용/판결ㆍ결정내용·판결ㆍ결정사유·관할법원·향후대책·제기ㆍ신청일자·판결ㆍ결정일자·확인일자·판결ㆍ결정금액/청구금액·기타 투자판단) 파싱
  - 상세 필드 커버리지: 사건명 5,103(91.0%) · 사건번호 5,460(97.3%) · 원고 5,111(91.1%) · 관할법원 5,145(91.7%) · 내용(요지) 5,468(97.5%) · 제기/판결일자 5,127(91.4%) · 금액(판결·결정금액 458 + 청구금액 636) 1,094(19.5%) · 피고 3 (DART 서식에 피고 별도 칸이 거의 없고 청구내용 안에 기재됨)
  - 원문 텍스트에서 이메일·전화번호·주민번호 패턴 제거 후 적재(PII 0)

## 필드 (`lawsuit_disclosures.csv` 32열 = JSON과 동일)
`rcept_no`(접수번호) · `corp_code` · `stock_code`(종목코드) · `corp_name`(공시 상장사명) · `corp_cls`(Y/K/N/E) · `market`(KOSPI/KOSDAQ/KONEX, 유니버스 매칭분) · `in_universe_2775` · `as_of`(공시일 YYYY-MM-DD) · `pblntf_ty`(B/I) · `report_nm`(보고서명) · `disclosure_kind` · `stage`(진행단계) · `case_name`(사건의 명칭) · `case_number`(사건번호) · `plaintiff`(원고·신청인) · `defendant`(피고, 원문에 별도 기재가 있을 때만) · `court`(관할법원) · `claim_amount_won`(청구금액, 원) · `ruling_amount_won`(판결·결정금액, 원) · `equity_won`(자기자본, 원) · `equity_ratio_pct`(자기자본대비 %) · `large_corp`(대규모법인여부) · `filed_date`(제기·신청일자) · `ruling_date`(판결·결정일자) · `confirmed_date`(확인일자) · `content_summary`(청구내용·판결내용 요지, ≤600자) · `ruling_reason`(판결·결정사유, ≤400자) · `future_plan`(향후대책, ≤300자) · `note`(기타 투자판단 참고사항, ≤400자) · `correction_reason`(정정사유) · `source_url`(DART 뷰어 `https://dart.fss.or.kr/dsaf001/main.do?rcpNo={rcept_no}`) · `extracted_at`

## 확인한 출처
- `https://opendart.fss.or.kr/api/list.json` (pblntf_ty=B·I, bgn_de/end_de 분기 21창)
- `https://opendart.fss.or.kr/api/document.xml?rcept_no=…` (공시서류 원본파일 ZIP 내 XML)
- `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=…` (행별 뷰어 URL)
- KRX 2,775개사 유니버스: `panse/data-incoming/dart-cross-network-20261226/universe.json` (기존 09b43c9 산출)

## 검증
- `python3 panse/data-incoming/validate_incoming.py panse/data-incoming/dart-lawsuit-disclosures-20261226` → **PASS** (json 5,610 rows · csv 5,610 rows)
- PII 0 · 모든 행 `source_url` http(s) · `as_of` YYYY-MM-DD · 빈칸 0
