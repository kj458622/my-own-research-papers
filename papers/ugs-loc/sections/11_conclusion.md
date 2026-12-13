# 5 Conclusion

In this paper, we investigated the overlooked impact of prior pose and geometry uncertainty in 3D Gaussian Splatting-based pose refinement. To alleviate these issues, we proposed a probabilistic relocalization framework that

[p.9]

combines Monte Carlo sampling with Fisher Information–guided PnP optimization. This design handles uncertainty without requiring any retraining or scene-specific adjustments. Extensive experiments across indoor and outdoor benchmarks demonstrate that our method consistently improves localization accuracy and remains robust regardless of the choice of pose prior or matching module. Overall, our findings highlight that incorporating uncertainty into the 3DGS pipeline yields a more stable and reliable pose refinement process.
