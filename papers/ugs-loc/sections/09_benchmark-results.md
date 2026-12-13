# 4.1 Benchmark Results

7-scenes [15, 50]. As shown in Tab. 1, we present the median translation and rotation errors for each scene. Our proposed method, UGS-Loc, achieves approximately 40% improvement from the prior poses estimated from ACE [5], DFNet [6], and merapo [8] in terms of both median translation and rotation errors. Furthermore, when compared to

Table 3. Localization Results on 12Scenes dataset. We present the average percentage of frames whose estimated poses satisfy the [2cm, 2◦ ] and [5cm, 5◦ ] thresholds, along with the median translation and rotation errors (cm/◦ ) across the 12Scenes. Methods

Avg. Err ↓ [cm/◦ ] Avg. ↑ [5cm, 5◦ ] Avg. ↑ [2cm, 2◦ ]

Marepo DSAC* ACE GLACE Marepo + GS-CPR Marepo + UGS-Loc ACE + GS-CPR ACE + UGS-Loc

2.1/1.04 0.5/0.25 0.7/0.26 0.7/0.25 0.7/0.28 0.5/0.21 0.5/0.21 0.4/0.18

99.8 98.9 99.4

50.4 96.7 97.2 97.5 90.9 95.3 98.7 99.1

Table 4. Localization Results on Cambridge Landmark dataset. We report the median translation errors (cm) and rotation errors (◦ ). The best results are in bold and second-best results are indicated with an underline.

APR

Shop

Church

Avg. ↓ [cm/◦ ]

Methods

Kings

Hospital

PoseNet [19] MS-Transformer [48] LENS [39] DFNet [6] RAP [28]

93/2.73 85/1.45 33/0.5 73/2.37 58/0.87

224/7.88 147/6.62 237/5.94 175/2.43 88/3.20 166/4.12 44/0.9 27/1.6 53/1.6 200/2.98 67/2.21 137/4.02 81/1.20 33/1.64 60/1.83

175/5.79 129/2.80 39/1.15 119/2.90 58/1.39

ACE [5] GLACE [58]

29/0.38 20/0.32

31/0.61 20/0.41

5/0.3 5/0.22

19/0.6 9/0.3

21/0.47 14/0.32

FQN-MN [14] 28/0.4 54/0.8 13/0.6 CrossFire [40] 47/0.7 43/0.7 20/1.2 DFNet + NeFeS30 [7] 37/0.64 98/1.61 17/0.60 DFNet + NeFeS50 [7] 37/0.54 52/0.88 15/0.53 HR-APR [33] 36/0.58 53/0.89 13/0.51 NRP MCLoc [56] 31/0.42 39/0.73 12/0.45 RAPref [28] 18/0.38 22/0.42 8/0.39 DFNet + GS-CPR [32] 23/0.32 42/0.74 10/0.36 ACE + GS-CPR [32] 20/0.29 21/0.40 5/0.24 DFNet + Ours 18.7/0.19 14.5/0.29 3.9/0.15 ACE + Ours 17.8/0.18 13.8/0.30 4.2/0.16

58/2 39/1.4 42/1.38 37/1.14 38/1.16 26/0.8 16/0.47 27/0.62 13/0.40 5.5/0.17 6.3/0.20

38/1 37/1 49/1.06 35/0.77 35/0.78 27/0.6 16/0.42 26/0.51 15/0.33 10.7/0.20 10.5/0.21

SCR

GS-CPR [32], a purely deterministic radiance field–based pose refinement framework, our method shows an additional improvement about 20% for three initial pose estimators [5, 6, 8], despite employing a similar refinement procedure. Also, we demonstrate average accuracy of a 2cm, 2◦ and 5cm, 5◦ psoe error threshold in Tab. 2. In Tab. 2, we additionally include the results of GS-CPR2 , which applies the refinement structure of GS-CPR in an iterative manner for a fair comparison. GS-CPR2 performs relocalization iteratively by using the refined pose as the new initial pose. Our proposed UGS-Loc demonstrates higher accuracy than the original non-iterative refinement structure and also outperforms the iterative GS-CPR2 by 10% under the 2cm, 2◦ threshold. This improvement stems not from iterative refinement but from effectively addressing the limitations of the deterministic framework through our proposed probabilistic formulation. 12-scenes [57]. As shown in Tab. 3, we report the quantitative localization performance using Merapo [8] and ACE [5] as pose priors. Given the strong baseline accuracy of SCRbased methods [3, 58] on the [5cm, 5◦ ] threshold, we focus on the strict threshold [2cm, 2◦ ], where our approach

[p.8]

Table 5. Evaluating the Number of Particles for Refinement. We report the median translation and rotation errors (cm/◦ ) on the Cambridge Landmarks dataset across different particle counts used in the Monte Carlo Refinement. PP and NP denote pose prior and the number of particles

Table 6. Evaluation with Different 2D Matching Module. We compare our probabilistic refinement framework using sparse feature matchers (SuperPoint (SP) [11] + LightGlue (LG) [31]) and dense correspondence model (MASt3r [26]). Prior

PP

NP

DFNet

ACE

Kings

Hospital

Shop

Church

Avg. ↓ [cm/◦ ]

18.7/0.20 16.24/0.36 5.5/0.20 6.6/0.20 19.1/0.19 15.1/0.29 4.6/0.19 6.0/0.18 18.7/0.19 14.50.29 3.9/0.15 5.5/0.17 18.2/0.20 13.8/0.27 4.2/0.16 5.1/0.16

11.8/0.24 11.2/0.21 10.7/0.20 10.3/0.20

17.8/0.21 18.8/0.19 17.8/0.18 17.0/0.18

10.9/0.51 10.7/0.21 10.5/0.21 9.6/0.20

14.8/0.30 14.3/0.28 13.8/0.30 11.9/0.28

4.0/0.18 3.7/0.16 4.2/0.16 3.4/0.15

6.9/0.23 6.8/0.21 6.3/0.20 6.1/0.19

achieves the highest accuracy of 99.1%. Moreover, our method attains the lowest median translation and rotation errors across all scenes, outperforming the conventional refinement pipeline GS-CPR by delivering more precise and stable localization results. Cambridge Landmark [19]. As shown in Tab. 4, we evaluate localization performance using DFNet [6] and ACE [5] as pose priors. UGS-Loc reduces the median translation error of the baseline GS-CPR [32] by approximately 30%, demonstrating strong refinement capability. Notably, our framework converges reliably within only two iterations, consistently achieving high accuracy regardless of the quality of the initial pose prior. Although DFNet’s localization performance is significantly weaker than ACE, often differing by five times, our refinement module delivers similarly accurate results for both priors. This illustrates the ability of UGS-Loc to mitigate the uncertainty introduced by suboptimal pose priors. Remarkably, even in challenging cases such as the Shop scene, UGS-Loc with DFNet prior surpasses the refinement results obtained using ACE, further validating the robustness of our approach to prior noise.

Matchers

Baseline DFNet DFNet ACE ACE

SP + LG MASt3r SP + LG MASt3r

Kings

Hospital

23/0.32

42/0.74

20/0.22 19/0.19 19/0.23 18/0.20

17/0.31 15/0.32 15/0.27 14 /0.30

Church

Avg. ↓ [cm/◦ ]

10/0.36

27/0.62

26/0.51

5.5/0.26 4.3/0.17 4.0/0.19 4.5/0.16

7.7/0.25 5.8/0.18 7.8/0.26 6.5/0.21

13/0.26 11/0.22 11/0.26 11/0.22

Shop

Figure 6. Comparison with Iteration-wise Pose Refinement. We visualize median translation and rotation errors over iterations on Church scene of the Cambridge Landmarks, comparing our UGSLoc with the iterative refinement strategy adopted in GS-CPR [32].

Carlo Refinement. As shown in Tab. 5, we vary the number of particles from 2 to 16 while keeping the number of refinement iterations as 2. We observe that increasing the number of particles consistently improves both translation and rotation accuracy across all scenes. In particular, the performance gain is most pronounced when increasing the particle count. This suggests that using multiple pose hypotheses helps better capture the uncertainty of the pose prior and avoids convergence to suboptimal local minima.
