# questioning-attitude-full-20261226
- 22대 첫 1,000행 질의태도 코딩 (분모 전체 6,038,865행: 22대 1,492,743 / 21대 2,074,024 / 20대 2,472,098). 라벨 분포 {'neutral_inquiry': 895, 'data_critique': 12, 'advocacy': 53, 'regulator_pressure': 20, 'mixed_unclear': 19, 'deregulation_push': 1}.
- 제외 없음. 빈칸: bill_or_topic 1,000(국정감사 회의 안건 표기 없음), speaker_party 425(비의원), witness_or_target 28(상대 특정 불가) — missing_reason 칸에 사유 병기.
- 출처: 국회회의록시스템 record.assembly.go.kr 원문(conf_num별 source_url), 보유 parquet turns_t22_v10.1. 방법: 재현 가능 사전 규칙 파이프라인(행별 LLM 아님), 검수 표본 240건 수동 이중 코딩 진행 중.
