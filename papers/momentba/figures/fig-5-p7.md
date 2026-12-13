그림 파일에는 Fig. 5 말고도 위쪽의 Table II와 오른쪽 본문 단이 함께 잘려 들어가 있다. 궤적 그림은 왼쪽 아래 부분이다. 그림이 작아서 범례의 ATE 수치와 일부 선 이름은 읽을 수 없다.

## 무엇을 보여주나
TartanAir v1 Hard의 한 시퀀스에서 여러 방법이 추정한 궤적을 위에서 내려다본 평면(x–y)에 겹쳐 그린 **궤적 비교 그림**이다. 그림 제목은 "H005 trajectory comparison"으로 보인다(추정). 정답 궤적(Ground Truth, GT)과 각 방법의 궤적이 얼마나 비슷한지를 눈으로 비교하게 해 준다. Table II의 수치 결과를 정성적으로 보완하는 그림이다.

## 읽는 법
- **축·단위**: 가로축은 x [m], 세로축은 y [m]이다. 위에서 본 이동 경로이고 시간축은 없다.
- **선**: 파란 점선이 GT다. 범례의 "GT start"와 "GT end"는 별표로 시작점과 끝점을 표시한다. 나머지 실선이 TartanVO, MAC-VO, ORB, SuperPoint, SuperPoint-DAC, ALIKED와 제안 방법(constant/anisotropic로 추정)이다.
- **끝점 라벨**: 오른쪽 아래 끝에 각 방법의 이름표(SuperPoint, ALIKED, MAC-VO, TartanVO, SuperPoint-DAC 등)가 붙어 있다. 각 궤적이 어디서 끝났는지 알려 준다.
- 범례 괄호 안의 값은 ATE(Absolute Trajectory Error, 절대 궤적 오차)로 보이지만(추정) 해상도가 낮아 숫자는 읽을 수 없다.

## 본문과의 연결
B절(Trajectory Evaluation, p.7)은 "the trajectory comparison on TartanAir are shown in ... Fig. 5"라고 이 그림을 소개한다(원문). 같은 절은 TartanAir v1 Hard에서 제안 방법의 평균 오차가 $t_{rel}=0.1823$, $r_{rel}=0.0308$로 SuperPoint-DAC(0.2442, 0.0385)와 constant 공분산(0.2643, 0.0405)보다 작다고 보고한다(원문). 이 그림은 그 수치 우위를 궤적 모양으로 보여 주려는 것이다.

## 핵심 관찰
- 대부분의 궤적이 GT의 사각형 고리 모양을 대체로 따라가지만, 오른쪽 아래 끝점 부근에서 서로 벌어진다. 이것이 누적 표류(drift)다.
- 보라색 궤적 하나는 왼쪽 위에서 크게 벗어나 고리 안쪽으로 가로지른다. 끝점 라벨의 위치로 보아 SuperPoint 계열로 보인다(추정).
- Table II의 H05 열에서 anisotropic은 $t_{rel}=0.2084$, $r_{rel}=0.0264$로, $r_{rel}$은 가장 작다(굵은 글씨). $t_{rel}$은 MAC-VO(0.1485)가 가장 작다(원문 표).

## 자주 하는 오해
- "이 그림만 보면 제안 방법이 모든 지표에서 이긴다"라고 읽기 쉽다. 그러나 이 시퀀스(H05)의 병진 오차는 MAC-VO가 더 작다. 제안 방법의 우위는 6개 시퀀스의 **평균** 기준이다.
- 그림은 2차원 평면에 투영한 결과라서 높이(z) 방향 오차와 회전 오차는 보이지 않는다. 성능 비교의 근거는 Table II의 RPE 수치다.
