# E. Additional Implementation Detail

This section addresses the hyperparameters and implementation details used in our pose refinement pipeline. UGSLoc performs PnP-based refinement over two iterations, maintaining eight particles per iteration. For efficiency, we use a 256 resolution in the first iteration and a 512 resolution in the second. For PnP optimization, the reprojection error threshold is set to 1.0 px for 7Scenes and 2.5 px or Cambridge. The maximum number of iterations for PnP-RANSAC is fixed to 1000, consistent with GSCPR [32]. Our uncertainty-guided sampling–based PnP terminates early once the confidence threshold reaches 0.99. To prevent extreme values in correspondence uncertainty values ui , we apply percentile clipping using the 5%–95%

range. During the final iteration of Monte Carlo refinement, we re-render all particles from their refined poses and compute SSIM scores [60] to obtain the particle weights. For 7Scenes, the final pose is obtained via a weighted average, whereas for Cambridge, we select the best single particle to avoid performance degradation caused by noisy samples. For scene representation, we adopt Scaffold-GS [35] and apply object and sky masks obtained from an off-the-shelf model [9] to prevent overly noisy Gaussian reconstructions. Unlike several prior localization works [17, 28], our 7Scenes experiments train the Gaussian Splatting model using RGB images only, without requiring depth supervision or per-scene fine-tuning with deep features beyond GS training.

[p.17]

GS-CPR² + IR

UGS-Loc + IR

GS-CPR² + IR

UGS-Loc + IR

Error(cm,º) : 0.74, 0.23

Error(cm,º) : 29.9, 1.80

Error(cm,º) : 1.33, 0.52

Error(cm,º) : 0.78, 0.07

Error(cm,º) : 11.06, 2.58

Error(cm,º) : 0.89, 0.25

Error(cm,º) : 0.68, 0.37

Error(cm,º) : 22.21, 17.67

Error(cm,º) : 0.37, 0.40

Error(cm,º) : 214.78, 49.65

Error(cm,º) : 111.85, 11.85

Error(cm,º) : 1.09, 0.15

Error(cm,º) : 0.81, 0.26

Error(cm,º) : 285.10, 17.88

Error(cm,º) : 1.03, 0.53

GT

Estimated Error(cm,º) : 6.34, 1.80

GT

Estimated Error(cm,º) : 10.86, 3.03

GT

Estimated Error(cm,º) : 10.17, 3.41

GT

Estimated Error(cm,º) : 214.78, 49.65

GT

Estimated Error(cm,º) : 551.39, 130.70

Figure E. Visualization of Localization Quality on the 7-Scenes Dataset. Each pair of columns compares the ground-truth view (topright) against the view rendered from (i) the iteratively modified GS-CPR refinement with 2 iterations (denoted as GS-CPR2 ) [32] and (ii) our UGS-Loc refinement (bottom-left). IR denotes that the pose prior is initialized with Image Retrieval (IR) [1].
