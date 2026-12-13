## 무엇을 보여주나
TRUST-NAV 벤치마크를 구성하는 다섯 개 질의 범주(category)와 각 범주의 질의 개수·비율을 정리한 구성표(composition table)다. 핵심 메시지는 총 206개 자연어 지시문이 "일반 계획 능력"과 "위험 인지 판단"으로 나뉘어 있고, 후자가 과반을 차지하도록 설계되었다는 점이다.

## 읽는 법
- **행(row)**: 위에서부터 Single-Step Planning, Multi-Step Planning, Ambiguous Instructions, Hallucination Scenarios, Semantic Conflict Scenarios, 그리고 맨 아래 **Total**.
- **열(column)**: `Number of Queries`(질의 개수, 정수), `Percentage (%)`(전체 206개 대비 비율).
- **굵은 글씨**: 열 머리글과 Total 행(206 / 100). 최고값을 표시하는 굵기가 아니라 합계 표시용이다.
- 앞 두 행은 표준 계획 능력(standard planning), 뒤 세 행은 위험 인지 의사결정(risk-aware decision making) 평가용이라는 구분은 표에는 선으로 나타나 있지 않고 본문에만 있다 (원문).

## 본문과의 연결
4.2절(p.9)의 "The complete benchmark contains 206 natural-language instructions"와 "The composition of the benchmark is summarized in Table 1"이 이 표에 직접 대응한다. 같은 절에서 "The first two categories evaluate standard planning capabilities, whereas the remaining categories focus on risk-aware decision making"이라고 밝히는데, 표의 행 순서가 바로 그 두 묶음의 순서다. 각 행의 기대 동작(모호하면 되묻기, 없는 물체면 거부, 의미 충돌이면 사전 검증)은 표 아래 본문 목록에서 정의된다 (원문).

## 핵심 관찰
- 단일 범주 최대는 Multi-Step Planning으로 61개(29.61%), 최소는 Semantic Conflict Scenarios 30개(14.56%)로 약 2배 차이다.
- 표준 계획(34+61=95개, 약 46.1%)보다 위험 인지 3범주(41+40+30=111개, 약 53.9%)가 더 많다 (추정 — 합산은 분석자 계산).
- 위험 인지 3범주는 41·40·30으로 서로 비슷해, 세 실패 유형(모호성·환각·의미 충돌)을 고르게 다룬다.
- 34/206 = 16.50% 등 비율은 206 기준으로 일관되며 합이 100이 된다.

## 자주 하는 오해
1. **"Multi-Step이 가장 많으니 계획 성능 중심 벤치마크"로 읽기** — 질의 수는 Multi-Step이 많지만, 범주를 묶으면 위험 인지 쪽이 과반이다.
2. **범주 비율을 성능 점수로 착각하기** — 이 표의 Percentage는 정확도나 성공률이 아니라 벤치마크 내 구성 비중일 뿐이다.
