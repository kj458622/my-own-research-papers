# A. Leveraging Image Retrieval Prior

Pose refinement in 3D Gaussian Splatting relies heavily on the quality of the initial pose prior, since the refinement module only adjusts the pose locally around this estimate. Consequently, the choice of pose estimator providing the prior, typically an image retrieval system, APR, or SCR, plays a crucial role in determining the overall localization performance. Among these options, image retrieval offers a unique advantage: unlike APR or SCR, it does not require any per-scene training. When combined with a 3DGS scene representation, this enables a purely geometry-driven localization pipeline that performs relocalization without additional learning. As illustrated in Fig. A, conventional 3DGS-based refinement pipelines use the pose of the Top-1 retrieved database (DB) image as the pose prior. While this approach is simple and efficient, it inherently assumes that the retrieved Top-1 image is spatially close to the query. In practice, this assumption frequently breaks down. Even if the retrieved DB image is visually similar to the query, it may still be captured from a different viewpoint, for example, the opposite side of the same building. Fig. B demonstrates such a failure case in the Cambridge Landmarks Church scene. The Top-1 retrieved image exhibits high visual similarity, yet its pose lies on the opposite side of the church, leading to a large spatial discrepancy. Refining such an incorrect prior remains challenging, regardless of the rendering quality or scene detail available in the 3DGS model. Our proposed UGS-Loc addresses this limitation by integrating retrieval results into the Monte Carlo refinement framework. Instead of relying on a single deterministic prior, we use the poses of the Top-K retrieved DB images as initial hypotheses (particles). Each hypothesis is assigned an importance weight derived from matching confidence and geometric uncertainty, allowing the system to down-weight misleading candidates and preserve only the reliable ones through resampling. As shown in Fig. B, al-

Single Deterministic Pose

Previous 3DGS-Pose Refinement

Query image

UGS-Loc

(a)

Image Retrieval

In the supplementary material, we show • integrating retrieval-based pose initialization into our method; • a comparison using various matching methods; • an ablation study analyzing each module in our pipeline; • a runtime discussion; • an additional implementation detail.

Top-1 Image

Refined Pose

Hypothesis Poses

Figure A. Leveraging Image Retrieval into UGS-Loc. Illustration comparing deterministic 3DGS-based pose refinement and our UGS-Loc when using image retrieval as a pose prior. (a) Prior methods rely solely on the Top-1 retrieved image to obtain a single deterministic pose hypothesis, which is then refined through a 3DGS-based pipeline, making them vulnerable to incorrect or ambiguous retrieval results. (b) Our UGS-Loc instead leverages Top-K retrieved images to generate multiple pose hypotheses, followed by importance weighting and refinement. This enables the localization to suppress misleading hypotheses and converge reliably toward the true camera pose.

though most initial particles lie on the incorrect side of the building, UGS-Loc samples the poses on the correct region by leveraging importance weighting, which leverage the confidence from the matching module and uncertainty of matching points. This demonstrates the robustness of our retrieval-integrated sampling scheme and highlights its advantage over traditional deterministic pose refinement. We evaluate the effectiveness of integrating image retrieval priors into our UGS-Loc framework, as shown in Tabs. A and C. We utilize NetVlad [1] as a image retrieval model. For a fair comparison, we also include an iterative extension of the standard 3DGS-based pose refinement pipeline, in which the refined pose is repeatedly fed back as the new initialization. This allows us to directly compare UGS-Loc against both the conventional single-step refinement and its iterative variant. Tab. C reports the localization results on the large-scale

[p.13]

Table A. Localization Result on 7scenes with Image Retrieval. We report the median translation error (cm) and rotation errors (◦ ). Pose prior is initialized with the poses of the database images retrieved by NetVlad [1]. Iteration

Method

Top-K

Chess

Fire

Heads

Office

Pumpkin

Redkitchen

Stairs

Avg. ↓ [cm/◦ ]

GS-CPR

1.66/0.43 0.56/0.16

2.38/0.61 0.80/0.28

1.34/0.67 0.48/0.32

3.33/0.65 1.18/0.31

2.16/0.45 1.13/0.25

2.56/0.54 0.77/0.19

4.51/1.10 2.24/0.66

2.56/0.64 1.03/0.31

UGS-Loc (Ours)

0.40/0.13

0.54/0.21

0.40/0.27

0.88/0.23

0.85/0.19

0.64/0.16

1.80/0.50

0.79/0.24

Table B. Average Recall on 7-Scenes with Image Retrieval. We report the recall rate within the [2cm, 2◦ ] and [5cm, 5◦ ] error thresholds across the 7Scenes. Iteration

Method

Top-K

Acc ↑ [2cm, 2◦ ]

Acc ↑ [5cm, 5◦ ]

GS-CPR

43.0 79.9

76.6 94.4

UGS-Loc

88.9

97.2

83.3

97.1

ACE

Cambridge Landmarks dataset. Remarkably, when combined with image retrieval, our UGS-Loc achieves performance comparable to the performance of ACE [5], a Scene Coordinate Regression method that relies on perscene training. Furthermore, compared to using only the Top-1 retrieved image as a deterministic pose prior, UGSLoc reduces the median translation error by 17%, despite operating under the same retrieval assumptions and without any additional learning. Although the retrieval-based experiment involves one additional refinement iteration compared to the standard setting, the improvement remains noteworthy. This demonstrates that UGS-Loc effectively mitigates the uncertainty introduced by imperfect retrieval priors and consistently converges toward accurate poses. The evaluation on the 7Scenes dataset, presented in Tab. A, further confirms this trend. UGS-Loc robustly handles pose priors obtained from retrieval, outperforming both the original 3DGS-based refinement and its iterative variant across all scenes.
