# 네이버 뉴스 검색 OpenAPI — 판세 단체 300 × 전·현직 정관계 인물 뉴스 엣지 (2026-12-27)

## 0. 한 줄 요약

- 네이버 뉴스 검색 OpenAPI(`https://openapi.naver.com/v1/search/news.json`) **골든 테스트 HTTP 200 OK** (query `생명보험협회 국회의원`, total 2,528 · 100건 · originallink 100%).
- 단체 **300곳** × 역할 6쿼리 × 3페이지 = 5,400콜 → **5391콜 성공(실패 0)** · 나머지 9건은 결과 100건 미만으로 뒤 페이지 생략. 사전 검증·프로브 109콜 합계 **5500콜** = 일일 무료 한도 25,000의 **22.0%**.
- 응답 항목 **477,926건** → 고유 기사 **231,184건** → `org-person-news-edges.jsonl` **169,536행** (단체×인물 **122,741쌍**: 복수 기사 `press_verified` 46,795 · 단일 `press_single` 75,946) · 고유 인물 **13,776명**.
- 같은 응답에서 추가 API 호출 0회로 **단체↔단체 근접성** `org-org-proximity.jsonl` **70,347쌍**(가중치≥2 · 2,661개 단체) 산출.
- `생명보험협회(#org/25)`: 기사 1,247건에서 전·현직 인물 **410명** 매칭 · Top1 **김철주 313건** · 사용자 복붙 후보 146명과 **76명(52.1%) 일치**.
- 검증: `python3 panse/data-incoming/validate_incoming.py panse/data-incoming/naver-news-api-20261227/` → **PASS** (klia-summary.json 410 rows · manifest.json 300 rows). `.jsonl` 2종은 자체 PII 스캔 0건.

## 1. 골든 테스트 (HTTP 검증 — 2026-12-27 02:03 KST)

| 항목 | 실측 |
|---|---|
| 엔드포인트 | `GET https://openapi.naver.com/v1/search/news.json?query=생명보험협회+국회의원&display=100&start=1&sort=date` |
| 인증 | vault 명명 비밀 `NAVER_CLIENT_ID` / `NAVER_CLIENT_SECRET` → 환경변수로만 주입(값 미출력·미저장) |
| **HTTP 상태** | **200 OK** |
| `total` | 2,528 |
| `display` / 수신 `items` | 100 / 100 |
| `originallink` 존재 | 100 / 100 (100%) |
| 응답 키 | `lastBuildDate · total · start · display · items` (item: `title · originallink · link · description · pubDate`) |
| 정렬 확인 | `sort=date` 최신순(2026-12-17 20:52 → 2026-09-21), `sort=sim` 정확도순 |

> 쿼리 문법 프로브: 브리프의 2번째 쿼리 `"생명보험협회 장관 OR 차관 OR 위원장 OR 원장"`은 네이버 뉴스 OpenAPI에서 **혼합 AND·OR가 정상 동작하지 않음**(실측 total=1건, 2017년 기사 1건뿐). 그래서 역할별 **단독 쿼리 6종**(`국회의원 · 장관 · 차관 · 위원장 · 원장 · 청장`)으로 분할 호출했다. `A OR B` 단독 형태는 동작(`생명보험협회 OR 손해보험협회` 1,227건)하지만 `단체 + A OR B` 혼합은 1건으로 떨어진다.

## 2. 수집 설계

### 2.1 단체 300곳 선정 (`tmp/naver_news_20261227/orgs_selected.json`)

| 우선순위 | 출처 | 수 |
|---|---|---:|
| ① | `생명보험협회`(#org/25, orgs.json oid 25) 최상단 고정 | 1 |
| ② | `panse/data/bigkinds-expansion-plan.md` 핵심 단체 115곳 (Wave 1 13 + Wave 2~5 102) — orgs.json/entities 이름 정규화 매칭(22곳은 사전에 없어 문서명 그대로 쿼리) | 92 |
| ③ | `work/demos-landing/panse/data/orgs.json` top100 (rank 1~100, 중복 제외) | 48 |
| ④ | `panse/data/orgnet-index.json` 판세 ORGNET 네트워크 노드 보유 단체(496곳) 중 미선정분, total 순 | 137 |
| ⑤ | 엔티티 매칭분(bigkinds plan → entities org/gov/research/lawfirm) | 20 |
| ⑥ | 계획 문서 단체명이 사전에 없어 이름 그대로 쿼리 | 22 |
| | **합계** | **300** |

- org_id: orgs.json `oid` 277곳 · 나머지는 entities `canonical_id` 또는 null.
- 3곳(한국신ㆍ재생에너지학회 · 인라이프케어 이종협동조합연합회 · 한국문화예술명인회)은 6쿼리 모두 응답 항목은 있었으나 인물 매칭 0 → 엣지 0(297곳에 엣지 존재).

### 2.2 쿼리·페이지 (호출 5,400건 = 300 × 6 × 3)

- 쿼리 = `{단체 검색명} {역할}` (역할 6: 국회의원·장관·차관·위원장·원장·청장).
- 쿼리당 3콜: `sort=date start=1`(최신 100) · `sort=sim start=1`(정확도 100) · `sort=sim start=101`(정확도 101~200), `display=100`.
- 결과가 100건 미만이면 같은 쿼리의 뒤 페이지는 생략(9건 skipped). 호출 간격 ≥0.12s (3 worker 스레드 전역 간격), 평균 0.30s/콜.
- 300단체×6역할 중 쿼리 total 실측 예: 생명보험협회 국회의원 2,528 · 장관 2,588 · 차관 1,041 · 위원장 10,848 · 원장 8,741 · 청장 907.

### 2.3 기사 처리

- `url` = `originallink` 우선, 비어 있으면 `link`(네이버 뉴스 URL) 대체.
- `pubDate`(RFC822, KST) → `pub_date` `YYYY-MM-DD`, `title`/`description` HTML 태그·엔티티 제거·NFKC, 이메일·전화·주민번호 패턴 마스킹.
- 기사 텍스트 = `title + description`(요약 패시지) — 본문 수집 없음.

### 2.4 인물 매칭 (전·현직 무관)

- 사전: `panse/fusion/out/entities.jsonl` **전체 person 엔티티 47,923 → 정제 이름 27,648명** (2~5자 한글 이름; `한국인` 같은 일반어 오탐 14종 수동 검수 제외, 장학회·은행·조합 등 비인명 접미 4~5자 필터).
- person_id 우선순위: lawmakers(`person:lm:*`) > people(`person:people:*`) > orgs_rep(`person:orgrep:*`) > ftc > internal > dart_exec > dart_holder.
- **3글자 이상**: substring 매칭(앞 글자 한글 경계 검사) — `match_rule="name3"`.
- **2글자**(378→445명): 경계 검사 + 뒤 조사/직함 접두 검사 + 앞뒤 ±24자 내 직함 키워드(의원·장관·차관·위원장·원장·청장·회장·교수·변호사·대표·후보·시장·지사·총장·이사장·처장·실장·본부장·수석·비서관·사무총장·위원·간사·대변인·연구원 등) 문맥 필수 → `name2_context`. 추가로 **공적 사전(lawmakers·people·orgs_rep·internal) 인물만 유지**(DART 전용 2글자 이름 제외: 3,826쌍·11,190건).
- 일반어 3글자 오탐(한국인·최우수·주재로·강남구·우수한·정상화·이상의·안정화·한국선·경제환·전문교·전문경·유리하·현명한) 제외: 1,926쌍·15,826건.
- `evidence_tier`: 같은 (단체×인물) 쌍에서 **고유 기사 URL 2건 이상 = `press_verified`**, 1건 = `press_single`.

### 2.5 단체↔단체 근접성 (추가 API 호출 0회)

- 기사 1건의 `title+description`에서 탐지된 단체(선택 300 + orgs.json 9,809 + entities org/gov/research/lawfirm + org-hierarchy + portfolio + 보험연수원·보험개발원 보강 = 13,645개 명칭·230개 별칭) + 그 기사를 가져온 질의 단체를 합쳐, 한 기사에 **2곳 이상 동시 출현**한 쌍을 셈.
- 가중치 = 동시 출현 **고유 기사 수** · 대표 URL 2건(최신 기사 기준) · `as_of` 2026-12-27.
- 명칭 포함 쌍(예: `공공운수노조` ⊂ `전국공공운수사회서비스노동조합`)과 orgs.json 별칭·동명 이중 엔트리(한국경제인연합회→한국경제인협회, 금속노조→전국금속노동조합, 전문대학교육협의회→한국전문대학교육협의회)는 정본으로 병합, 자기쌍 제외.
- 가중치 ≥2만 수록: **70,347쌍 / 2,661개 단체** (전체 1회 이상 동시출현 133,949쌍 중).

## 3. 생명보험협회(#org/25) 실측

- 쿼리 6개 · API 18콜 · 응답 1,800건 → **고유 기사 1,247건**(18콜만 돌린 직후 실측; 이 중 인물 1인 이상 매칭 944건).
- 매칭 인물 **410명**(복수 기사 `press_verified` 197 · 단일 `press_single` 213) · 엣지 파일 수록 607행(쌍별 최대 2건).
- 쿼리별 total: 국회의원 2,528 · 장관 2,588 · 차관 1,041 · 위원장 10,848 · 원장 8,741 · 청장 907.

### 3.1 인물 Top 15 (`klia-summary.json.top15`)

| # | 인물 | 기사 수 | tier | person_source | 복붙146 포함 | 복붙 mentions |
|---:|---|---:|---|---|---|---:|
| 1 | 김철주 | 313 | press_verified | people | - | - |
| 2 | 이병래 | 156 | press_verified | people | - | - |
| 3 | 정희수 | 84 | press_verified | lawmakers | Y | 1187 |
| 4 | 이찬진 | 61 | press_verified | lawmakers | Y | 6 |
| 5 | 정은경 | 46 | press_verified | people | - | - |
| 6 | 김희재 | 43 | press_verified | dart_exec | - | - |
| 7 | 김용덕 | 32 | press_verified | orgs_rep | - | - |
| 8 | 이형일 | 32 | press_verified | dart_exec | - | - |
| 9 | 김주현 | 27 | press_verified | people | - | - |
| 10 | 허경욱 | 27 | press_verified | dart_exec | - | - |
| 11 | 강영구 | 23 | press_verified | dart_exec | - | - |
| 12 | 유광열 | 22 | press_verified | dart_exec | - | - |
| 13 | 정지현 | 22 | press_verified | dart_exec | - | - |
| 14 | 이창용 | 21 | press_verified | dart_exec | - | - |
| 15 | 정지원 | 21 | press_verified | dart_exec | - | - |

### 3.2 사용자 복붙 후보 146명 교차 (`klia-politicians-candidate.json`)

- 후보 146명 중 **76명(52.1%)** 이 네이버 뉴스 OpenAPI 수집분에서도 매칭. 매칭은 기사 title+description 안에서 이름이 잡힌 경우만 — 나머지 70명은 요약 패시지에 이름이 안 나왔거나 수집 표본(쿼리당 300건) 밖일 수 있음.
- 복붙 후보와 무관하게 새로 잡힌 인물 **334명** — 상위: 김철주(생명보험협회장) · 이병래(손해보험협회장) · 정은경 · 김희재 · 김용덕 · 이형일(금융위 부위원장) · 김주현 · 허경욱 · 강영구 · 유광열 · 정지현 · 이창용(한국은행 총재) · 정지원 · 이형주(금융위 상임위원) · 홍원학(삼성생명 사장) · 김현미 · 서경석 · 황성엽(금융투자협회장) · 유재훈(예금보험공사 사장) 등.
- 복붙 146명의 `mentions`(텍스트 빈도)와 본 배치 `article_count`(고유 기사 수)는 분모가 달라 동일 척도가 아니다 — 교차는 "이름 일치 여부"로만 봐야 한다.
- 미일치 70명 예: 강석진, 강선우, 고승덕, 권성동, 김관영, 김광진, 김교흥, 김기웅, 김덕, 김문수, 김미애, 김병욱 …

## 4. 단체↔단체 근접성 — 상위 & 보험 클러스터

### 4.1 전체 상위 15쌍

| # | 단체 A ↔ 단체 B | 동시출현 기사 |
|---:|---|---:|
| 1 | 한국방송협회 ↔ 한국케이블TV방송협회 | 1240 |
| 2 | 생명보험협회 ↔ 손해보험협회 | 954 |
| 3 | 대한건설협회 ↔ 대한전문건설협회 | 893 |
| 4 | 한국바이오협회 ↔ 한국제약바이오협회 | 841 |
| 5 | 한국경제연구원 ↔ 한국농촌경제연구원 | 828 |
| 6 | 한국지방행정연구원 ↔ 한국행정연구원 | 817 |
| 7 | 벤처기업협회 ↔ 중소벤처기업부 | 801 |
| 8 | 중소기업중앙회 ↔ 중소벤처기업부 | 798 |
| 9 | 중소기업중앙회 ↔ 한국경영자총협회 | 701 |
| 10 | 한국IPTV방송협회 ↔ 한국방송협회 | 672 |
| 11 | 교육부 ↔ 한국대학교육협의회 | 667 |
| 12 | 대한상공회의소 ↔ 한국경제인협회 | 642 |
| 13 | 한국글로벌의약산업협회 ↔ 한국제약바이오협회 | 642 |
| 14 | 대한의사협회 ↔ 보건복지부 | 641 |
| 15 | 한국게임산업협회 ↔ 한국모바일게임협회 | 637 |

### 4.2 보험·금융 클러스터 (스티어링 예시: 생보↔손보↔보험연수원↔보험연구원↔보험개발원↔금융감독원/금융위원회)

| 단체 A ↔ 단체 B | 동시출현 기사 |
|---|---:|
| 생명보험협회 ↔ 손해보험협회 | 954 |
| 금융감독원 ↔ 전국은행연합회 | 460 |
| 금융감독원 ↔ 여신금융협회 | 402 |
| 금융감독원 ↔ 금융위원회 | 398 |
| 생명보험협회 ↔ 전국은행연합회 | 390 |
| 금융감독원 ↔ 생명보험협회 | 346 |
| 손해보험협회 ↔ 전국은행연합회 | 319 |
| 금융감독원 ↔ 손해보험협회 | 311 |
| 여신금융협회 ↔ 전국은행연합회 | 300 |
| 생명보험협회 ↔ 여신금융협회 | 277 |
| 금융위원회 ↔ 손해보험협회 | 243 |
| 금융위원회 ↔ 생명보험협회 | 239 |
| 금융위원회 ↔ 여신금융협회 | 229 |
| 손해보험협회 ↔ 여신금융협회 | 223 |
| 금융위원회 ↔ 전국은행연합회 | 211 |
| 보험개발원 ↔ 생명보험협회 | 91 |
| 보험개발원 ↔ 손해보험협회 | 83 |
| 보험연수원 ↔ 생명보험협회 | 80 |
| 보험연수원 ↔ 손해보험협회 | 55 |
| 생명보험협회 ↔ 한국화재보험협회 | 47 |
| 보험개발원 ↔ 한국화재보험협회 | 44 |
| 손해보험협회 ↔ 한국화재보험협회 | 44 |
| 여신금융협회 ↔ 한국화재보험협회 | 44 |
| 보험연구원 ↔ 생명보험협회 | 42 |
| 보험개발원 ↔ 여신금융협회 | 31 |

→ 프론트 v3.1 그래프에서 `가중치 상위 쌍`으로 근접 클러스터를 묶을 수 있도록 `org-org-proximity.jsonl`(가중치=동시출현 기사 수, 대표 URL 2건)로 제공.

## 5. 파일 · 스키마

| 파일 | 내용 |
|---|---|
| `klia-summary.json` | 생명보험협회(#org/25) 전용 요약: meta·counts·top15·paste_crosscheck·rows(410명). 각 row 에 `name, person_id, person_source, article_count, evidence_tier, match_rule, first_pub_date, top_pub_date, top_title, source_url, as_of, in_paste_candidate, paste_mentions` |
| `manifest.json` | meta(설계·한계)·stats(전체 수치)·items(단체별 300행: org, org_id, priority_src, api_calls, items_scanned, matched_articles, persons_matched, pairs_press_verified, latest_pub_date, source_url, as_of) |
| `org-person-news-edges.jsonl` | **단체×인물 엣지 근거 기사** 169,536행 — 필드: `org, org_id, person_name, person_id, query, title, url, pub_date, evidence_tier, match_rule, person_source, pair_article_count` |
| `org-org-proximity.jsonl` | **단체↔단체 근접성** 70,347행(가중치≥2) — 필드: `org_a, org_a_id, org_b, org_b_id, weight, urls[2], pub_dates[2], as_of` |
| `README.md` · `NOTES.md` | 이 문서 · 3줄 요약 |

- `org-person-news-edges.jsonl`: (단체×인물) 쌍마다 **대표 기사 최대 2건**(최신순)만 수록하고, 쌍의 전체 고유 기사 수는 `pair_article_count` 에 둔다(파일 크기 75.8MB → GitHub 100MB 한도 관리; 전체 행 386,650 → 169,536행).
- 정렬: 단체(idx 순: 생명보험협회→bigkinds 계획→top100→orgnet…) → 쌍 기사 수 desc → 인물명.
- 파일 크기: klia-summary.json 0.26MB · manifest.json 0.15MB · edges 75.8MB · proximity 23.1MB.

## 6. 한계 (정직 기재)

1. **네이버 OpenAPI `start<=1000`·`display<=100`** — 쿼리당 최대 1,000건이 상한. 본 배치는 쿼리당 3콜(정확도 200 + 최신 100 = 300건)만 수집 → 큰 단체(예: 대한의사협회 위원장 total 113,117)는 최신·정확도 상위 표본일 뿐 전수 아님.
2. **인물 매칭은 원문 본문이 아니라 title+description 요약 패시지에서만** — 본문 깊은 곳의 인물은 미탐지(재현율 한계). 반대로 3글자 이상 이름은 전체 person 사전(27,648명)을 그대로 쓰므로 동명이인 오탐 가능.
3. `originallink` 없는 항목은 `link`(네이버 뉴스 URL)로 대체 — (이번 응답은 골든 테스트 100/100 originallink 존재). 
4. 2글자 이름은 경계+직함 문맥+공적 사전 보수 필터를 적용했지만 여전히 일반어 오탐 잔존 가능(예: 강원·조원 등 DART 전용 이름은 제외됨).
5. org↔org 근접성은 같은 기사 **title+description**에 두 단체명이 함께 나타난 경우만 셈(본문 동시 언급은 미포착). 명칭 포함·동명 이중 엔트리는 병합 제외했고, 가중치 1인 쌍(63,602쌍)은 파일에서 제외했다.
6. `orgs.json` 동명 이중 엔트리 일부(한국경제인연합회·전문대학교육협의회)는 선택 300 안에 별도 org_idx 로 들어가 있어 `org-person-news-edges.jsonl` 에는 두 이름의 엣지가 따로 존재한다(근접성 파일은 정본으로 병합).
7. 수집 시점 2026-12-27 02:20~03:00 KST — 이후 기사는 미포함. Naver 색인에 남은 오래된 기사(1990년대~)도 포함.
8. 일일 한도 25,000콜 중 총 5,500콜 사용(22.0%) — 호출 실패 0.

## 7. 재현

- 수집기: `tmp/panse_naver_common.py`(단체 선택·사전·매처) · `tmp/naver_collect.py`(SQLite 재개 수집) · `tmp/naver_finalize.py`(산출) · `tmp/naver_write_readme.py`(이 문서)
- 상태: `tmp/naver_news_20261227/state.db` (sqlite) · `orgs_selected.json`
- 비밀값은 vault 명명 비밀(`NAVER_CLIENT_ID`·`NAVER_CLIENT_SECRET`)을 환경변수로만 읽는다 — 어떤 출력·파일·로그에도 기록하지 않음.
