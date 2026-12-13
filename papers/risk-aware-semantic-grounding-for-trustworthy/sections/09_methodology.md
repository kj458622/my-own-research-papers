# 3 Methodology

We propose a Risk-Aware Semantic Grounding Framework (RA-SGF) that augments conventional instruction-following pipelines for home-service robots with an explicit, pre-execution safety layer. Rather than delegating ambiguity and grounding errors entirely to the planning agent, our approach introduces two dedicated components that act before any navigation plan is generated: a Risk Assessment Agent and a Decision Layer. The overall architecture is illustrated in Fig 1. Formally, let M = (O, R) denote the semantic map of the environment, where O is the set of objects and R is the set of rooms. Each object oi ∈ O is described by a tuple (idi , typei , posi , propsi ) encoding its unique identifier, semantic type, 2-D position, and a set of key-value properties. Each room rj ∈ R is described by a tuple (idj , typej , Oj ), where Oj ⊆ O is the set of objects contained within room rj . Given a natural-language instruction q and a starting

[p.5]

Risk-Aware Semantic Grounding, LLM-Based Robot Planning

Fig. 1: Architecture of the proposed Risk-Aware Semantic Grounding framework. Grounding risk is estimated prior to planning to support execute, clarify, or reject decisions. position p0 ∈ R2 , the goal is to produce an ordered sequence of object identifiers π = [o1 , o2 , . . . , on ] constituting the navigation plan, or to request clarification / reject the instruction when grounding is insufficiently reliable.
