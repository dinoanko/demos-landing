# questioning-attitude-full-20261226
- 20·21·22대 회의록 전 턴 6,038,865행 질의태도 코딩 완료 (22대 1,492,743 / 21대 2,074,024 / 20대 2,472,098). 분할 parquet 13개 + summary-full.json(의원·상임위·정당·이슈 분포) + 첫 1,000행 CSV.
- 라벨: neutral_inquiry 5,531,176 / regulator_pressure 246,258 / mixed_unclear 133,568 / advocacy 77,748 / data_critique 38,679 / deregulation_push 11,436.
- 제외 없음. 빈칸: bill_or_topic 2,056,177(안건 표기 없음), speaker_party 2,387,242(비의원), witness_or_target 454,473(상대 특정 불가) — missing_reason 병기.
- 출처: 국회회의록시스템 record.assembly.go.kr (행별 source_url), 보유 parquet turns_t{20,21,22}_v10.1.
- 방법·오류율: METHODOLOGY.md (사전 규칙 v2, 행별 LLM 아님, 검수 240건 모집단 가중 정확도 약 69.5%).
