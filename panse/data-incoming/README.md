# panse/data-incoming/ — 판세 주기 갱신 투하실

주기적으로 바뀌는 판세 데이터의 **검수 대기실**입니다.
① 뉴스·의안·입장(안코 현행 유지)을 뺀 ② 의원·연구단체/당 위원회·TF·모임 인선, ③ 협회·보도자료·세미나 공동주최, ④ 공정위 심결·결산 시정요구·배출권 같은 공공데이터를 이 폴더에 올린다.

## 넣는 법

1. 최신 master에서 브랜치를 만든다: `git checkout -b anmyu/<topic>-YYYYMMDD origin/master`
2. 폴더 하나에 파일을 **추가만** 한다: `panse/data-incoming/<topic>-YYYYMMDD/`
   - `lawmaker-groups-YYYYMMDD.json` — `panse/data/lawmaker-groups.json` 과 같은 스키마(`meta`·`groups`·`memberships`)
   - `seminar-lobby-YYYYMMDD.json` · `org-news-YYYYMMDD.json` — 같은 스키마의 신규분
   - `ftc-decisions-YYYYMMDD.csv` · `settlement-fix-YYYYMMDD.csv` · `emission-quota-YYYYMMDD.csv` — 표준 CSV (`source_url`·`as_of` 칸 필수)
   - `changes-YYYYMMDD.json` — 기존 행의 변경(인선 교체·정당 변경·해체) 제안. 번들에 있는 기존 행은 고치지 말고 여기에 적는다.
   - 같은 폴더 `NOTES.md` — 3줄: 무엇이 몇 행인지 · 제외 사유 · 확인한 출처 목록
3. 검증: `python3 panse/data-incoming/validate_incoming.py panse/data-incoming/<topic>-YYYYMMDD` → `PASS`(exit 0)
4. PR: `gh pr create -R dinoanko/demos-landing --base master --title "panse: <topic> 주기 갱신 YYYY-MM-DD"` — 본문에 체크리스트를 붙인다.

**PR 본문 체크리스트**
```
- [ ] 층: ② 의원·연구단체 / ③ 세미나·보도자료 / ④ 공공데이터  ( )
- [ ] 기준일 as_of: YYYY-MM-DD · 빈칸 0 · missing_urls=0
- [ ] PII 0 (전화·이메일·주민번호·계좌·자택·생년월일) · 비공개·유출·정보공개청구 0 · 추정 0
- [ ] 스키마 필드명·순서 불변, enum 일치
- [ ] 기존 행 수정·삭제 0 (추가만; 변경은 changes-YYYYMMDD.json에 분리)
- [ ] validate_incoming.py PASS (출력 1줄 붙임)
- [ ] 안코 전담 경로(assets/·index.html·meta/quad 등) 변경 0
- [ ] 신규: groups N · memberships N / seminars N · contacts N / rows N
- [ ] 제외·미확인 사유: …
- [ ] 중복 대조: 기존 번들 키와 0건 겹침
```

## 손대면 안 되는 곳 (안코 전담 보호 경로)

- `panse/assets/**` (network.js · style.css · app.js · brief.js · quad.js · merge.js …)
- `panse/index.html` (`PANSE_V` · `?v=` 캐시버스터)
- 그 밖의 `panse/data/*.json` (meta·quad·news·bills·stances·graph 등 안코 파이프라인·swarm 산출)
- 이 폴더의 `validate_incoming.py` · `README.md`
- **허용 목록에 없는 파일은 전부 보호 경로.**

## 검증기가 보는 것

- JSON/CSV 파싱 · 종류별 스키마(자동 판별) · enum(category·role·evidence_grade·party) · `(gid, name, role)` 중복 0
- `source_url` http(s) 100% · `as_of`/날짜 `YYYY-MM-DD`(또는 `YYYY-MM`) · 빈칸 0
- `meta.counts`·`stats.rows` = 실측 · PII(이메일·전화·주민번호) 0 · 금지 문자열(비밀키·private 경로) 0

## 주기

| 층 | 주기 (KST) |
|---|---|
| ② 의원·연구단체/당 위원회·TF·모임 | 화·금 09:30 + 인선 즉시 |
| ③ 협회·보도자료·세미나 공동주최 | 월·수·금 10:00 |
| ④ 공정위 심결 / 결산 시정요구·배출권 | 매월 1일 10:00 / 분기 첫 영업일 10:00 |

*(전체 협약서 v1 — 2026-12-26: Slack `#panse-ops` 최상위 · 로컬 `panse/work-orders/2026-12-26-anmyu-periodic-update-protocol.md`)*
