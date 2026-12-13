# 3.3 Fisher Information Guided Pose Refinement

Fisher Information Approximation. To identify geometric uncertainty from 3DGS into pose refinement, we extend the Fisher Information–based depth uncertainty to an anchor-based Gaussian Splatting representation [35] inspired by FisherRF [18]. Let the overall 3DGS model parameters be expressed as \theta = (\phi ,\, g), \qquad g = D(\phi ),

(3)

where ϕ denotes the anchor parameters and g the Gaussian attributes generated from decoder D. Following [18], the Fisher Information can be approximated under standard regularity conditions [47] as the expected negative Hessian of the log-likelihood: \mathcal {I}(x,\theta ) =-\,\mathbb {E}\!\left [\nabla ^2_{\theta } \log p(\mathbf {y}\mid \mathbf {x},\theta )\right ] = \mathrm {H}''[y|x,\theta ],

(4)

where x denotes the rendering pose. The Hessian matrix H′′ is computed from the Jacobian of the rendered outputs with respect to θ, which can be efficiently obtained via a single backward pass for a given view. In practice, we apply a Laplace approximation [10, 36] that replaces the full Hessian with its diagonal elements and a small regularization term: \mathrm {H}''[y|x,\theta ] \simeq \mathrm {diag}\big ( (\nabla _{\theta } f)^{\!\top } (\nabla _{\theta } f)\big ) + \lambda I.

(5)

Aggregating Depth Uncertainty. To quantify the geometric uncertainty, we aggregate Fisher Information I(xi , θ) from the given training views xi ∈ X in a global PNviews ′′ matrix G, defined as G = i=1 H [y|xi , θ]. Then, the uncertainty U of the estimated view xq is computed using the 3DGS rendering formulation, where each Gaussian’s geometric uncertainty is weighted by its depth contribution along the ray. By normalizing over the total number

(6)

Here, di and Gn represent the depth of gaussian i and the submatrix of G corresponding to the ith Gaussian point seen from the rendering view. Pose Estimation via Geometric Uncertainty. To incorporate the Fisher-based geometric uncertainty G into the pose optimization procedure, the 2D-3D correspondences C = {(qi , Xi )} from Eq. (1) are associated with a specific geometric uncertainty U (ri ). This U (ri ) quantifies the local geometric reliability of the reconstructed point Xi . Unlike the simple RANSAC-Sampler, which relies on uniform sampling, our framework introduces a probabilistic bias from uncertainty fields. We construct sampling weights si for each correspondence C based on this geometric reliability: s_i = e^{-\beta \, \bar {U}(r_i)} + \epsilon , (7) where Ū ∈ [0, 1] denotes the normalized uncertainty with all the uncertainty values of the matched pixels. This formulation biases the sampling stage towards geometrically reliable correspondences by assigning higher weights si . At each refinement iteration, the minimal 2D-3D subset Sk ⊂ C is sampled according to the probabilistic weights si . The estimated pose Tk is then calculated using the EPnP algorithm [25] iteratively. This iterative process ensures that each newly generated hypothesis is inherently guided toward stable geometric anchors, as illustrated in Fig. 4. Furthermore, we extend this bias to the consensus evaluation. The final pose TP refined is selected by maximizing the weighted consensus si .
