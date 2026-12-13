# B. Geometry-induced Learning of Covariances

The covariance derived from the similarity response characterizes the local uncertainty of each correspondence from image appearance alone. However, local matching statistics do not explicitly account for multi-view geometric consistency. To further improve the uncertainty estimation, we incorporate the proposed covariance into bundle adjustment and optimize it under geometric supervision. Consequently, the covariance is no longer determined solely by local similarity distributions, but is continuously refined according to the global reprojection objective. Let X = {T, P} denote the optimization variables consisting of camera poses T and 3D landmarks P. Given the anisotropic covariance Σi associated with the i-th correspondence, its corresponding information matrix is Wi = Σ−1 i .

(8)

The reprojection residual of the i-th observation is defined as ri = ui − π(Tc(i) , Pj(i) ),

(9)

where π(·) denotes the camera projection model, ui is the observed feature location, while c(i) and j(i) indicate the corresponding camera and landmark indices, respectively. Instead of minimizing the conventional isotropic reprojection error, we formulate the geometry-aware bundle adjustment objective using the Mahalanobis distance, E(X , Σ) =

X

 ρ rTi Wi ri ,

(10)

i

where ρ(·) denotes the Huber robust kernel. Compared with isotropic least squares, the proposed objective assigns an individual anisotropic confidence to each correspondence, allowing ambiguous observations to contribute less along poorly constrained directions while preserving strong constraints in reliable directions. The optimal geometric state is obtained by solving X ∗ = arg min E(X , Σ). X

(11)

Since the covariance directly determines the information matrix in Eq. (10), the optimization result is inherently dependent on the estimated uncertainty. Consequently, minimizing the geometric objective provides supervision for covariance estimation, enabling correspondence uncertainty to be learned from multi-view geometric consistency rather than solely from local appearance.
