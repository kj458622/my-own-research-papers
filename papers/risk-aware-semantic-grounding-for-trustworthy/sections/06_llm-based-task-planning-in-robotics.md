# 2.3 LLM-Based Task Planning in Robotics

LLMs have become popular as high-level planners that decompose complex tasks into executable steps. Early prompting studies showed that pre-trained models can produce usable zero-shot plans for embodied agents [4]. SayCan grounds the model in robot affordances by scoring candidate actions according to both goal relevance and feasibility [5]. Inner Monologue incorporates environment and execution feedback into the prompt [6], while ProgPrompt and Code as Policies ask the model to generate structured programs or executable policy code [7, 8]. PaLM-E further integrates perception and language in a single model [9]. These methods significantly improve flexibility, but they mostly assume that the instruction is well-posed and that referenced entities exist, rather than explicitly estimating whether grounding is reliable.

[p.4]

Łukasz Sobczak, Nur Keleşoğlu, and Sławomir Piotr Nowak
