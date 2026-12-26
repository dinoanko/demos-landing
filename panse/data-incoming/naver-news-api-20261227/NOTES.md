# naver-news-api-20261227 — 네이버 뉴스 검색 OpenAPI 검증 · 단체×전현직 정관계 인물 엣지 · 단체↔단체 근접성 (완료, 2026-12-27 03:0x KST)

- **무엇**: 네이버 뉴스 검색 OpenAPI HTTP 200 검증 → 단체 300곳 × 역할 6쿼리 × 3페이지(5391콜, 실패 0) → 응답 477,926건/고유 기사 231,184건 → `org-person-news-edges.jsonl` 169,536행(단체×인물 122,741쌍 · press_verified 46,795 · press_single 75,946 · 인물 13,776명) + `org-org-proximity.jsonl` 70,347쌍(가중치≥2, 2,661단체) + `klia-summary.json`(생명보험협회 410명 · 복붙 146명 중 76명 52.1% 일치) + `manifest.json`
- **검증**: `validate_incoming.py` PASS(klia-summary 410 rows · manifest 300 rows) · jsonl PII 스캔 0건 · 총 API 5500콜(일일 25,000의 22.0%)
- **출처**: Naver News Search OpenAPI `openapi.naver.com/v1/search/news.json` · `panse/data/bigkinds-expansion-plan.md` · `work/demos-landing/panse/data/orgs.json`·`entities.jsonl`(fusion) · `klia-politicians-candidate.json`(146명) — 한계: 쿼리당 300건 표본, title+description 매칭만(본문 미수집), 3글자 이름 동명이인 오탐 가능.
