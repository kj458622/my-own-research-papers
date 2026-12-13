## 무엇을 보여주나
좌우 두 패널로 된 **비교 구조도**입니다. 왼쪽은 기존 3DGS 기반 자세 정제(pose refinement) 방법이고, 오른쪽은 제안 방법 UGS-Loc입니다. 핵심 메시지는 이렇습니다. 기존 방법은 하나의 나쁜 사전 자세(pose prior)와 부정확한 기하에 그대로 끌려간다. UGS-Loc은 자세 샘플링과 기하 불확실도(geometric uncertainty)로 이 두 가지 실패 원인을 각각 막는다.

## 읽는 법
- **왼쪽 (a)**: Query image → Pose Estimator → *Bad pose prior* → 3D Gaussian Splatting → Rendered Image / Rendered Depth 순서로 흐릅니다. 빨간 글씨 두 곳이 실패 지점입니다. *Bad Correspondence*는 질의 영상과 렌더 영상 사이의 매칭 실패이고, *Bad Geometry*는 렌더 깊이의 오류입니다.
- **오른쪽**: 흐름은 같지만 두 단계가 더 들어갑니다.
  - ① *Perturb → Importance Sampling*: 사전 자세 하나를 흔들어 여러 가설 자세(hypothesis pose)로 만듭니다. 그림의 여러 카메라 아이콘이 이 가설들입니다.
  - ② *Uncertainty Fields (Fisher Information) → Geometric Uncertainty* 히트맵: 색 막대는 위가 High, 아래가 Low입니다.
- 노란 화살표와 박스(*Where to Focus!*)는 불확실도 지도가 렌더 깊이에서 믿을 만한 영역을 골라 준다는 뜻입니다. 초록 글씨 *Correspondence Found!*는 대응점 찾기가 성공했다는 표시입니다.

## 본문과의 연결
- 1장(p.2): 기존 방법은 "treat all rendered depths as equally trustworthy"라고 지적합니다. 왼쪽의 *Bad Geometry*가 이 문제에 해당합니다.
- 3.1절(p.3–4): 결과가 "highly sensitive to the initial pose prior"라고 말합니다. 그래서 Monte Carlo Localization으로 "sampling multiple pose hypotheses"를 한다고 설명하는데, 이것이 오른쪽의 Perturb/Importance Sampling입니다.
- 3.1절의 "uncertainty-guided point sampling strategy"는 노란 *Where to Focus* 박스와 대응합니다.

## 핵심 관찰
- 두 파이프라인은 Pose Estimator, 3DGS, 렌더링이라는 뼈대가 같습니다. 다른 점은 **자세 다중화**와 **불확실도 경로** 두 가지뿐입니다. 그래서 재학습 없이(training-free) 붙일 수 있는 구조로 보입니다 (추정).
- 불확실도는 Gaussian 파라미터에서 Fisher Information으로 직접 계산합니다 (원문, 1장).
- 이 그림은 개념도이고 수치는 없습니다. 실제 효과는 Figure 3의 오차–불확실도 분포와 실험 표에서 확인해야 합니다.

## 자주 하는 오해
- 이미지에서는 오른쪽 패널도 "(a)"로 찍혀 있습니다. 캡션 기준으로는 **(b)**가 맞습니다 (원본 표기 오류로 보임).
- 히트맵의 밝은(High) 영역을 "중요한 영역"으로 읽기 쉽습니다. 실제로는 **불확실도가 높아 피해야 할 영역**이고, 집중할 곳은 불확실도가 낮은 영역입니다 (추정, 3.1절 취지에 근거).
