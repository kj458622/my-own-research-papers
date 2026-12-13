## 무엇을 보여주나
7Scenes 실내 데이터셋의 7개 장면에서 각 방법의 위치 추정(localization) 정확도를 모은 **비교표**입니다. 표의 핵심은 UGS-Loc("+ Ours")을 어떤 초기 자세 추정기 뒤에 붙여도 평균 오차가 가장 낮다는 점입니다.

## 읽는 법
- **행**: 방법을 세 부류로 묶었습니다.
  - APR = 절대 자세 회귀(Absolute Pose Regression)
  - SCR = 장면 좌표 회귀(Scene Coordinate Regression)
  - NRP = 신경 렌더링 기반 후처리 보정(Neural Rendering-based Post-refinement)
  - "DFNet + Ours"는 DFNet이 낸 초기 자세(pose prior)를 UGS-Loc이 보정했다는 뜻입니다.
- **열**: 장면 7개(Chess~Stairs)와 평균(Avg.)입니다. 각 칸은 `이동 오차(cm)/회전 오차(°)`의 **중앙값(median)**입니다. ↓ 표시는 값이 낮을수록 좋다는 뜻입니다.
- **굵은 글씨**는 1위, **밑줄**은 2위입니다. 이동 오차와 회전 오차에 따로 표시합니다.

## 본문과의 연결
- 4장 도입부(p.6)에서 "Sec. 4.1 reports localization accuracy across both indoor and outdoor benchmarks"라고 예고한 실내 결과가 이 표입니다.
- 행의 세 부류는 Baselines 단락(p.7)의 분류 그대로입니다. 본문은 이를 "absolute pose regression (APR)", "scene coordinate regression (SCR)", "neural rendering-based post-refinement (NRP)"라고 부릅니다.
- 이 결과는 정해진 설정에서 나왔습니다(원문).
  - 반복 $N=2$, 입자 $m=8$
  - 매칭 모듈은 MASt3r를 "without finetuning"으로 사용

## 핵심 관찰
- **평균 1위**: ACE + Ours가 0.64cm/0.21°로 가장 낮습니다. Marepo + Ours(0.65/0.21)와 DFNet + Ours(0.66/0.21)가 바로 뒤를 잇습니다.
- **같은 초기값에서 GS-CPR와 비교**:
  - DFNet 계열: 1.1/0.34 → 0.66/0.21
  - ACE 계열: 0.8/0.25 → 0.64/0.21
- **DFNet 단독 대비**: 6/1.93에서 0.66/0.21로 오차가 크게 줄었습니다.
- **가장 가까운 경쟁자**: STDLoc(0.76/0.24)입니다.
- **가장 어려운 장면**: Stairs입니다. 모든 방법의 오차가 가장 큰 장면이며, 여기서도 ACE + Ours가 1.11/0.33으로 1위입니다.
- (추정) 세 가지 초기 자세 추정기의 원래 성능 차이는 큽니다(DFNet 6cm 대 ACE 1.1cm). 그런데 보정 후에는 0.64~0.66cm로 거의 같아집니다. 초기값 품질에 덜 민감하다는 신호로 읽힙니다.

## 자주 하는 오해
- **평균 오차로 읽는 실수**: 표의 값은 중앙값입니다. 실패 사례가 얼마나 있는지는 이 표로 알 수 없고, 비율은 Table 2의 recall(재현율)을 봐야 합니다.
- **부류가 다른 방법끼리 단순 비교하는 실수**: "+ Ours"는 다른 방법의 출력을 받아 고치는 후처리 단계입니다. APR·SCR 단독 결과와 그대로 견줄 수 없고, 같은 초기값을 쓰는 NRP 행과 비교해야 공정합니다. 또 일부 행(PoseNet 등)은 정수 cm로만 보고되어 있어 정밀도가 다릅니다.
