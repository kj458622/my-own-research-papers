## 무엇을 보여주나
MomentBA 전체 흐름을 세 칸으로 나눈 구조도(overview diagram)다. 추적 네트워크가 만든 유사도 응답(similarity response)에서 공간 모멘트(spatial moment)로 비등방 공분산(anisotropic covariance)을 계산한다. 이 공분산은 번들 조정(Bundle Adjustment, BA)의 가중치로 쓰이고, 기하 오차의 그래디언트는 다시 추적 네트워크로 돌아간다.

## 읽는 법
- **(a) 회색 칸, 희소 특징 추적(Sparse Feature Tracking)**: 이미지 $I_a$에서 검출기(Detector)가 키포인트를 뽑는다. 추적기(Matcher)는 이미지 $I_b$에서 짝을 찾아 대응점 $\{p_i^a \leftrightarrow p_i^b\}_{i=1}^N$을 만든다. 맨 아래의 초록 점과 주황 점을 잇는 점선이 이 대응이다.
- **(b) 초록 칸, 공분산 계산**: 위에서 아래로가 아니라 왼쪽에서 오른쪽으로 읽는다.
  1. 서술자(descriptor) $D_A$와 $D_B$를 비교해 응답 맵 $C_i$를 만든다.
  2. 가우시안 창을 곱한 softmax로 확률 분포 $P_i$를 얻는다. 열지도의 빨간 점이 최대 응답 위치다.
  3. 1차·2차 모멘트로 $\mu_i$와 $\Sigma_i^{(m)}$을 구한다.
  4. 결과는 격자 위에 기울어진 파란 타원으로 그린 2×2 공분산이다.
- **(c) 파란 칸, 공분산 학습**: 공분산 집합 $\{\Sigma_i\}$로 BA를 푼다. 그 결과로 기하 오차 $\mathcal{L}(\mathbf{T}^*,\mathbf{P}^*)$를 계산하고, 암묵적 미분(Implicit Differentiation, IFT)과 연쇄법칙 $\frac{\partial\mathcal{L}}{\partial C_i}=\frac{\partial\mathcal{L}}{\partial\Sigma_i}\frac{\partial\Sigma_i}{\partial P_i}\frac{\partial P_i}{\partial C_i}$을 거쳐 추적 네트워크를 갱신한다.
- **범례**: 파란 실선 화살표는 순전파(Forward Pass) 계산이고, 회색 파선은 3D 점이 카메라에 비치는 관측(재투영, reprojection)이다. 왼쪽 아래 "Update"에서 (a)로 돌아가는 화살표가 학습 고리를 이룬다.

## 본문과의 연결
- (a)는 III장(p.3–4)과 대응한다. 본문은 "As illustrated in Fig. 2, the front-end consists of a feature detector"라고 쓰고, 이 부분이 자기 기여가 아니라고 밝힌다 (원문).
- (b)는 IV-A절(p.4)과 대응한다. 그림 속 수식은 식 (4) softmax 정규화와 식 (5) 2차 모멘트 $\Sigma_i=\sum P_i(\mathbf{x}-\mu_i)(\mathbf{x}-\mu_i)^T$를 그대로 옮긴 것이다.
- (c)는 IV장 도입부(p.4)의 "geometric optimization further refines the covariance through implicit differentiation"과 대응한다.

## 핵심 관찰
- 공분산을 예측하는 별도 네트워크가 그림 어디에도 없다. 공분산은 $C_i$에서 해석적으로 계산된다. 이것이 본문이 말하는 "without relying on an auxiliary covariance prediction network"다 (원문).
- 학습되는 대상은 공분산이 아니라 추적 네트워크다. 그래디언트가 $\Sigma_i \to P_i \to C_i$를 거쳐 들어간다.
- (b) 오른쪽 아래의 식 $\Sigma_i = J_i\Sigma_i^{(m)}J_i^T+\Sigma_{\text{base}}$(야코비안 $J_i$로 투영)는 여기 제공된 IV-A절 원문에는 나오지 않는다. 뒤 절에서 다룰 것으로 보인다 (추정).

## 자주 하는 오해
- (a)의 검출기·추적기를 MomentBA의 새 기여로 보기 쉽다. 본문은 이것을 기존 구성 요소 [26]라고 명시한다.
- (b)의 타원은 응답 맵의 2차 모멘트다. 대응점의 "위치 오차 자체"로 읽으면 안 된다. 본문은 응답 모양이 위치 불확실성을 "반영한다"고만 말한다.
