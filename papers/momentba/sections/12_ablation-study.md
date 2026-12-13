# C. Ablation Study

To investigate different covariance modeling strategies, we conduct an ablation study with three variants: Constant,

[p.8]

JOURNAL OF LATEX CLASS FILES, VOL. 14, NO. 8, AUGUST 2021

TABLE III: Performance comparison of different ablation setups on the KITTI Dataset.

proposed uncertainty formulation to large-scale mapping and more complex multi-sensor visual localization systems.

Relative Translation Error (trel , m/frame) Trajectory

K01

K03

K05

K07

K09

constant isotropic anisotropic

0.1089 0.2499 0.0802

0.0321 0.0344 0.0290

0.1820 0.1916 0.1394

0.1252 0.0779 0.0650

0.1224 0.1424 0.0996

Relative Rotation Error (rrel , ◦ /frame) Trajectory

K01

K03

K05

K07

K09

constant isotropic anisotropic

0.4068 0.4297 0.3839

0.0688 0.0573 0.0384

0.0516 0.0516 0.0352

0.3037 0.2464 0.1948

0.0802 0.0802 0.0433

Isotropic, and Anisotropic covariance. Tab. II compares the proposed anisotropic covariance with fixed and diagonal covariance models, while this section further analyzes different uncertainty representations. The Constant variant assigns a fixed one-pixel covariance to all correspondences. The Isotropic variant estimates uncertainty magnitude but ignores directional information, whereas the Anisotropic variant models geometry-induced covariance from second-order spatial moments to preserve both uncertainty magnitude and directionality. As shown in Tab. III, the Anisotropic covariance achieves the lowest translation and rotation errors across all KITTI trajectories, demonstrating the effectiveness of directional uncertainty modeling. The Isotropic model provides adaptive uncertainty estimation but remains limited without directional information. By incorporating anisotropic uncertainty, the proposed covariance model provides more accurate constraints for bundle adjustment and improves trajectory estimation.
