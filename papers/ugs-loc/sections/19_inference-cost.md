# D. Inference Cost

We do not claim that UGS-Loc offers faster inference than deterministic 3DGS-based pose refinement. Because our

framework integrates the conventional 3DGS refinement pipeline with an MCL-inspired multi-hypothesis strategy, additional computation is naturally introduced. However, rather than executing iterative refinement serially as in traditional 3DGS pipelines, UGS-Loc leverages multiprocessing to evaluate multiple pose hypotheses in parallel. This design helps mitigate much of the computational overhead and yields practical efficiency in multi-particle settings. Another important factor influencing inference speed is the choice of the 2D matching module. As discussed in Sec. B, UGSLoc maintains strong localization performance even when paired with lightweight matchers such as XFeat or SP+LG,

[p.16]

GS-CPR² + IR

UGS-Loc + IR

GS-CPR² + IR

UGS-Loc + IR

Error(cm,º) : 2.37, 0.06

Error(cm,º) : 40.43, 76.19

Error(cm,º) : 1.33, 0.52

Error(cm,º) : 1.45, 0.19

Error(cm,º) : 27.62, 6.93

Error(cm,º) : 1.55, 0.27

GT

Estimated Error(cm,º) : 51.38, 11.51

GT

Estimated Error(cm,º) : 51.24, 16.34

Figure D. Visualization of Localization Quality on the 7-Scenes Dataset. Each pair of columns compares the ground-truth view (topright) against the view rendered from (i) the iteratively modified GS-CPR refinement with 2 iterations (denoted as GS-CPR2 ) [32] and (ii) our UGS-Loc refinement (bottom-left). IR denotes that the pose prior is initialized with Image Retrieval (IR) [1].

providing flexibility for balancing speed and accuracy beyond the MASt3r-based configuration. Comparison with GS-CPR. Due to differences in hardware, a direct inference time comparison with GS-CPR [32] requires normalization. According to the original GS-CPR paper, the runtime of each component is as follows: 3.7ms for a single rendering, 71ms for a MASt3r [26] forward pass, and 94 ms for the PnP optimization with MASt3r matching. However, under our environment, using the same codebase, rendering, MASt3r inference, and PnP optimization take 12.4ms, 189ms, and 182ms, respectively, showing a consistent slowdown across all processes. This discrepancy arises from hardware differences rather than algorithmic overhead.
