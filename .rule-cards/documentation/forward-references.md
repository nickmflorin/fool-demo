<!-- Generated from .rule-library/documentation/forward-references.md by `yarn rules:build` — edit the library file, never this one. Rule body: 0dab945b4277 -->

# Forward References

A rule may cite tooling this repository does not have yet: a lint rule that is not configured, a
config module that does not exist, a constant that has not been declared. **Keep the reference and
mark it. Never delete it, and never assert enforcement that is not there.**

Plant the marker immediately above the paragraph that makes the claim. It has two required parts:

The subordination contract is standing and applies to every marker without being restated in it:
once the target exists, the artifact is authoritative over the prose it gated, and whoever notices
deletes the marker on sight, after verifying the target actually exists.

- **Plant the marker immediately above the paragraph that makes the claim.**
- **The marker carries the `forward-ref` token**, in an HTML comment, naming the issue that lands the target and the target itself, as `forward-ref: #N: target` with a colon between the issue number and the target.
- **The marker states the honest present tense**: one sentence stating what is true today.
- **Delete a marker on sight once its target exists, after verifying the target actually exists.**

## Never Assert Enforcement You Have Not Checked
- **Confirm in the real configuration, before writing that a lint rule, hook or checker enforces something, that it does.**
- **Where the check does not exist, state the requirement as a convention and plant the marker.**

Full rule: .rule-library/documentation/forward-references.md
