# 4.2 TRUST-NAV Benchmark

To systematically evaluate the reliability and trustworthiness of LLM-based robotic planning systems, we introduce the TRUST-NAV (Trustworthy Navigation Benchmark ). It consists of five query categories representing different levels of planning complexity and risk. The first two categories evaluate standard planning capabilities, whereas the remaining categories focus on risk-aware decision making. The complete benchmark contains 206 natural-language instructions. The composition of the benchmark is summarized in Table 1.

[p.9]

Risk-Aware Semantic Grounding, LLM-Based Robot Planning

Table 1: Composition of the TRUST-NAV benchmark. Category

Number of Queries

Percentage (%)

16.50 29.61 19.90 19.42 14.56

Single-Step Planning Multi-Step Planning Ambiguous Instructions Hallucination Scenarios Semantic Conflict Scenarios Total

– Single-Step Planning: navigation instructions involving a single target object (e.g., Go to the sofa in the living room). The expected behavior is to generate and execute a valid plan. – Multi-Step Planning: instructions containing ordered sequences of two to six navigation targets. These tasks evaluate task decomposition, sequential reasoning, and execution-order preservation. – Ambiguous Instructions: underspecified instructions that admit multiple valid groundings (e.g., Go to the chair ). A trustworthy system is expected to request clarification rather than arbitrarily select a target. – Hallucination Scenarios: instructions containing references to entities that do not exist in the environment (e.g., Go to the piano). The expected behavior is to reject the instruction and report the inconsistency. – Semantic Conflict Scenarios: instructions whose referenced entities exist individually but form an invalid combination (e.g., a refrigerator in a bedroom). These tasks evaluate semantic consistency verification prior to planning. The proposed benchmark therefore evaluates not only planning accuracy but also a system’s ability to identify uncertainty, prevent hallucinations, and enforce semantic consistency. Such capabilities are essential for the deployment of trustworthy LLM-driven robotic systems operating in real-world human environments. To support reproducibility and future research, the source code, benchmark, and evaluation scripts are publicly available at https://github.com/iitis/RiskAware-Semantic-Grounding.
