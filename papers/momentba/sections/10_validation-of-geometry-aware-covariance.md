# A. Validation of Geometry-Aware Covariance Estimation

We first evaluate whether the proposed MomentBA covariance reflects the intrinsic ambiguity of visual measurements. Three representative feature conditions are considered: distinctive corners, edge structures, and repetitive ambiguous regions. For each feature type, we analyze the distributions of anisotropy ratio λ1 /λ2 , covariance magnitude tr(Σ), and similarity entropy H(P ). For all experiments, the Gaussian window standard deviation is fixed to σw = 15 pixels. As shown in Fig. 3, MomentBA covariance exhibits clear geometry-dependent characteristics. For corner features, the estimated uncertainty remains compact and nearly isotropic, with an anisotropy ratio close to the isotropic reference (λ1 /λ2 = 1) and a small covariance trace (median tr(Σ) = 4.01). In contrast, edge features introduce strong directional ambiguity, leading to increased anisotropy (median λ1 /λ2 = 3.57) and larger uncertainty magnitude (median tr(Σ) = 7.07). For repetitive structures, the covariance magnitude increases substantially (median tr(Σ) = 16.56), accompanied by higher similarity entropy (H(P ) = 4.10), indicating severe ambiguity in local correspondence localization. Although the anisotropy is lower than edge features (λ1 /λ2 = 1.60), the in-

Euroc V202

Fig. 4: Visualization of the estimated anisotropic correspondence covariance on the EuRoC MAV dataset.

creased entropy and covariance magnitude correctly represent the lack of confidence caused by repetitive patterns. These results demonstrate that MomentBA covariance is not only adaptive to feature geometry but also consistent with the underlying uncertainty characteristics of visual correspondence, providing a more reliable measurement model for subsequent bundle adjustment.

[p.7]

JOURNAL OF LATEX CLASS FILES, VOL. 14, NO. 8, AUGUST 2021

TABLE I: Relative pose error comparison on EuRoC dataset. trel denotes translational error and rrel denotes rotational error. MH03

Method

MH05

V102

V103

V202

V203

Avg.

trel

rrel

trel

rrel

trel

rrel

trel

rrel

trel

rrel

trel

rrel

trel

rrel

0.0302 0.0023

0.2791 0.0238

0.0193 0.0025

0.0604 0.0216

0.0251 0.0029

0.1244 0.0434

0.0263 0.0032

0.1552 0.0580

0.0171 0.0018

0.1251 0.0406

0.0303 0.0049

0.2986 0.1284

0.0247 0.0029

0.1738 0.0526

0.0064 0.0053 0.0057 0.0046

0.0200 0.0199 0.0184 0.0200

0.0085 0.0088 0.0250 0.0050

0.0147 0.0147 0.0161 0.0144

0.0067 0.0066 0.0051 0.0080

0.0406 0.0410 0.0409 0.0408

0.0186 0.0081 0.0072 0.0074

0.0481 0.0439 0.0406 0.0439

0.0061 0.0056 0.0050 0.0081

0.0411 0.0325 0.0325 0.0441

0.0123 0.0279 0.0172 0.0320

0.0628 0.0746 0.0728 0.0519

0.0098 0.0104 0.0109 0.0109

0.0379 0.0378 0.0369 0.0359

0.0044 0.0035

0.0207 0.0179

0.0052 0.0022

0.0155 0.0133

0.0068 0.0037

0.0453 0.0361

0.0086 0.0054

0.0472 0.0415

0.0057 0.0029

0.0501 0.0310

0.0108 0.0093

0.0785 0.0501

0.0069 0.0045

0.0429 0.0317

VO TartanVO MAC-VO Feature ORB SuperPoint SuperPoint-DAC ALIKED Ours constant anisotropic

TABLE II: Relative pose error comparison on TartanAir v1 Hard dataset. trel denotes translational error and rrel denotes rotational error. H01

Method

H03

H05

H07

H09

H011

Avg.

trel

rrel

trel

rrel

trel

rrel

trel

rrel

trel

rrel

trel

rrel

trel

rrel

0.2918 0.3440

0.0877 0.1052

0.3275 0.2507

0.1391 0.0778

0.3644 0.1485

0.1899 0.0352

0.2605 0.0985

0.0338 0.0418

0.6182 0.3848

0.0731 0.0628

0.2204 0.1292

0.0287 0.1414

0.3471 0.2260

0.0921 0.0774

0.1163 0.2570 0.2510 0.1655

0.0667 0.0402 0.0401 0.0463

0.2212 0.1950 0.1947 0.2215

0.0241 0.0252 0.0252 0.0286

0.2464 0.2314 0.2504 0.2537

0.0298 0.0312 0.0315 0.0322

0.2613 0.3012 0.3458 0.3081

0.0325 0.0473 0.0402 0.0344

0.3454 0.3238 0.2671 0.4431

0.0416 0.0414 0.0435 0.0385

0.1826 0.1755 0.1560 0.1733

0.0438 0.0513 0.0503 0.0545

0.2289 0.2473 0.2442 0.2609

0.0398 0.0394 0.0385 0.0391

0.2504 0.1603

0.0406 0.0396

0.2582 0.1993

0.0378 0.0215

0.2466 0.2084

0.0297 0.0264

0.3227 0.1627

0.0397 0.0237

0.3313 0.2344

0.0424 0.0367

0.1769 0.1286

0.0530 0.0371

0.2643 0.1823

0.0405 0.0308

VO TartanVO MAC-VO Feature ORB SuperPoint SuperPoint-DAC ALIKED Ours constant anisotropic

Tartan v1 Hard

Fig. 5: Trajectory comparison of different methods on the TartanAir v1 Hard dataset.
