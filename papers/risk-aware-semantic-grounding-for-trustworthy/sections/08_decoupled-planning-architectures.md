# 2.5 Decoupled Planning Architectures

Splitting high-level task planning from low-level motion control is a long-standing idea that improves robustness, modularity, and reuse [18]. We extend this principle by inserting a risk-assessment stage between language understanding and motion execution. Because this stage is rule-based and does not require training, it can be tuned on a small validation set and allows us to isolate the contribution of risk gating from the planner itself and from the underlying map representation.
