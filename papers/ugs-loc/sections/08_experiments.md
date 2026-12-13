# 4 Experiments

In this section, we present the localization performance and analysis of our proposed pose refinement pipeline. Sec. 4.1 reports localization accuracy across both indoor and outdoor benchmarks. Sec. 4.2 provides a detailed ablation study, examining the key components of our framework, including the comparison against simple iterative refinement, the influence of particle count, and the impact of different matching modules. Datasets. We evaluate our method on three widely used visual localization benchmarks: 7Scenes [50], 12Scenes [57], and Cambridge Landmarks [19]. The 7Scenes dataset [50] consists of seven indoor environments, from offices to living rooms, with spatial volumes ranging

[p.6]

DFNet

DFNet + GS-CPR

DFNet + Ours

GT

DFNet

DFNet + GS-CPR

DFNet + Ours

Error(cm,º) : 26.41, 3.82

Error(cm,º) : 2.77, 0.45

Error(cm,º) : 7.99, 3.01

Error(cm,º) : 1.43, 0.49

GT

Estimated Error(cm,º) : 33.02, 8.67

Estimated Error(cm,º) : 2.41, 0.77

Error(cm,º) : 0.55, 0.08

GT

Error(cm,º) : 132.15, 20.07

GT

Estimated Error(cm,º) : 10.48, 7.09

Estimated Error(cm,º) : 4.91, 1.51

Error(cm,º) : 0.88, 0.29

Error(cm,º) : 55.01, 13.91

Figure 5. Visualization of Localization Quality on the 7-Scenes dataset. Each triplet of images compares the ground-truth view (top-left) with the view rendered from (i) the input pose prior, (ii) the baseline GS-CPR refinement, and (iii) our UGS-Loc refinement (bottom-right). A closer alignment along the diagonal boundary indicates better pose accuracy.

Chess

Fire

Heads

Office

Pumpkin Redkitchen

Stairs

Avg. ↓ [cm/◦ ]

APR

PoseNet [19] DFNet [6] Marepo [8] RAP [28]

10/4.02 3/1.12 1.9/0.83 1/0.84

27/10.0 6/2.30 2.3/0.92 6/3.44

18/13.0 4/2.29 2.1/1.24 4/5.48

17/5.97 6/1.54 2.9/0.93 5/1.92

19/4.67 7/1.92 2.5/0.88 4/1.71

22/5.91 7/1.74 2.9/0.98 7/2.11

35/10.5 12/2.63 5.9/1.48 9/2.10

21/7.74 6/1.93 2.9/1.04 5/2.51

DSAC* [4] ACE [5] GLACE [58]

0.5/0.17 0.5/0.18 0.6/0.18

0.8/0.28 0.8/0.33 0.9/0.34

0.5/0.34 0.5/0.33 0.6/0.34

1.2/0.34 1.0/0.29 1.1/0.29

1.2/0.28 1.0/0.22 0.9/0.23

0.7/0.21 0.8/0.2 0.8/0.20

2.7/0.78 2.9/0.81 3.2/0.93

1.1/0.34 1.1/0.34 1.2/0.36

FQN-MN [14] CrossFire [40] pNeRFLoc [66] DFNet + NeFeS50 [7] NeRFMatch [68] MCLoc [56] DFNet + GS-CPR [32] Marepo + GS-CPR [32] ACE + GS-CPR [32] STDLoc [17] DFNet + Ours Marepo + Ours ACE + Ours

4.1/1.31 1/0.4 2/0.8 2/0.57 0.9/0.3 2/0.8 0.7/0.20 0.6/0.18 0.5/0.15 0.46/0.15 0.36/0.16 0.37/0.12 0.37/0.12

10.5/2.97 5/1.9 2/0.88 2/0.74 1.1/0.4 3/1.4 0.9/0.32 0.7/0.28 0.6/0.25 0.57/0.24 0.48/0.20 0.48/0.20 0.47/0.20

9.2/2.45 3/2.3 1/0.83 2/1.28 1.5/1.0 3/1.3 0.6/0.36 0.5/0.32 0.4/0.28 0.45/0.26 0.37/0.25 0.36/0.26 0.36/0.25

3.6/2.36 5/1.6 3/1.05 2/0.56 3.0/0.8 4/1.3 1.2/0.32 1.1/0.29 0.9/0.26 0.86/0.24 0.77/0.21 0.78/0.22 0.77/0.22

4.6/1.76 3/0.8 6/1.51 2/0.55 2.2/0.6 5/1.6 1.3/0.31 1.0/0.26 1.0/ 0.23 0.93/0.21 0.81/0.18 0.81/0.18 0.79/0.18

16.1/4.42 2/0.8 5/1.54 2/0.57 1.0/0.3 6/1.6 0.9/0.25 0.8/0.21 0.7/0.17 0.63/0.19 0.59/0.15 0.59/0.15 0.58/0.15

139.5/34.67 12/1.9 32/5.73 5/1.28 10.1/1.7 6/2.0 2.2/0.61 1.5/0.44 1.4/0.42 1.42/0.41 1.21/0.35 1.13/0.34 1.11/0.33

28/7.3 4.4/1.38 7.3/1.76 2.4/0.79 2.8/0.7 4.1/1.43 1.1/0.34 0.9/0.28 0.8/0.25 0.76/0.24 0.66/0.21 0.65//0.21 0.64/0.21

NRP

Methods

SCR

Table 1. Localization Results on 7Scenes dataset. We report the median translation errors (cm) and rotation errors (◦ ). The best and second-best results are in bold and underline.

from approximately 1 m³ to 18 m³. The 12Scenes [57] dataset extends this setting to larger indoor environments (14 m³ – 79 m³), providing more complex scene layouts and viewpoint diversity. The Cambridge Landmarks [19] dataset contains four large-scale outdoor scenes with spatial extents from 875 m² to 5600 m², capturing various urban landmarks under significant illumination and viewpoint changes. Implementation Details. In Monte Carlo Refinement, although lightweight matching [11, 31, 45] modules are employed, increasing the number of iterations N or particles m leads to a substantial rise in inference time, due to the

repeated matching and pose–optimization steps. Therefore, we maintain the entire pose refinement process to N = 2 with m = 8 particles throughout all experiments. To further improve efficiency, the pose refinement and weighting of each particle are processed in parallel using multiprocessing as [56]. For the benchmark experiments, we use MASt3r [26] as the matching module without finetuning, while additional studies on alternative matching modules are presented in Sec. 4.2 and supplementary material. For the perturbation noise of Monte Carlo Refinement, the first iteration samples translation and rotation perturbations from a uniform distribution with ranges of 10cm and 0.01◦ , respectively. while subsequent iterations use 1 cm trans-

[p.7]

Table 2. Average Recall on 7-Scenes. We report the recall rate within the [2cm, 2◦ ] and [5cm, 5◦ ] error thresholds across the 7Scenes. Datasets

7scenes

Methods

Avg. Acc ↑ [5cm, 5◦ ] Avg. Acc ↑ [2cm, 2◦ ]

DFNet DFNet + GS-CPR DFNet + GS-CPR2 DFNet + UGS-Loc

43.1 94.2 98.4 99.7

8.4 76.5 86.1 95.1

ACE ACE + GS-CPR ACE + GS-CPR2 ACE + UGS-Loc

97.1

83.3 93.1 93.1 95.6

lation and 0.01◦ rotation noise. To derive the Fisher Information I(θ) on Scaffold-GS parameters [35], only the anchor feature and the local Gaussian offset is explored as the parameters θ. All experiments are conducted on an NVIDIA RTX A5000 GPU. Following GS-CPR [32], we train the Scaffold-GS [35] model for 30k iterations and adopt the exposure adaptation strategy. With our standard localization configuration (m = 8), rendering all particle views requires 190ms, and the batchified MASt3r inference takes 492ms. The uncertainty-guided PnP optimization with MASt3r matcher, executed in a multi-processing setting, adds 377ms. Overall, the end-to-end inference time is 1.1s per iteration. The total runtime can be adjusted by varying the number of particles. Notably, although MCLoc adopts a similar Monte Carlo–based refinement pipeline, its 80 iterations procedure requires around 2.4s per query, while our method remains within a practical runtime range under comparable settings. Baselines. We compare its localization performance with state-of-the-art approaches across three benchmark datasets [19, 29, 50]. The comparison includes absolute pose regression (APR) method [48], including PoseNet [19], DFNet [6], LENS [39], and RAP [28]; scene coordinate regression (SCR) methods such as DSAC* [4], ACE [5], and GLACE [58]; and neural rendering-based post-refinement (NRP) methods [7, 14, 17, 32, 40, 56, 66, 68], which leverage 2D-3D correspondence derived from neural scene representation or refine the initial pose by synthesising a novel view.
