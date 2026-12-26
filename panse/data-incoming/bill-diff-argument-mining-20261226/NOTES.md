# 의안 4단계 조항 Diff·논리 마이닝 (2026-12-26)

## 산출
- bill-diffs.jsonl.gz: 20,286행 (batch별 {0: 24, 1: 19497, 2: 209, 3: 549, 4: 7})
- bill-arguments.jsonl.gz: 2,456행 (batch별 {0: 4, 1: 2134, 2: 312, 4: 6})
- change_type 분포: {'added': 14350, 'deleted': 3391, 'softened': 2070, 'unchanged': 305, 'delegated_to_decree': 138, 'deferred_grace_period': 32}
- argument_category 분포: {'constitutional_proportionality': 680, 'foreign_benchmark': 608, 'sme_consumer_impact': 474, 'clarity_principle': 277, 'grace_period_phased': 160, 'industry_competitiveness': 149, 'double_regulation': 45, 'ministry_objection': 38, 'delegation_limit': 24, 'other': 1}

## 분모와 완료 구간 (전수 완료 아님)
- Batch0 골든 20건: diff 24행/15법안, argument 4행/3법안. 원안 텍스트 15/20, 검토보고서 텍스트 1/20, 소위 회의록 텍스트 1/20, 수정안/대안 텍스트 18/20.
- Batch1 22대 핵심 8위 분모 3,313건(대안반영폐기 3,000+수정가결 313): 대안 diff 생성 2,830/3,000, 회의록 528/528 텍스트화, argument 2,134행/408의안. 수정가결 313 diff 미생성.
- Batch2 21대 핵심 8위 분모 4,036건: 기재·법사 수정가결 전수+과방 1건=56건 수집, diff 209행, argument 312행. 미완 3,980건.
- Batch3 20대 핵심 8위 분모 3,871건: 대안 매칭 3,163/3,346(94.5%), 정무위 diff 549행/183의안, argument 0행(원문 경로 차단). 미완 7개 위원회 등.
- Batch4 나머지 상임위 20~22대 분모 6,461건: 5건 완료, diff 7행, argument 6행. 미완 6,456건.

## 파싱
- Batch0 시도 10건 성공 5·부분 2·실패 3(성공률 50%, 성공+부분 70%), 이미지 전용 PDF 0건.
- Batch1 회의록 PDF 528/528 다운로드·텍스트화 성공.
- Batch2 문서 56/56 파싱 성공, 실패 0.
- Batch3·4는 본문 문서 파싱 이전 단계(원천 차단)가 병목이라 파싱 성공률 산정 불가. 이미지 PDF 실패 목록: 확인된 건 없음(0건).

## 병목·해석 주의
- 열린국회정보 OpenAPI 281개 서비스에 검토보고서·심사보고서·수정안 본문 서비스 없음(메타데이터+링크만).
- likms.assembly.go.kr·record.assembly.go.kr robots.txt User-agent:* Disallow:/ 실측, 대량 자동수집 하지 않음. 해소책은 국회 공식 문서 API/데이터셋 또는 이용허락 범위 확인.
- Batch1·3 diff는 조문 원문이 아니라 제안이유·주요내용 항목 대조 포함. added 반복·deleted의 조항 이동 가능성, softened 키워드 기본값은 행 단위 표기와 manifest 참조. 발언≠입장, adopted 단정 금지.
- PII 0, source_url·as_of 전 행 보강.
