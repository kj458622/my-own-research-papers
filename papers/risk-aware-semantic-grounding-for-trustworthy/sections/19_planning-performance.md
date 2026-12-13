# 5.3 Planning Performance

We first evaluate planning performance on executable navigation tasks from TRUST-NAV, i.e., the Single-Step and Multi-Step categories. Table 2 and Fig. 3 summarize the results. As expected, planning accuracy decreases as task complexity increases. The strongest multi-step performance is achieved by SLLmP (80.33%), while TALLmPA attains perfect single-step accuracy (100.00%) but drops to 65.57% on multi-step tasks. The proposed RA-SGF achieves 91.18% and 42.62%, respectively. This reduction is expected, as the proposed framework prioritizes reliable preexecution decision making over maximizing execution rates. By explicitly identifying instructions that should be clarified or rejected, the framework adopts a more conservative strategy than conventional planners. Consequently, planning accuracy alone does not fully capture system reliability, motivating the trustworthiness-oriented evaluation presented next.

Table 2: Overall planning accuracy (%) on the TRUST-NAV benchmark. Planner Baseline 1: NSOP Baseline 2: RBSGP Baseline 3: SLLmP Baseline 4: TA-LLmPA Proposed Method: RA-SGF

Single-Step

Multi-Step

35.29 58.82 97.06 100.00 91.18

0.00 14.75 80.33 65.57 42.62

[p.13]

Risk-Aware Semantic Grounding, LLM-Based Robot Planning

(a) Planning accuracy as a function of plan length.

(b) Comparison of single-step and multistep planning performance.

Fig. 3: Planning performance of all evaluated planners.
