# 3.1 Risk Assessment Agent

The Risk Assessment Agent is an independent LLM agent that operates on the raw instruction q and a compact textual summary of M injected into its system prompt. It produces three scalar risk scores, each representing a distinct failure mode in semantic grounding: 1. Ambiguity score sa ∈ [0, 1]: measures the degree to which q is underspecified or admits multiple valid groundings without a discriminating spatial or semantic constraint. A score of 0 indicates a unique, unambiguous referent; a score of 1 indicates that the instruction cannot be grounded without further user input. 2. Hallucination score sh ∈ [0, 1]: measures the extent to which q references objects, rooms, or properties that do not exist in M. A score of 0 indicates that all mentioned entities are present in the map; a score of 1 indicates that the primary navigational target is entirely absent. 3. Semantic conflict score sc ∈ [0, 1]: measures the presence of logical contradictions between the instruction and the map topology, most commonly a room-object mismatch (e.g., referencing a refrigerator located in a bedroom when no such configuration exists in M). A score of 0 denotes full consistency; a score of 1 denotes a direct contradiction.

[p.6]

Łukasz Sobczak, Nur Keleşoğlu, and Sławomir Piotr Nowak

The three scores are aggregated into a single overall risk score R ∈ [0, 1] via a weighted linear combination: R = wa sa + wh sh + wc sc ,

wa + wh + wc = 1,

(1)

where wa , wh , and wc are non-negative scalar weights reflecting the relative severity of each failure mode. In our experiments we set wa = 0.30, wh = 0.40, and wc = 0.30, assigning the highest weight to hallucination as it represents the most unrecoverable failure: executing a plan toward a non-existent target cannot be corrected at runtime without replanning. The weights were selected empirically on a small validation subset and were not optimized on the test benchmark.
