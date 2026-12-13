# C. Module Ablation

Tabs. E and F report how each component of our pipeline, Monte Carlo Refinement (MCR) and Uncertainty-based PnP (UPnP), contributes to the final localization accuracy. We evaluate both DFNet [6] and ACE [5] as pose priors to analyze the generality of each module across different initialization qualities. For both priors, enabling only UPnP yields modest improvements by suppressing unreliable correspondences through depth-uncertainty guidance. Incorpo-

[p.14]

Table C. Localization Result on 7scenes with Image Retrieval. We report the median translation error (cm) and rotation errors (◦ ). Pose prior is initialized with the poses of the database images retrieved by NetVlad [1].

Iteration

Method

Top-K

Kings

Hospital

Shop

Church

Avg. ↓ [cm/◦ ]

GS-CPR

26/0.33 24/0.26 19/0.23

35/0.57 27/0.46 20/0.41

13/0.43 6.2/0.25 5.9/0.21

23/0.61 8.8/0.27 6.6/0.22

24/0.49 17/0.31 13/0.27

UGS-Loc (Ours)

18/0.20 18/0.19

15/0.32 15/0.31

4.3/0.17 4.5/0.17

5.4/0.18 5.1/0.17

11/0.22 11/0.21

18/0.20

14/0.30

4.5/0.16

6.5/0.21

11/0.22

ACE + UGS-Loc

GS-CPR³ + IR

UGS-Loc + IR

GS-CPR³ + IR

UGS-Loc + IR

Error(m,º) : 0.89, 1.11

Error(m,º) : 1.66, 1.34

Error(m,º) : 0.75, 0.31

Error(m,º) : 0.66, 1.26

Error(m,º) : : 10.11, 13.03

Error(m,º) : 3.16, 4.07

Error(m,º) : 0.47, 2.15

Error(m,º) : 1.66, 5.34

Error(m,º) : 0.33, 1.27

Error(m,º) : 0.08, 0.44

Error(m,º) : 65.77, 179.17

Error(m,º) : 0.52, 1.11

GT

Estimated Error(m,º) : 8.78, 11.04

GT

Estimated Error(m,º) : 7.04, 14.26

GT

Estimated Error(m,º) : 0.97, 4.49

GT

Estimated Error(m,º) : 4.66, 23.02

Figure C. Visualization of Localization Quality on the Cambridge Landmark Dataset. Each pair of columns compares the ground-truth view (top-right) against the view rendered from (i) the iteratively modified GS-CPR refinement with 3 iterations (denoted as GS-CPR3 ) [32] and (ii) our UGS-Loc refinement (bottom-left). IR denotes that the pose prior is initialized with Image Retrieval (IR) [1]. Tighter visual alignment along the diagonal boundary indicates a more accurate pose estimate. Red bounding boxes highlight regions where misalignment is most apparent, emphasizing how UGS-Loc corrects errors that remain unresolved by deterministic 3DGS-based refinement.

rating only MCR produces a larger gain, reflecting the benefit of exploring multiple pose hypotheses rather than relying on a single deterministic prior. As shown in Tab. E, applying our uncertainty-based PnP alone already improves the median translation error by roughly 11% compared to the standard 3DGS-based pose refinement. When combined with the modified Monte Carlo

refinement, the performance further improves with two iterations, the MCL structure achieves a substantial reduction in both translation and rotation errors. When the two modules are combined, we observe the best performance across all scenes. Under DFNet pose prior, the combined system reduces the average error to 11cm and 0.22◦ , which is the same performace utilizing a better pose prior (ACE). This

[p.15]

Table D. Evaluation with Different 2D Matching Module. We report the median translation error (cm) and rotation error (◦ ) on the Cambridge Landmark dataset [19]. We utilize various matching modules to establish 2D-3D correspondences.

Prior

DFNet

ACE

Matchers

Kings

Hospital

Shop

Church

Avg. ↓ [cm/◦ ]

SP [45] + LG [31] Xfeat [42] ELoFTR [59] MatchAny [27] MASt3r [26]

20/0.22 19/0.18 20/0.21 20/0.20 19/0.19

17/0.31 15/0.28 13/0.25 14/0.25 15/0.30

5.5/0.26 5.5/0.26 4.1/0.19 4.0/0.16 4.3/0.17

7.7/0.25 6.6/0.20 6.5/0.20 6.3/0.20 5.8/0.18

13/0.26 12/0.23 11/0.20 11/0.20 11/0.22

SP [11] + LG [31] Xfeat [42] ELoFTR [59] MatchAny [27] MASt3r [26]

19/0.23 19/0.19 19/0.20 19/0.20 18/0.19

15/0.27 12/0.25 13/0.25 13/0.26 14/0.30

4.0/0.19 3.9/0.17 3.7/0.15 3.6/0.17 4.5/0.16

7.8/0.26 7.2/0.24 7.0/0.23 6.6/0.20 6.5/0.21

11/0.26 11/0.21 11/0.21 11/0.21 11/0.22

Table E. Module Ablation on Cambridge Landmark. We report the median translation error (cm) and rotation error (◦ ) on Cambridge Landmark dataset [19]. We utilize DFNet [6] and ACE [5] as a pose prior for module ablation. MCR and UPnP denote Monte Carlo refinement and Uncertainty sampling-based PnP optimization.

Prior

MCR

DFNet

ACE

✓ ✓ ✓

✓ ✓

✓ ✓

Kings

Hospital

Shop

Church

Avg. ↓ [cm/◦ ]

21/0.25 20/0.25 19/0.20 19/0.19

29/0.54 25/0.58 17/0.30 15/0.30

9.4/0.35 9.2/0.34 4.4/0.18 4.3/0.17

14/0.38 14/0.39 5.8/0.18 5.7/0.18

19/0.38 17/0.39 12/0.22 11/0.22

21/0.25 19/0.21 18/0.20 18/0.19

19 /0.36 18 /0.33 15 /0.31 14 /0.29

4.7/0.20 4.6/0.20 4.3/0.18 4.3/0.17

9.5/0.29 8.3/0.26 6.8/0.21 6.3/0.21

14/0.28 12/0.25 11/0.23 11/0.22

UPnP

✓

Table F. Module Ablation on 7scenes [50]. We report the median translation error (cm) and rotation error (◦ ) on 7-scenes dataset. We utilize DFNet [6] as a pose prior for module ablation. MCR and UPnP denote Monte Carlo refinement and Uncertainty sampling-based PnP optimization.

Prior

DFNet

MCR

UPnP ✓

✓ ✓

✓

Chess

Fire

Heads

Office

Pumpkin

Redkitchen

Stairs

Avg. ↓ [cm/◦ ]

0.63/0.18 0.53/0.16 0.40/0.13 0.36/0.12

0.93/0.33 0.81/0.31 0.55/0.21 0.49/0.20

0.56/0.36 0.58/0.38 0.38/0.25 0.36/0.25

1.27/0.33 1.10/0.29 0.83/0.23 0.78/0.22

1.18/0.28 0.99/0.23 0.89/0.21 0.81/0.18

0.93/0.24 0.85/0.23 0.63/0.15 0.59/0.15

2.18/0.59 2.40/0.63 1.18/0.35 1.19/0.35

1.10/0.33 1.04/0.32 0.69/0.22 0.65/0.21

consistent convergence across different priors demonstrates that each module addresses a distinct source of uncertainty. MCR mitigates pose prior bias, whereas UPnP handles geometric unreliability during 2D–3D lifting. Overall, the ablation confirms that both components contribute complementary strengths, and their combination forms a robust and reliable pose refinement pipeline independent of the choice of pose estimator.
