# PRISM 정책연구과제 목록 전수 수집 — 진행 노트 (완료, 2026-12-26 23:13 KST)

## 결과
- **목록 전수 수집 완료: 7,965 / 7,965건 (399페이지 × 20건/페이지, 마지막 399페이지 5건)**
- 고유 `asmt_id` 7,965건 · 중복 0건
- 산출물: `prism_projects_list_full.csv` (헤더 1행 + 7,965행, UTF-8 BOM)
- 검증: `validate_incoming.py` → PASS (7965 rows)

## 원본·수집 방식
- 원본: `https://www.prism.go.kr/homepage/asmt/list` (국내 IP 브라우저 exit KR, 비로그인 공개 조회)
- 화면 설정: 목록 표시 20건/페이지 (총 7,965건 → 399페이지), 기본 정렬 그대로(최신 등록순)
- 수집: 페이지 방문마다 목록 React 상태의 `dataList` 20건(모든 화면 컬럼 + 내부 `asmtId`)을 읽어 누적, 20페이지(400건)마다 CSV로 내려받아 보관
- 페이지 범위: 1~200 (4,000건, 직전 배치 22:45 저장분 `prism-list-4000.csv`) + 201~399 (3,965건, 23:12 저장분 `prism_parts_201-399.csv`) = 전수 7,965건
- 두 구간 asmt_id 교집합 0 · 페이지 경계 연속 확인(200p 끝 `1813266-202400022` → 201p 첫 `1450000-202400099`)

## 컬럼 (15)
asmt_id, asmt_nm, clsf_sys_nm, info_rls_cd, rsch_inst_nm, prgrs_stts_cd, inst_nm, rsch_bgng_ymd, rsch_end_ymd, inq_cnt, rcmdtn_asmt_yn, detail_url, source_url, as_of, extracted_at

- `asmt_id`: PRISM 연구과제 ID (상세 URL `/homepage/asmt/{asmt_id}`)
- `clsf_sys_nm`: 연구분야(주제분류) — 값 없는 건 빈칸(원본도 빈칸)
- `info_rls_cd`: 공개 / 비공개 / 부분공개
- `prgrs_stts_cd`: 진행단계 (예: 연구결과활용)
- `rsch_bgng_ymd`·`rsch_end_ymd`: YYYY-MM-DD 로 정규화 (원본 YYYYMMDD)
- `inq_cnt`: 조회수 · `rcmdtn_asmt_yn`: 우수과제 여부 (Y/N)
- `detail_url` = `https://www.prism.go.kr/homepage/asmt/{asmt_id}`, `source_url` = 목록 URL
- `as_of`: 기준일 2026-12-26
- `extracted_at`: 페이지별 수집 시각 (UTC ISO-8601)
- 금지 항목: PII(담당자 연락처·이메일) 0 — 목록 화면에 있는 필드만 수집

## 폴더 파일
- `prism_projects_list_full.csv` — 전수 7,965건 (최종)
- `prism_parts_201-399.csv` — 이번 배치 신규 3,965건 (201~399페이지 원본)
- `prism_projects_list_checkpoint.csv` — 직전 배치 체크포인트 3,800건 (1~190페이지; 191~200페이지는 `prism-list-4000.csv`로 확장됨)

## 다음 작업 (참고)
- 상세(계약금액·계약일자·보고서 PDF URL) 수집: `/homepage/asmt/{asmt_id}` → 상세 API `/v1/researchsrch/info` (POST {asmtId})
