<!-- Generated from .rule-library/code-quality/react/pending-state-members.md by `yarn rules:build` — edit the library file, never this one. Rule body: e4fc25417f6c -->

# Model State Not Yet Received as a Member of Its Own

State a message or a source has not delivered yet is a member of its own, never a default value of a
received member.

- **Never default a received member to stand for the value not yet received.**
- **Close the fields the not-yet-received member lacks with `?: never`.**

Full rule: .rule-library/code-quality/react/pending-state-members.md
