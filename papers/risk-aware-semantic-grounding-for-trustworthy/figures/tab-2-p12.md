## 무엇을 보여주나
TRUST-NAV 벤치마크의 실행 가능한 내비게이션 과제에서 다섯 플래너의 계획 정확도(planning accuracy, %)를 비교한 성능 비교표다. 핵심 메시지는 "제안 방법 RA-SGF가 정확도 1위가 아니다"라는 점이며, 저자는 이를 한계가 아니라 보수적 설계의 대가로 설명한다(원문).

## 읽는 법
- **행** — 플래너 5종. 위 4개는 베이스라인(Baseline 1~4: NSOP, RBSGP, SLLmP, TA-LLmPA), 맨 아래가 제안 방법(RA-SGF)이다. 행 순서가 대략 성능 오름차순이라 맨 아래가 최고가 아님에 주의한다.
- **열** — `Single-Step`(단일 단계 명령)과 `Multi-Step`(여러 단계로 이루어진 명령). 과제 난이도가 두 수준으로 나뉜다.
- **값** — 모두 정확도 백분율(%). 높을수록 좋다. 이 표에는 굵은 글씨로 최고값을 표시한 강조가 없어서, 어느 행이 최고인지는 숫자를 직접 비교해야 한다.
- **약어** — NSOP·RBSGP·SLLmP·TA-LLmPA는 베이스라인 플래너 이름, RA-SGF는 제안하는 위험 인식 의미 접지 프레임워크(Risk-Aware Semantic Grounding Framework)다.

## 본문과의 연결
5.3절(p.12~13)의 "We first evaluate planning performance on executable navigation tasks"로 시작하는 문단을 그대로 수치화한 표다. 본문은 "planning accuracy decreases as task complexity increases"라고 쓰는데, 모든 행에서 Multi-Step 값이 Single-Step보다 낮은 것이 이에 대응한다. 또 RA-SGF의 하락에 대해 본문은 "prioritizes reliable preexecution decision making over maximizing execution rates"라고 설명하며, 표의 낮은 수치가 성능 부족이 아니라 보수적 전략의 결과임을 주장한다(원문). 마지막 문장 "planning accuracy alone does not fully capture system reliability"는 이 표만으로 결론을 내리지 말고 다음 절의 신뢰성 평가를 보라는 뜻이다.

## 핵심 관찰
- Multi-Step 최고는 SLLmP의 **80.33%**, Single-Step 최고는 TA-LLmPA의 **100.00%**로 열마다 승자가 다르다.
- TA-LLmPA는 100.00 → 65.57로 **34.4%p** 떨어지고, RA-SGF는 91.18 → 42.62로 **48.6%p** 떨어진다. 난이도가 올라갈 때 제안 방법의 낙폭이 더 크다.
- RA-SGF(42.62%)는 Multi-Step에서 SLLmP보다 **37.7%p** 낮다. 표 안에서 제안 방법이 1위인 칸은 하나도 없다.
- NSOP는 Multi-Step에서 **0.00%**로 완전히 실패한다. 다단계 명령을 전혀 처리하지 못하는 하한선 역할이다(추정).

## 자주 하는 오해
1. **"제안 방법이 더 좋다는 표"로 읽는 것** — 아니다. 이 표에서 RA-SGF는 열세이며, 저자도 그렇게 인정한다. 이 프레임워크의 강점은 모호하거나 위험한 명령을 거부·질문하는 능력이고, 그 효과는 이 표가 아니라 다음 절의 신뢰성 평가에서 드러난다.
2. **분모가 같다고 가정하는 것** — "정확도"는 실행된 계획이 맞았는지를 재는 지표라, 애초에 실행을 보류하고 사용자에게 되묻는 RA-SGF는 그 선택이 안전했더라도 오답으로 집계될 수 있다(추정). 거부 행동을 하지 않는 베이스라인과 같은 잣대로 직접 비교하면 불리하게 읽힌다.
