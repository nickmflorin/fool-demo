---
description:
  'Cite tooling that does not exist yet with a greppable forward-ref marker; never delete the
  reference, never assert unverified enforcement'
paths:
  - '.rule-library/**/*.md'
  - '.claude/rules/**/*.md'
  - '.github/instructions/**/*.md'
  - 'docs/wiki/practices/**/*.md'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.truth']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/forward-references.md -->

# Forward References

A rule may cite tooling this repository does not have yet: a lint rule that is not configured, a
config module that does not exist, a constant that has not been declared. **Keep the reference and
mark it. Never delete it, and never assert enforcement that is not there.**

Plant the marker immediately above the paragraph that makes the claim. It has two required parts:

- **Plant the marker immediately above the paragraph that makes the claim.**

1. **The marker carries the `forward-ref` token**, in an HTML comment, naming the issue that lands
   the target and the target itself, as `forward-ref: #N: target` with a colon between the issue
   number and the target. A downstream sweep finds markers by this string, so prose alone is
   invisible to it.
2. **The marker states the honest present tense**: one sentence stating what is true today.

```markdown
<!-- Disallowed: the paragraph asserts enforcement the configuration lacks, and no marker lets a
     sweep find it. -->

An em dash on a markdown line or in a source comment is reported by the `jsdoc` check.

<!-- Correct: the marker names the landing issue and target, and the paragraph says what is true. -->

<!-- forward-ref: #3231: the em dash sweep over changed markdown lines and source comments -->

> **Forward reference.** The `jsdoc` check reports an em dash only inside a JSDoc block a change
> adds or edits, at `Stop`, at a commit and in CI through `yarn jsdoc:changed`. Nothing reports one
> on a markdown line or in a `//`, `/* */` or `#` comment; the issue in the marker adds that sweep.
> Until it lands the ban binds there as a convention.
```

The subordination contract is standing and applies to every marker without being restated in it:
once the target exists, the artifact is authoritative over the prose it gated, and whoever notices
deletes the marker on sight, after verifying the target actually exists.

- **Delete a marker on sight once its target exists, after verifying the target actually exists.**

## Never Assert Enforcement You Have Not Checked

Before writing that a lint rule, hook or checker enforces something, confirm it in the real
configuration: `eslint.config.mjs`, a workspace's own config, `.prettierrc.yaml`, `.husky/`. If the
check does not exist, the requirement still stands as a convention: state it that way and plant the
marker.

- **Confirm in the real configuration, before writing that a lint rule, hook or checker enforces
  something, that it does.**
- **Where the check does not exist, state the requirement as a convention and plant the marker.**
