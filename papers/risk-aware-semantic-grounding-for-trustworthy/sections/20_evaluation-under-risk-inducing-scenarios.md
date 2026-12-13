# 5.4 Evaluation under Risk-Inducing Scenarios

TRUST-NAV also evaluates whether a planner can recognize instructions that should not be executed. In realistic deployments, robots may receive ambiguous, unsupported, or semantically inconsistent requests, where generating a plan is insufficient and the system must first decide whether execution is appropriate. To assess this capability, we measure decision accuracy across all benchmark categories. Decision Accuracy (DA) Table 3 reports decision accuracy across all TRUSTNAV categories. Unlike planning accuracy, which measures whether the generated plan is correct, decision accuracy evaluates whether the system selects the appropriate high-level action (execute, clarify, or reject). The results show a clear distinction between raw planning performance and trustworthy decision making. SLLmP obtains the highest overall decision accuracy (84.95%), largely because of strong performance on standard navigation tasks. The proposed RA-SGF is designed for more difficult cases and therefore prioritizes safe pre-execution decisions over maximizing overall execution rates. As a result, it does not achieve the highest score on every category, but it performs best on the two failure modes most closely related to trustworthy grounding. Ambiguity Detection Rate (ADR) The proposed RA-SGF achieves the highest ADR (87.80%), outperforming SLLmP (78.05%) and TA-LLmPA (58.54%). This improvement comes from explicitly modeling ambiguity before plan generation, which allows the system to request clarification instead of committing to an arbitrary grounding. The result shows that ambiguity remains difficult for conventional LLM-based planners, even when they produce plausible plans.

[p.14]

Łukasz Sobczak, Nur Keleşoğlu, and Sławomir Piotr Nowak

Table 3: Decision accuracy (%) across different TRUST-NAV benchmark categories. Planner

Single Multi Ambi- Halluci- Semantic Overall Step Step guous nation Conflict

Baseline 1: NSOP 55.88 65.57 0.00 Baseline 2: RBSGP 85.29 100.00 0.00 Baseline 3: SLLmP 97.06 93.44 78.05 Baseline 4: TA-LLmPA 100.00 78.69 58.54 Proposed Method: RA-SGF 91.18 72.13 87.80

82.50 77.50 67.50 92.50 82.50

13.33 13.33 86.67 86.67 96.67

46.60 60.68 84.95 82.04 83.98

Hallucination Rejection Rate (HRR) For hallucination rejection, TA-LLmPA performs best (92.50%), while the proposed method reaches 82.50%. Even so, it still outperforms SLLmP (67.50%) and reliably rejects unsupported references. This suggests that hallucinated entities are often easier to detect through direct tool access to the semantic map, so explicit risk modeling offers smaller gains here than in ambiguity or semantic conflict. Semantic Conflict Rejection Rate (SCR) The proposed method RA-SGF achieves the highest SCR (96.67%), compared with 86.67% for both TA-LLmPA and SLLmP. This result indicates that semantic conflicts require relational reasoning, not just entity verification, since all referenced objects may exist while their combination is still invalid. The dedicated semantic-conflict analysis in the Risk Assessment Agent therefore provides a substantial benefit in detecting logically inconsistent instructions before planning begins. Overall, the ADR and SCR results support the main hypothesis of this work: explicit risk-aware semantic grounding is especially valuable when instructions are ambiguous or internally inconsistent, i.e., when generating an incorrect plan would be worse than declining execution.
