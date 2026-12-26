# questioning-attitude-full-20261226 (검수 지적 수정 v3)
- 20·21·22대 회의록 전 턴 6,038,865행 질의태도 코딩 완료 (22대 1,492,743 / 21대 2,074,024 / 20대 2,472,098). 분할 parquet 13개 + summary-by-member/committee/party/issue.json(각 합계 6,038,865 대조) + 첫 1,000행 CSV + manifest-v3.json(sha256).
- 검수 수정: utterance_id를 sha256(conf_id|turn_seq|speaker|text_norm)[:12]로 교체 — 구버전 고유 4,817,944/6,038,865(중복 초과 1,220,921) → v3 고유 6,038,865/6,038,865 유일성 100% 실측.
- bill_or_topic 빈칸 2,056,177건을 회의 안건명(title) 매핑으로 전량 보강, 잔여 빈칸 0. 남은 빈칸: speaker_party 2,387,242(비의원), witness_or_target 454,473(상대 특정 불가) — missing_reason 병기.
- 라벨: neutral_inquiry 5,531,176 / regulator_pressure 246,258 / mixed_unclear 133,568 / advocacy 77,748 / data_critique 38,679 / deregulation_push 11,436 (구버전과 동일, 라벨 불변).
- 출처: 국회회의록시스템 record.assembly.go.kr (행별 source_url), 보유 parquet turns_t{20,21,22}_v10.1.
- 방법·오류율: METHODOLOGY.md (사전 규칙 v2, 행별 LLM 아님, 검수 240건 모집단 가중 정확도 약 69.5%).
