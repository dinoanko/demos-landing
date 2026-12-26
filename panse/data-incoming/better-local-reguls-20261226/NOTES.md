# 트랙3 지자체 자치규제 전수 — better-local-reguls-20261226

## ① 총 건수 / 지자체 수 / 조례 수
- 총 40,135건, 4,022페이지 전수 완료 (실패 페이지 0, 중복 키 0)
- 자치단체(local_gov 고유값) 243곳, 조례·규칙(자치단체×ordinance_name 고유쌍) 12,735개
- 자치법규근거 빈칸 70건(원본 목록 빈칸), 조문(article_ref) 미표기 519건은 원본 표기 그대로
- 기준일(as_of) 2026-12-26, 출처 https://www.better.go.kr/fz.stats.LcgovRegulSlPL

## 수집 방식 (실측)
- robots.txt `User-agent: * / Allow: /` 확인 후 수집. 전역 시작률 1.4 req/s 이하, 동시 6, 차단(403/429) 0회
- 목록은 HTML POST(showList=true, sch_org_cd_nm=광역명, pageNo, targetRow), 10건/페이지 고정(rowCount=1000으로 바꿔도 10건 반환 실측)
- 광역 분할은 지도 UI 실측 16개. 전남·광주는 `전남광주통합특별시` 단일 분할이며, `전라남도`·`광주광역시` 개별 조회는 0건 실측(중복 없음). 그래서 17개 광역이 16개 파일로 나뉨
- 시도별 건수: 경기 6,471 · 전남광주통합 4,577 · 경북 3,391 · 강원 3,192 · 전북 3,127 · 충남 3,032 · 경남 3,011 · 충북 2,524 · 서울 2,450 · 인천 2,142 · 부산 1,614 · 제주 1,269 · 대구 1,211 · 울산 890 · 대전 735 · 세종 499
- 모든 행 source_url·as_of·extracted_at 포함, PII 0 (담당자명·전화번호 미수집)

## 필드와 빈칸 사유
- 수집: metro_region, local_gov, regul_id(ref_no), ref_renew_no, seq_no, regul_name, ordinance_name, article_ref, ordinance_refs(복수 근거 전체), enforcement_date
- `regul_type`(등록사유: 신설/강화 등), `competent_dept`(처리기관), `parent_law`(상위법령)는 목록에 없고 상세카드(POST /fz.stats.PuLcgovRegulCardSl, ref_no·ref_renew_no·seq_no) 전용이라 이번 납품에서는 null. 상세 키 3종을 행마다 보존했으므로 후속 배치에서 상세 전수(40,135회 호출, 1.4 req/s 기준 약 8시간)로 채울 수 있음. 지어낸 값 없음

## ③ 트랙3 ↔ 트랙2(46개 부처 법령) 상위법령 매칭
- 상위법령 보유율: 미측정 (상세카드 전용 필드라 목록 전수만으로는 산출 불가)
- 매칭률: 매칭 대기. 본 납품 시점에 트랙2 확정본을 확인하지 못했고, 트랙3 쪽 parent_law도 null이라 매칭을 실행하지 않음
- 후속 순서: ① 상세카드 전수로 parent_law·regul_type·competent_dept 채우기 → ② 트랙2 법령명 정규화 매칭 → ③ 보유율·매칭률 실측 보고

## 검증
- `python3 panse/data-incoming/validate_incoming.py panse/data-incoming/better-local-reguls-20261226` 실행 결과는 PR 본문에 첨부 (jsonl은 검증기 대상 외, summary-by-region.json이 generic rows 스키마로 검사됨)
- 자체 검증: 페이지별 행수(마지막 페이지 제외 10건) 강제, (regul_id, ref_renew_no, seq_no) 중복 0, local_gov가 metro_region으로 시작하지 않는 행 0

## 백필7 시행일 시계열 파생 (2026-12-26)

- ① earliest_available_date: **1961-03-03** (enforcement_date 유효 범위 1961~2026 최소값). 원문 이상치 1192-02-01 1건(고양시 수도급수 조례)은 임의 수정 없이 파생 파일 anomalies에 분리. 최신 유효 시행일 2026-12-28, 2027년 시행일 5건은 시행예정으로 원문 보존. 제정일·개정일은 목록에 없어 null(상세카드 전용).
- ② 기존 → 추가 → 총 누적: 기존 자치규제 40,135행(광역 16/16, 4,022페이지 전수, 실패 0) → 파생 추가 `ordinance-date-timeseries.json` 조례 단위 12,735행(조례별 earliest/latest enforcement_date·시행일 전건·regul_id 연도·조문 보존) → 총 누적 행 40,135, 조례 12,735개, 자치단체 243곳. 시행일 빈칸 1행.
- ③ 연도별 시행일 분포 (현행 자치규제 행 기준, 제정 건수 아님): 1960년대 23 · 1970년대 94 · 1980년대 260 · 1990년대 1,569 · 2000년대 5,523 · 2010년대 17,285 · 2020~2026년 15,374 · 2027년(예정) 5 · 1192년(이상치) 1. 최근 연도: 2015년 2,387, 2016년 1,792, 2017년 2,274, 2018년 1,773, 2019년 1,831, 2020년 2,250, 2021년 2,390, 2022년 1,836, 2023년 2,328, 2024년 3,355, 2025년 2,013, 2026년 1,202. 빈 연도: 1965·1967·1969년(해당 시행일 행 0건, 제도 부재로 해석 금지). 전 연도 표는 파생 파일 meta.yearly_enforcement_counts, regul_id 연도 분포는 yearly_regul_id_year_counts.
- ④ validate_incoming.py: 아래 백필7 실행 결과 참조 (ordinance-date-timeseries.json 12,735 rows + summary-by-region.json 16 rows PASS).
