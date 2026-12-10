<!-- Rule-sync: 0dab945b4277 -->

# Forward References

This page sets how a rule cites tooling that does not exist yet, so the content can land ahead of
the tooling that enforces it.

## Content

A rule can cite tooling this repository does not have yet: a lint rule that is not configured, a
config module that does not exist, a constant that has not been declared. A rule whose enforcement
claims were written without checking this repository's configuration does so most often, and most of
those claims are false in this repository. Two responses are wrong in opposite directions: keeping
the enforcement claim ships a rule that lies about what the toolchain does, and deleting the
reference throws away the pointer that a later issue needs in order to activate it.

The third option is a marker. The rule keeps its reference, states honestly that nothing enforces it
today, and names the issue that will, so the content lands now and the pointer activates later,
rather than the rule being rewritten when the tooling arrives. That property is what lets a
convention be written down before the tooling that enforces it exists.

### What Belongs Here

This page sets the marker format, says what each part of it is for, and holds the rule against
asserting enforcement nobody has verified.

### What Does Not

The lint policy itself, meaning the severities, the constant that grandfathers a rule and the
catalog of rules that may be disabled, belongs to [ESLint](../code-quality/guardrails/eslint.md),
because it is a code-quality concern rather than a documentation one.

## The Marker

Plant the marker immediately above the paragraph making the claim:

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

A marker has two parts, and each is load-bearing:

1. **The `forward-ref` token**: an HTML comment names the landing issue and the target, written as
   `forward-ref: #N: target` with a colon between the issue number and the target, because
   `docs/wiki/practices/documentation/prose-style.md` bans the em dash in comments. The token is
   greppable, and the sweep that retires these markers finds them by exactly this string, so a
   marker written in prose alone is invisible to that sweep.
2. **The honest present tense**: one sentence states what is true today. A rule that claims a linter
   has your back when it does not is worse than no rule at all: it stops the reader from checking,
   and the violation ships.

One contract binds every marker without being restated in it, the subordination contract: once the
target exists, the artifact is authoritative over the prose it gated. The rule does not need
rewriting: the pointer activates, and the marker is deleted. Markers repeat across the corpus by
design, so a copy of the contract in each one would be the same paragraph attached into every
session many times over; stating it on this page once keeps each marker to the two parts that are
genuinely per-site. A marker in the long form, which restates the contract in its own text, is not
wrong, since it carries the same contract with extra words, but new markers use the two-part form.

## Retiring a Marker

Whoever notices a marker whose target has landed deletes it on sight, and that is how most markers
are expected to go. Verify the target actually exists first (the named module, the named constant,
the rule genuinely enabled at the severity claimed), then delete the marker and leave the paragraph.
The rule's content does not change when a marker retires; only the pointer activates.

## Never Assert Enforcement You Have Not Checked

Before writing that a lint rule, hook or checker enforces something, confirm it in the real
configuration: `eslint.config.mjs`, the workspace's own config, `.prettierrc.yaml`, `.husky/`.

The failure is not hypothetical, because an enforcement claim written without checking this
repository's configuration is the claim most likely to be false: a rule cited as an error that is
configured nowhere, a formatting hook that does not exist, a package named as a dependency that is
not installed. In each case the requirement is worth keeping and the enforcement claim is not.
