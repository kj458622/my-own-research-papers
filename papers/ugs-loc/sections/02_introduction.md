# 1 Introduction

Visual localization aims to estimate the 6-DoF camera pose of a query image within a known scene and plays a key role in AR/VR, autonomous driving, and robotics. A main factor governing the performance of localization methods is how the scene is represented. Traditional structure-based pipelines rely on sparse 3D point clouds reconstructed via Structure-from-Motion [44, 46]. Local features extracted from the query image are matched to reference images or 3D points [11, 41, 45], and the resulting correspondences * Corresponding authors.

: Initial Pose : Hypothesis Pose : Refined Pose

Figure 1. UGS-Loc. Our proposed framework refines camera pose by incorporating pose prior uncertainty via Monte Carlo sampling and geometric uncertainty via Uncertainty fields, achieving robust localization without retraining.

are used to estimate the camera pose through PnP algorithms [12, 13, 25]. Scene Coordinate Regression (SCR) approaches [3–5] extend this paradigm by predicting dense scene coordinates, and Absolute Pose Regression (APR) methods [6, 8, 19, 28, 48] learn to map images directly to poses. These approaches illustrate how advances in map representation, from sparse geometric maps to implicitly learned coordinate or pose models, continue to shape the design of localization systems. Recently, neural scene representations such as NeRF [38] and 3DGS [20] emerged as a new type of scene representation, and they triggered the development of new pose-refinement methods. These methods can be summarized as render-and-compare. They first render a synthetic view from an initial pose obtained by retrieval [1, 24], APR, or SCR, and then align this view to the query image using photometric loss [30, 53, 64] or feature distances [7, 33, 56]. More recent methods [17, 28, 32] extend this idea: they find dense 2D–2D correspondences [26, 52] between the query and the rendered view,

[p.2]

(a) Previous 3DGS-based pose refinement methods Query image

Bad Correspondence

(a) Our 3DGS-based pose refinement

Rendered image

Correspondence Found !

Query image

3D Gaussian Splatting

Pose Estimator

Pose Estimator

Rendered Depth

Geometric Uncertainty

High

Where to Focus !

Bad Pose Prior

Bad Geometry

Uncertainty Fields Fisher Information

3D Gaussian Splatting

Rendered Depth

Bad pose prior

Rendered image

Perturb Importance Sampling

Low

Figure 2. Comparison between Previous 3DGS-based Pose Refinement and Our Proposed UGS-Loc. (a) Existing pipelines refine a single deterministic pose prior using rendered depth, which makes them vulnerable to inaccurate priors and geometric errors—leading to bad correspondences and unstable refinement. (b) Our method instead applies Monte Carlo pose sampling and geometric uncertainty from Fisher Information to guide correspondences and focus refinement on reliable regions, achieving robust pose estimation even under poor pose priors and uncertain geometry.

lift these matches into 3D using rendered depth, and solve the pose with PnP-RANSAC. This correspondence-driven version of render-and-compare now leads pose refinement and achieves state-of-the-art relocalization accuracy in rendering-based pose refinement. However, when the pose refinement methods are applied to 3DGS, we believe that the existing pose refinement methods overlook some points and may degrade some performance.

rectly from the Gaussian parameters via Fisher Information [18] and integrate this signal into the PnP-RANSAC process, guiding correspondence sampling toward geometrically trustworthy regions. By jointly modeling pose and geometric uncertainties inherent to 3DGS, UGS-Loc achieves robust, training-free localization that remains stable and consistent across challenging scene conditions.

3D Gaussian Splatting models geometry with explicit elliptical primitives, but the primitives are just approximate and the depth they render is not uniformly reliable. Regions reconstructed from sparse training views [61] or contaminated by dynamic objects [21] often exhibit noticeable artifacts, leading to spatial variations in geometric accuracy. Despite these spatial variations, current refinement methods treat all rendered depths as equally trustworthy when lifting 2D–2D correspondences into 3D. As a result, they ignore the fact that reconstruction fidelity can vary significantly across different parts of the scene.
