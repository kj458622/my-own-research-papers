# C. Implicit Backpropagation for Covariance Learning

Since the optimal solution in Eq. (11) is implicitly defined by the covariance-dependent bundle adjustment objective, gradients cannot be obtained by directly back-propagating through the iterative optimization process. Instead, following the implicit function theorem (IFT), we differentiate the firstorder optimality condition of the optimization problem to compute the gradient of the converged solution with respect to the correspondence covariance. Let the optimization variables be denoted by X = {T, P}, where T and P represent the camera poses and 3D landmarks, respectively. The optimal solution satisfies X ∗ = arg min E(X , Σ), X

(12)

whose first-order optimality condition is ∇X E(X ∗ , Σ) = 0.

(13)

Differentiating Eq. (13) with respect to the correspondence covariance yields ∂X ∗ + ∇2X Σ E = 0, (14) ∂Σ where ∇2X X E denotes the Hessian matrix of the bundle adjustment objective with respect to the optimization variables, and ∇2X Σ E is the mixed second-order derivative. According to the implicit function theorem, ∇2X X E

−1 2 ∂X ∗ = − ∇2X X E ∇X Σ E. (15) ∂Σ Given the training objective L(X ∗ ), the gradient with respect to the correspondence covariance is obtained by −1 2 ∂L ∂L ∂X ∗ ∂L = =− ∇2X X E ∇X Σ E. (16) ∂Σ ∂X ∗ ∂Σ ∂X ∗ Since the proposed anisotropic covariance is analytically computed from the similarity response through the secondorder spatial moment formulation, the covariance gradient in Eq. (16) is further back-propagated through the chain rule as ∂L ∂L ∂Σ ∂P ∂C = , (17) ∂θ ∂Σ ∂P ∂C ∂θ where C denotes the similarity response map, P is the corresponding probability distribution obtained by Eq. (4), and θ represents the parameters of the feature tracking network. Consequently, the feature tracking network is encouraged to generate similarity responses whose induced anisotropic

[p.6]

JOURNAL OF LATEX CLASS FILES, VOL. 14, NO. 8, AUGUST 2021

(1) Anisotropy ratio 1 / 2 （higher → more elongated） (log scale)

Feature types (condition)

(2) Covariance magnitude trace(Σ)(pixel2) （higher → more uncertainty） (log scale)

(3) Similarity entropy H(P) (nat) （higher → more ambiguous）

N=365110 (32.51%)

Normalized density

Corner (low ambiguity)

Plane & Ambiguous (high ambiguity)

Normalized density

N=455624 (40.57%)

Normalized density

Edge (medium ambiguity)

N=302200 (26.91%)

Diagonal reference ( typical 1 / 2  2, trace = 4.5 )

Isotropic reference ( 1 / 2 = 1, trace = 3.0 ) Uniform entropy ( max=ln(N), N:window pixels)

Box: 25%-75% (IQR)

Whisker: 5%-95%

Kernel Density

Fig. 3: Statistics of MomentBA covariance across feature types. Distributions of anisotropy ratio λ1 /λ2 , covariance trace tr(Σ), and similarity entropy H(P ) show increasing geometric ambiguity from corners to edges and repetitive regions.

covariance minimizes the global bundle adjustment objective, establishing a direct connection between local matching ambiguity and multi-view geometric consistency.
