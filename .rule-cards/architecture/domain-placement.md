<!-- Generated from .rule-library/architecture/domain-placement.md by `yarn rules:build` — edit the library file, never this one. Rule body: 1ab068385157 -->

# Domain Placement

Place every declaration in the module and the workspace of the domain it belongs to, at the most
general level its subject allows, never beside the caller that first needed it.

- **The domain is what the declaration is about**: testing, git, documentation, the harness's corpus, a product feature.
- **The domain is decided from what the declaration reads and computes**, never from who calls it.
- **The level is the most general one its subject allows**: a domain's workspace before a consumer's module, and a consumer's module before an entry point.
- **A consumer module holds only what is specific to that consumer**: its flow, its options, and the decisions no other consumer in the domain would make the same way.
- **A file mixing two domains is split along the domain line before it is extended**, and each part is placed on its own.
- **The domain's part is written in the domain's terms**: its names, parameters and return types speak of the domain, such as a coverage report or a suite file, never of the consumer, such as a rerun or a skill's step.
- **The test is reuse unchanged**: another consumer in the same domain could import the declaration and use it as it stands.
- **The dependency direction still binds**: a declaration never moves into a workspace its consumer may not import.
- **In the tooling workspaces, the domain's part is a model.**

Full rule: .rule-library/architecture/domain-placement.md
