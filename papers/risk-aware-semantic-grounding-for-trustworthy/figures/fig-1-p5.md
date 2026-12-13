## 무엇을 보여주나
제안 프레임워크 RA-SGF(Risk-Aware Semantic Grounding Framework)의 **구조도**다. 자연어 명령 $q$가 들어오면 계획을 세우기 **전에** 먼저 위험을 점수로 매기고, 그 점수로 실행·확인질문·거부 중 하나를 고른 뒤에야 계획을 만든다는 흐름을 왼쪽→오른쪽 세 칸으로 보여준다.

## 읽는 법
- **세 개의 세로 패널** = 세 단계. ① 위험 평가 에이전트(Risk Assessment Agent) → ② 결정 계층(Decision Layer) → ③ 플래너 에이전트(Planner Agent). 하단에 각각 `PRE-EXECUTION RISK SCORING` / `THRESHOLD-BASED GATING` / `MAP-GROUNDED PLANNING` 라벨이 붙어 있다.
- **왼쪽 입력** 회색 상자 `Natural language`, 기호 $q$.
- **①의 파란 상자 4개**: 의미지도 요약(Semantic map summary) 위에 위험 세 종류 — 모호성(Ambiguity) $s_a$, 환각(Hallucination) $s_h$, 의미 충돌(Semantic Conflict) $s_c$. 각각 $\in [0,1]$.
- **②의 맨 위 식**: $R = w_1 s_a + w_2 s_h + w_3 s_c$ (가중 합산). 아래 **색으로 구분된 세 결과** — 초록 ✓ EXECUTE($R < \tau_l$, 저위험), 노랑 ? CLARIFY($\tau_l \le R < \tau_h$ 등, 모호한 지시), 빨강 ✗ REJECT($R > \tau_h$ 또는 $s_c > \delta$, 설명 후 중단).
- **③**: 지도 기반 도구들(`get_objects_by_type`, 거리 계산, 유연한 이름 매칭 `"office desk" → desk_office_1`)을 거쳐 최종 계획 $\pi = [obj_1, obj_2, \dots, obj_k]$.
- **양방향 화살표 $R$**: ①과 ② 사이로 위험 점수가 전달된다는 표시.
- **오른쪽 아래 작은 글씨**: 기호 범례($q$: 자연어, $\tau_l/\tau_h$: 저/고 임계값, $\delta_a, \delta_c$: 모호성·충돌 임계값).

## 본문과의 연결
3절 도입부(p.5)가 이 그림을 직접 가리킨다 — "The overall architecture is illustrated in Fig 1."(원문). 본문은 기존 파이프라인이 모호성과 그라운딩 오류를 "entirely to the planning agent"에 떠넘긴다고 지적하고, 대신 "two dedicated components that act before any navigation plan is generated"를 둔다고 말한다(원문). 그림의 ①②가 바로 그 두 구성요소이고, ③ 앞에 놓인 배치가 "before any plan"을 그림으로 옮긴 것이다. 또 본문의 목표 정의 — 계획 $\pi = [o_1, \dots, o_n]$을 내놓거나 "request clarification / reject the instruction when grounding is insufficiently reliable"(원문) — 이 ②의 세 갈래와 ③의 출력 $\pi$에 1:1로 대응한다.

## 핵심 관찰
- 위험은 **하나의 점수가 아니라 세 축**($s_a$ 모호성, $s_h$ 환각, $s_c$ 충돌)으로 분해된 뒤 가중합 $R$로 모인다. 즉 "왜 멈췄는지"를 축별로 설명할 수 있는 구조다(추정).
- REJECT 조건만 $R > \tau_h$ **또는** $s_c > \delta$의 OR 형태다. 의미 충돌은 총합이 낮아도 단독으로 거부를 트리거한다 — 충돌을 다른 위험보다 무겁게 본다는 설계(추정).
- ③의 도구 목록(타입별 객체 조회 → 공간 추론 → 이름 매칭)은 **의미지도 안에 있는 것만** 참조한다. 환각 차단이 ①뿐 아니라 ③의 도구 설계에도 이중으로 걸려 있다(추정).

## 자주 하는 오해
1. **①→②→③이 반복 루프라고 보는 것.** 양방향 화살표는 점수·결정의 주고받음을 나타낼 뿐, 그림에 재평가 루프(③에서 ①로 돌아가는 경로)는 없다. 위험 평가는 계획 **이전 1회**다.
2. **CLARIFY가 실행의 한 종류라고 보는 것.** CLARIFY와 REJECT에서는 ③이 돌지 않는다. 즉 $\pi$가 나오지 않고 사용자에게 되묻거나("Ambiguous reference") 이유를 설명하고 중단한다("Explain & abort").
3. **임계값 $\tau_l, \tau_h, \delta_a, \delta_c$와 가중치 $w_1, w_2, w_3$의 값이 그림에 있다고 생각하는 것.** 그림은 기호만 제시하고 구체적 수치는 담고 있지 않다 — 값은 본문 뒷부분에서 확인해야 한다.
