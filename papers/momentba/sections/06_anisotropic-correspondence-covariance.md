# A. Anisotropic Correspondence Covariance

A. Sparse Feature Detection Given an input image I ∈ RH×W ×3 , the feature detector extracts a sparse set of reliable keypoints P = {pi }N i=1 ,

(1)

The similarity response produced by the tracking network contains richer information than the final correspondence location. Conventional feature matching methods retain only the response maximum as the estimated correspondence while discarding the remaining response distribution. However, the

[p.4]

JOURNAL OF LATEX CLASS FILES, VOL. 14, NO. 8, AUGUST 2021

(a) Sparse Feature Tracking Image I

a

(b) Anisotropic Correspondence Covariance Similarity Response

Probablity Distribution

Anisotropic Covariance

Second-order Moments

Pi (Softmax)

Ci   H W

 i   22

y

Descriptor DA

i

μ i =  Pi (u)u

Ci

Bilinear Interpolation

u

Σ

(m) i

=  Pi (u) ( u − i )( u − μ i )



x

u

Feature Extractor (Detector) Pi (u , v) =

Descriptor DB

i = J i i( m ) J i +  base

exp(Ci (u , v) /  )Gi (u , v) ,  exp(Ci (m, n) /  )Gi (m, n)

(Jacobian J i for projection)

( m , n )i

Image I b

(c) Geometry-induced Learning of Covariances

Feature Tracker (Matcher)

Training Objective (Geometric Error)

Bundle Adjustment

Covariances{ i }

=

...

Implicit Differentiation (IFT) −1   =− )  2 Σi . (  Σi  *

(T , P ) *

*

(e.g.,reprojection error)

Correspondences

X * = T* , P* 

min  ( T, P; )

{ pia  pib }iN=1

Gradient w.r.t. Similarity Response

i

T,P

T: camera poses, P: 3D points

  i Pi = Ci i Pi Ci

Update Feature Tracking Network

Anisotropic Covariance

Feature Correspondence

Camera

Forward Pass (Computation)

3D points

Observation (Reprojection)

Fig. 2: Overview of MomentBA. Similarity responses from the tracking network are used to derive anisotropic covariances via spatial moments, which are incorporated into bundle adjustment for uncertainty-aware optimization and learning.

spatial shape of the similarity response naturally reflects the localization uncertainty of the correspondence. A compact response indicates a well-localized feature with high confidence, whereas elongated or flat responses usually arise from repetitive textures, motion blur, or edge structures, implying anisotropic localization ambiguity. Therefore, instead of learning covariance through an additional prediction network, we derive correspondence uncertainty directly from the spatial statistics of the similarity response. Given the similarity response map Ci (u, v) associated with the i-th correspondence over the local search region Ωi , let µi denote the estimated correspondence location. To suppress distant secondary responses that may arise from repetitive structures, we introduce a Gaussian spatial window centered at µi , ∥x − µi ∥22 Gi (u, v) = exp − 2σw 

 ,

(3)

where x = [u, v]T and σw controls the spatial extent of the local response. The localized response is then normalized into a discrete probability distribution,

Pi (u, v) =

exp(Ci (u, v)/τ )Gi (u, v) P , exp(Ci (m, n)/τ )Gi (m, n)

(4)

(m,n)∈Ωi

where Pτ controls the sharpness of the probability distribution and (u,v)∈Ωi Pi (u, v) = 1. The localization uncertainty is characterized by the secondorder spatial moment around the estimated correspondence, Σi =

X

Pi (u, v)(x − µi )(x − µi )T .

(5)

(u,v)∈Ωi

Expanding Eq. (5) gives σu2 Σi = σuv 

 σuv , σv2

(6)

whose diagonal terms represent the localization variance along the horizontal and vertical directions, while the off-diagonal term describes the correlation between the two axes. Finally, eigenvalue decomposition is applied to the covariance matrix,

[p.5]

JOURNAL OF LATEX CLASS FILES, VOL. 14, NO. 8, AUGUST 2021

Σi = Qi Λi QTi ,

(7)

where Λi = diag(λ1 , λ2 ) contains the principal variances and Qi = [q1 , q2 ] defines the corresponding principal directions. Large eigenvalues indicate high localization uncertainty, while the associated eigenvectors reveal the dominant ambiguity direction. For numerical stability, the eigenvalues are bounded within [λmin , λmax ] before reconstructing the covariance matrix. The resulting covariance provides an analytical and interpretable characterization of anisotropic correspondence uncertainty and is subsequently incorporated into bundle adjustment as a correspondence-specific information matrix for anisotropic residual weighting.
