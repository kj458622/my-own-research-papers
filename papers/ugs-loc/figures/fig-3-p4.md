## 무엇을 보여주나
산점도(scatter plot) 4개로, 프레임마다 **2D 매칭 신뢰도(matching confidence)·깊이 불확실성(depth uncertainty)**과 **포즈 오차(pose error)** 사이의 관계를 보여 준다. 핵심 메시지는 신뢰도가 높을수록, 불확실성이 낮을수록 오차가 작아진다는 것이다. (원문)

## 읽는 법
- **세로축**: (a)(b)는 Translation Error(cm), (c)(d)는 Rotation Error(deg)다. 캡션에는 "translation error"만 적혀 있지만, 실제 그림의 (c)(d) 세로축은 회전 오차다.
- **가로축**: (a)(c)는 Matched Confidence(0~20)로, 한 프레임의 모든 2D–2D 대응점 신뢰도를 더한 값이다. (b)(d)는 **1/Uncertainty**(약 0.8~2.7)다. 역수라서 **오른쪽으로 갈수록 불확실성이 낮다.**
- **색**: 파랑은 Cambridge의 Kings 장면, 주황은 Hospital 장면이다. 점 하나가 프레임 하나다.
- **초록 직선**: 데이터 전체에 맞춘 선형 추세선이다.

## 본문과의 연결
3.2절(p.4–5)에서 입자(particle)의 중요도 가중치(importance weight)를 정하는 근거로 이 그림을 든다. 원문은 "high matching confidence score $S_m$ and low geometric uncertainty $U_m$ strongly correlate with a reduced pose error"라고 쓴다. 이 관찰을 바탕으로 식 (2)의 가중치 $w^{(m)} \propto \sum S_m(r_i)\cdot(1-U_m(r_i))$를 설계한다. 3.1절에서 사진 측정 오차(photometric error) 대신 이 두 지표를 쓰는 이유도 이 상관관계다.

## 핵심 관찰
- 네 패널 모두 추세선이 오른쪽으로 내려간다. 신뢰도가 높을수록, 1/불확실성이 클수록 오차가 줄어든다.
- 이동 오차는 대부분 1cm 아래에 모여 있다. 이상치(outlier)는 가로축 값이 작은 쪽(신뢰도 약 0~7)에서 최대 3cm 정도까지 나타난다.
- 회전 오차의 이상치(최대 약 3.4°)는 주로 Hospital(주황)에서 나온다. Kings(파랑)는 대부분 1° 아래로 더 촘촘하게 모여 있다. (그림 판독)
- (b)(d)는 (a)(c)보다 점이 더 넓게 퍼져 있어 상관이 약해 보인다. 상관계수 같은 수치는 원문에 없다. (추정)

## 자주 하는 오해
- (b)(d)의 가로축은 불확실성 자체가 아니라 **역수**다. 오른쪽이 "불확실성이 낮은 쪽"이다.
- 추세선은 오른쪽 끝에서 0 아래로 내려가는데, 이는 선형 근사의 한계일 뿐이고 음수 오차를 뜻하지 않는다. 또 이 그림은 **상관관계**만 보여 준다. 두 지표가 오차의 원인이라는 증거는 아니며, 두 장면에서만 확인한 결과다.
