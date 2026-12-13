# 3.1 Overview

Pose Refinement on 3DGS. In this work, we consider the uncertainty in camera pose refinement on 3DGS and propose a probabilistic pose refinement framework, as illustrated in Fig. 2. Pose refinement utilizing Gaussian Splatting [17, 28, 32] typically rely on deterministic pipelines, where the pose estimation module predicts the pose prior Tprior = [Ri , ti ] ∈ SE(3), which is then refined through Gaussian Splatting G. In these pipelines, a rendered image Ir from estimated pose Tprior and query image Iq are then used to extract 2D-2D correspondences Cq,r by leveraging 2D matching modules M like MASt3r [26] and LoFTR [52]. These 2D-2D pixel correspondences Cq,r = {(qi , ri )} are subsequently extended to 2D-3D correspondences C = {(qi , Xi )} using the rendered depth map Dr and the camera intrinsics K: z_i = D_r(\mathbf {r}_i), \quad \mathbf {X}_i = \mathbf {T}_\text {prior} \bigl ( z_i K^{-1} \tilde {\mathbf {r}}_i \bigr ), \label {eq:lift}

(1)

where r̃i = [ui , vi , 1]⊤ , ri = (ui , vi ) denotes the pixel in the rendered image, Finally, the pose prior Tprior is refined using a PnP-RANSAC solver [12, 13, 25] to predict the camera pose Trefined .

[p.4]

(a)

(b)

(c)

(d)

Figure 3. Distributions of Error–Confidence and Error–Uncertainty. We visualize the relationship between translation error and the aggregated matcher confidence (a,c) or aggregated depth uncertainty (b,d) for frames from the Kings (blue) and Hospital (orange) scenes of the Cambridge dataset. For each frame, the x-axis value represents the sum of confidence or uncertainty across all its 2D–2D correspondences. The green trend line illustrates that higher confidence and lower uncertainty consistently correlate with smaller localization errors.

may degrade. As shown in Fig. 2, the refined pose generated from such deterministic refinement is highly sensitive to the initial pose prior from the pose estimator [5, 6, 8]. This issue arises from the reliance on a single deterministic pose estimate. To address this, we utilize modified Monte Carlo Localization [22, 55], which helps resolve such ambiguities and uncertainties by sampling multiple pose hypotheses and refining them probabilistically. Geometric Uncertainty. The 3DGS-based pose refinement pipeline is also dependent on the geometric quality of the 3DGS representation G. In the existing pipeline, pose prior is refined via PnP-RANSAC with the correspondence between 3D coordinate map Xr from Eq. (1). Even if the image synthesis is accurate, incorrect geometry can lead to erroneous 3D point information [16, 18, 63], which negatively impacts the final pose estimate. Building on these insights, we explore depth uncertainty in anchor-based Gaussian Splatting [35]. Through the depth uncertainty estimated across the scene, we propose an uncertainty-guided point sampling strategy for pose refinement. This sampling scheme explicitly exploits geometric reliability to mitigate failure cases caused by erroneous 3D points during PnP optimization process, as detailed in Sec. 3.2.
