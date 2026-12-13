## 무엇을 보여주나
Cambridge Landmarks 실외 데이터셋 4개 장면에서 측정한 측위 오차를 방법별로 비교한 표다. 핵심 메시지는 하나다. UGS-Loc("Ours")은 초기 포즈를 DFNet으로 잡든 ACE로 잡든, 모든 장면에서 평균 오차가 가장 작은 쪽에 든다.

## 읽는 법
- **열**: 장면 Kings·Hospital·Shop·Church와 평균(Avg.)이다. 각 칸은 `위치 오차(cm)/회전 오차(°)`이며 둘 다 중앙값(median)이다. ↓ 표시는 값이 낮을수록 좋다는 뜻이다.
- **행 그룹**: 세 묶음으로 나뉜다.
  - APR(절대 포즈 회귀, Absolute Pose Regression): 이미지에서 포즈를 바로 회귀한다.
  - SCR(장면 좌표 회귀, Scene Coordinate Regression): ACE, GLACE가 여기에 속한다.
  - NRP(신경 렌더링 기반 포즈 정제, Neural Render Pose refinement): 다른 방법이 낸 포즈를 받아 다듬는다.
- **"A + B" 표기**: A가 초기 포즈 사전값(pose prior)을 내고, B가 그 포즈를 정제한다는 뜻이다.
- **굵은 글씨**는 1위, **밑줄**은 2위다.

## 본문과의 연결
4.1절(p.8)의 Cambridge Landmark 문단이 이 표를 근거로 든다.
- "reduces the median translation error of the baseline GS-CPR [32] by approximately 30%" (원문): ACE 사전값 기준 평균 위치 오차는 GS-CPR이 15cm, UGS-Loc이 10.5cm다. 약 30% 감소로, 본문 수치와 맞는다.
- "DFNet's localization performance is significantly weaker than ACE, often differing by five times" (원문): 평균 오차가 DFNet 단독 119cm, ACE 단독 21cm로 약 5.7배 차이다.
- "UGS-Loc with DFNet prior surpasses the refinement results obtained using ACE" (원문, Shop 장면): Shop에서 DFNet+Ours는 3.9/0.15, ACE+Ours는 4.2/0.16이다.

## 핵심 관찰
- 초기 포즈의 품질 차이가 정제 후에는 거의 사라진다. DFNet 119/2.90 → 10.7/0.20, ACE 21/0.47 → 10.5/0.21이다.
- DFNet 사전값을 쓰면 GS-CPR 대비 개선 폭이 더 크다. 평균 위치 오차가 26cm에서 10.7cm로 약 59% 줄어든다. 이 비율은 표의 값으로 직접 계산한 것이다 (추정).
- 회전 오차도 일관되게 줄어든다. Kings에서 ACE+GS-CPR은 0.29°, ACE+Ours는 0.18°다.

## 자주 하는 오해
- "Ours" 행만 소수점 첫째 자리까지 보고되고, 다른 방법은 대부분 정수 cm다. 1cm 안쪽 차이는 반올림 때문에 생겼을 수 있으니 순위를 과하게 해석하지 않는다 (추정).
- APR·SCR 행은 단독 측위 결과이고, NRP 행은 다른 방법의 출력을 정제한 결과다. 두 그룹을 같은 조건의 경쟁 방법으로 비교하면 안 된다.
