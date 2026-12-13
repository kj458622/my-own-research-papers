# B. Various Matching Modules

Our UGS-Loc framework refines poses using 2D–3D correspondences obtained by lifting 2D–2D matches through rendered depth. Since correspondence quality directly depends on the underlying 2D matcher, we additionally evaluate UGS-Loc with a broader set of matching modules beyond the main paper, ELoFTR [59], XFeat [42], and MatchAnything [27] , and report the median translation and rotation errors on the Cambridge Landmarks dataset in Tab. D. Across all matchers, UGS-Loc consistently achieves strong pose refinement performance, demonstrating that our method does not rely on any specific matching backbone. While transformer-based dense matchers generally pro-

(a)

(b)

Figure B. Visualization of UGS-Loc with Image Retrieval. We illustrate how integrating image retrieval with our pipeline enables robust pose refinement. In the Cambridge Church scene, the deterministic Top-1 baseline (a) suffers from a failure case where the retrieved image (red box) views the church from the opposite side of the scene, yielding an incorrect pose prior. In contrast, using Top-K retrieved poses (b), UGS-Loc effectively suppresses such erroneous hypotheses and converges to the correct pose, highlighted by blue boxes.

vide higher correspondence coverage, even lightweight or classical matchers yield comparable localization accuracy when combined with UGS-Loc. This robustness highlights that the gains from our framework primarily arise from uncertainty-guided sampling and multi-hypothesis pose refinement, rather than from matcher capacity itself.
