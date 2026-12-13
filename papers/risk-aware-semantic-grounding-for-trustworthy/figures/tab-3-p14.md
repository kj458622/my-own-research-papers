## 무엇을 보여주나
TRUST-NAV 벤치마크의 5개 범주에서 5개 플래너(planner)의 **의사결정 정확도(Decision Accuracy, %)**를 비교하는 표다. "계획을 잘 세우는가"가 아니라 "실행할지·되물을지·거절할지를 올바르게 고르는가"를 재며, 제안 방법 RA-SGF가 전체 1등은 아니지만 모호성·의미 충돌 두 범주에서 최고라는 것이 핵심 메시지다.

## 읽는 법
- **행**: 플래너 5개. Baseline 1~4(NSOP, RBSGP, SLLmP, TA-LLmPA)와 맨 아래 `Proposed Method: RA-SGF`(제안 방법).
- **열**: 왼쪽 4개는 범주별 점수 — Single Step(단일 단계), Multi Step(다단계), Ambiguous(모호한 지시), Hallucination(실재하지 않는 대상 언급), Semantic Conflict(의미 충돌). 맨 오른쪽 Overall은 전체 종합.
- **굵은 글씨**: 각 열의 최고값. 한 행이 아니라 열 단위로 흩어져 있다는 점이 중요하다 — Single Step은 TA-LLmPA(100.00), Ambiguous와 Semantic Conflict는 RA-SGF, Hallucination은 TA-LLmPA, Overall은 SLLmP.
- **단위**: 모두 백분율(%). Multi Step에 100.00이 있으므로 상한에 닿은 값도 있다.
- 본문 약어: DA(의사결정 정확도), ADR(모호성 탐지율) = Ambiguous 열, HRR(환각 거절율) = Hallucination 열, SCR(의미 충돌 거절율) = Semantic Conflict 열.

## 본문과의 연결
5.4절(p.14)의 네 단락이 이 표의 네 열을 하나씩 해설한다. 본문은 "Table 3 reports decision accuracy across all TRUST-NAV categories"로 표를 불러온 뒤, Overall 1위가 제안 방법이 아님을 먼저 인정한다 — "SLLmP obtains the highest overall decision accuracy (84.95%)". 이어 RA-SGF의 설계 의도를 "prioritizes safe pre-execution decisions over maximizing overall execution rates"라고 설명하며, 표에서 굵게 표시된 두 칸(Ambiguous 87.80, Semantic Conflict 96.67)을 논문의 주 가설 근거로 삼는다.

## 핵심 관찰
- **Ambiguous**: RA-SGF 87.80 > SLLmP 78.05(+9.75%p) > TA-LLmPA 58.54(+29.26%p). NSOP와 RBSGP는 0.00 — 모호한 지시를 단 한 번도 모호하다고 판정하지 못했다.
- **Semantic Conflict**: RA-SGF 96.67로, SLLmP·TA-LLmPA 공동 86.67 대비 +10.00%p.
- **Hallucination**: RA-SGF 82.50으로 TA-LLmPA 92.50에 10%p 뒤지지만 SLLmP 67.50보다는 15%p 높다 (원문).
- **Overall 역전**: RA-SGF 83.98 vs SLLmP 84.95로 0.97%p 차. 이 격차는 Single Step(91.18 vs 97.06)과 Multi Step(72.13 vs 93.44, −21.31%p)에서 왔다. 즉 Overall 열세의 거의 전부가 Multi Step 때문이다 (추정).

## 자주 하는 오해
1. **"Overall이 낮으니 제안 방법이 졌다"** — Overall은 5개 범주의 종합일 뿐, 어떤 가중치인지 표에 없다. 범주별 문항 수가 다르면 Overall 해석도 달라진다. 저자도 전체 최고를 목표로 하지 않았다고 명시한다 (원문).
2. **"Multi Step 72.13은 길 찾기를 못한다는 뜻"** — 이 표는 계획 정확도(planning accuracy)가 아니라 의사결정 정확도다. 본문이 "Unlike planning accuracy ... decision accuracy evaluates whether the system selects the appropriate high-level action"이라고 구분한다. 안전 쪽으로 기울어 실행 가능한 지시에도 되묻거나 거절했을 가능성이 있다 (추정).
3. **"Ambiguous 0.00은 측정 실패"** — NSOP·RBSGP는 애초에 "되묻기/거절"이라는 행동 자체를 갖추지 못해 늘 실행을 택한 결과로 보인다 (추정).
