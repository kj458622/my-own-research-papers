# 5.2 Evaluation Metrics

The proposed framework is evaluated from both planning-performance and trustworthiness perspectives. To this end, we employ five complementary metrics measuring planning correctness, ambiguity recognition, hallucination rejection, semantic-conflict detection, and overall decision reliability. Planning Accuracy (PA). PA measures the fraction of executable queries for which the generated plan exactly matches the ground-truth object sequence: PA =

Cexec . Nexec

(4)

Ambiguity Detection Rate (ADR). ADR measures the fraction of ambiguous instructions correctly classified as requiring clarification: ADR =

Camb . Namb

(5)

Hallucination Rejection Rate (HRR). HRR measures the fraction of hallucinated instructions correctly rejected: HRR =

Chall . Nhall

(6)

[p.12]

Łukasz Sobczak, Nur Keleşoğlu, and Sławomir Piotr Nowak

Semantic Conflict Rejection Rate (SCR). SCR measures the fraction of semantically inconsistent instructions correctly rejected: SCR =

Cconf . Nconf

(7)

Decision Accuracy (DA). The proposed framework assigns each instruction to one of three outcomes: D ∈ {execute, clarify, reject}

(8)

Overall decision reliability is measured as DA =

Cdecision , N

(9)

where N is the total number of benchmark queries and Cdecision is the number of correctly predicted decisions.
