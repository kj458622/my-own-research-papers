이미지 하단이 약간 잘려 마지막 행(ACE + UGS-Loc)이 일부만 보이며, 크롭 오른쪽에 Table 3(12Scenes)이 함께 들어 있다. 아래 설명은 왼쪽 Table 2만 다룬다.

## 무엇을 보여주나
7Scenes 데이터셋에서 방법별로 **재현율(recall)**, 즉 오차 기준을 통과한 프레임 비율을 비교한 표다. 초기 자세 추정기(DFNet, ACE) 위에 어떤 후처리 정제(refinement)를 붙였을 때 정확한 프레임이 얼마나 늘어나는지를 보여준다.

## 읽는 법
- **행**: 위 블록은 DFNet 계열, 아래 블록은 ACE 계열이다. 각 블록은 `초기 추정기만 → + GS-CPR → + GS-CPR² → + UGS-Loc(본 논문)` 순서로 놓여 있다.
- **열**: `Avg. Acc ↑ [5cm, 5°]`는 이동 오차 5cm 이내이면서 회전 오차 5° 이내인 프레임의 7개 장면 평균 비율(%)이다. `[2cm, 2°]`는 더 엄격한 기준이다. ↑는 값이 클수록 좋다는 뜻이다.
- **굵은 글씨**: 각 블록의 최고값이다.
- **GS-CPR²**: 위첨자 2는 GS-CPR을 두 번 반복 적용한 설정으로 보인다(추정). 본문에 "comparison against simple iterative refinement"(4절 도입부)를 다룬다는 언급이 있다. 본 방법도 $N=2$회 반복하므로 반복 횟수를 맞춘 비교로 읽을 수 있다(추정).

## 본문과의 연결
4.1절은 "reports localization accuracy across both indoor and outdoor benchmarks"(4절, p.6)라고 예고한다. Table 2는 Table 1의 **중앙값 오차(median error)**를 **임계값 기반 재현율**로 보완하는 표다. 실험 설정은 "N = 2 with m = 8 particles throughout all experiments"(4절, p.7)이다.

## 핵심 관찰
- DFNet [2cm, 2°]: 8.4 → GS-CPR 76.5 → GS-CPR² 86.1 → **UGS-Loc 95.1**. 두 번 반복한 GS-CPR보다 9.0%p 높다.
- DFNet [5cm, 5°]: UGS-Loc이 **99.7**로 GS-CPR²(98.4)보다 1.3%p 높다.
- ACE [5cm, 5°]: 정제 방법 세 가지가 모두 100으로 포화되어 차이가 없다.
- ACE [2cm, 2°]: GS-CPR과 GS-CPR²가 모두 93.1이다. 반복해도 개선이 없고, UGS-Loc만 **95.6**(+2.5%p)으로 올라간다.

## 자주 하는 오해
1. "ACE에서는 차이가 없다"고 단정하기 쉽다. 차이가 없는 것은 느슨한 5cm 기준뿐이고, 엄격한 2cm 기준에서는 차이가 남는다.
2. 이득 폭을 그대로 비교하면 안 된다. 초기 추정이 거친 DFNet에서 개선 폭이 훨씬 크다. 따라서 이 표는 "부정확한 초기값을 얼마나 끌어올리는가"를 보여주는 결과로 읽는 것이 맞다(추정).
