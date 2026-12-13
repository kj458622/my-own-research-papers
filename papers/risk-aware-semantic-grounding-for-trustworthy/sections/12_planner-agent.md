# 3.3 Planner Agent

When the Decision Layer outputs execute, control is transferred to the Planner Agent, which queries the semantic map through a set of tool functions and generates an ordered navigation plan π. The Planner Agent employs flexible

[p.7]

Risk-Aware Semantic Grounding, LLM-Based Robot Planning

name matching to resolve natural-language object descriptions to map identifiers: given a mention such as “office desk”, the agent first retrieves the set of object identifiers in the office room via get_objects_id_in_room, then intersects this set with the results of get_objects_by_type("desk"), and selects the unique matching object. This two-stage lookup reduces the rate of spurious clarification requests caused by surface-form mismatches between natural-language names and map ontology labels. When the instruction specifies multiple targets without an explicit ordering, the agent resolves the visitation sequence using a nearest-first greedy strategy. Given the robot’s current position p ∈ R2 and a set of candidate targets T = {o1 , . . . , ok }, the next waypoint is selected as:

o∗ = arg min ∥posi − p∥2 , oi ∈T

(3)

where posi denotes the 2-D position of object oi and the search iterates over the remaining unvisited targets until T = ∅. The agent responds in a structured JSON format containing three fields: (i) a decision field (execute / clarify / reject) reflecting any residual uncertainty discovered during grounding, (ii) a plan field containing the ordered list of object identifiers, and (iii) an answer field providing a natural-language confirmation or explanation for the operator. The complete pipeline for a single instruction q at starting position p0 is summarized in Algorithm 1.

Algorithm 1 Risk-Aware Semantic Grounding Require: instruction q, starting position p0 , semantic map M, thresholds τe , τc , δa , δh , δc , weights wa , wh , wc Ensure: decision d, navigation plan π, response α 1: (sa , sh , sc ) ← RiskAssessmentAgent(q, M) 2: R ← wa sa + wh sh + wc sc 3: d ← DecisionLayer(sa , sh , sc , R, τe , τc , δa , δh , δc ) 4: if d = execute then 5: (π, α) ← PlannerAgent(q, p0 , M) 6: else if d = clarify then 7: π ← [ ]; α ← ClarificationMessage(q, sa ) 8: else 9: π ← [ ]; α ← RejectionMessage(q, sh , sc ) 10: end if 11: return (d, π, α)

[p.8]

Łukasz Sobczak, Nur Keleşoğlu, and Sławomir Piotr Nowak
