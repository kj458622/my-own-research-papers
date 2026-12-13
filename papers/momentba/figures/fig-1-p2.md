## 무엇을 보여주나
MomentBA 전체 흐름을 한 장에 담은 **개념도(overview figure)**다. 왼쪽은 입력 영상의 대응점과 불확실성 시각화, 가운데는 기하 유도 불확실성(Geometry-induced Uncertainty, GIU)을 번들 조정(Bundle Adjustment, BA)에 넣는 구조, 오른쪽은 어려운 장면에서 추정한 궤적이다. 핵심 메시지는 "매칭 응답의 공간 분포에서 얻은 불확실성이 BA의 가중치가 되고, 그 결과 궤적이 좋아진다"는 것이다. 이미지 해상도가 낮아 작은 패널의 글자와 색 막대 값은 읽기 어렵다.

## 읽는 법
- **왼쪽 위 "Images with correspondences"**: 거리 장면 사진이다. 빨간 상자는 대응점(correspondence) 위치를 표시한다.
- **왼쪽 아래 "uncertainty visualization in image space"**: 장면마다 원본 영상과 열지도 두 장이 놓여 있다. 파랑은 낮은 값, 노랑·빨강은 높은 값으로 보이며, 가장자리(edge)를 따라 길게 늘어난 띠 모양이 보인다(추정: 유사도 응답 또는 불확실성 크기).
- **가운데 위**: 삼각형은 카메라 중심(camera center)이다. 실선은 실제 자세(ground truth), 점선은 MomentBA가 추정한 자세, 회색 점은 3D 점, 빨간 점은 측정된 2D 관측, 점선 연결은 재투영 오차(reprojection error, inlier)다.
- **가운데 아래 상자**: MomentBA = GIU + 미분 가능한 BA(Differentiable BA) + 암묵적 최적화(Implicit optimization). 빨간 화살표 "learn to reduce geometry error"는 기하 오차가 거꾸로 학습 신호로 흐른다는 뜻이다.
- **오른쪽**: 회색 점 지도 위의 초록 선이 추정 궤적이다.

## 본문과의 연결
서론(I절, p.2)의 "we propose MomentBA, a differentiable bundle adjustment framework … as shown in Fig. 1"이 바로 이 그림을 가리킨다. 왼쪽 열지도는 "elongated responses reveal directional uncertainty"(p.1~2), 곧 길쭉한 응답이 방향별 불확실성을 드러낸다는 주장을 눈으로 보여 준다. 가운데의 빨간 화살표는 "geometric consistency to provide supervision for the underlying matching representation"에 대응한다(원문). 기하 일관성이 매칭 표현을 감독한다는 뜻이다.

## 핵심 관찰
- 열지도의 높은 값이 점보다 **선 모양**으로 퍼져 있다. 이것이 이방성(anisotropic) 불확실성을 2차 공간 모멘트(second-order spatial moments)로 잡으려는 동기다(추정).
- 가운데 도식에서는 점선(추정)이 실선(GT)에 가깝게 그려져 있지만, 개념도일 뿐 정량 결과는 아니다.
- 그림에는 **숫자가 없다**. 궤적 오차 같은 수치는 V절 실험에서 확인해야 한다.

## 자주 하는 오해
- 오른쪽 궤적을 다른 방법과 비교한 결과로 읽기 쉽다. 그림에는 비교 대상 궤적이나 GT 궤적이 따로 표시되어 있지 않다. "improved"라는 말은 캡션의 주장이다(원문).
- 열지도를 "별도 네트워크가 예측한 불확실성"으로 오해하기 쉽다. 본문은 공분산을 매칭 분포에서 해석적으로 유도하며 "without introducing additional covariance estimation networks"라고 강조한다.
