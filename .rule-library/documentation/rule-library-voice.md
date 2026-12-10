---
description:
  'A library rule states its requirements as list items and table rows, keeps its scope, exceptions
  and example pairs, leaves the argument to its wiki page, and still writes complete sentences'
paths:
  - '.rule-library/**/*.md'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['ai.context']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/rule-library-voice.md -->

# Rule Library Voice

A file under `.rule-library/` states what an agent does, and its page under `docs/wiki/practices/`
argues why. Write the library file dense by form:

- **Requirements are list items and table rows, one requirement to an item, never a paragraph that
  builds to one.**
- **Everything an agent acts on stays**: the requirement, its scope, every exception, every path,
  command, value and threshold it names, and its `Correct` and `Disallowed` example pairs. A path
  cited only as an example is not acted on, and is removed under
  `docs/wiki/practices/documentation/code-examples.md`.
- **The argument goes to the wiki page**: why the rule holds, the failure it prevents stated as a
  mechanism in the present tense, the alternatives it rejected, and how the tooling that enforces it
  is assembled. Argument taken out of a library file lands on its wiki page in the same change. An
  incident behind the rule is not argument and moves nowhere, per
  `docs/wiki/practices/documentation/code-examples.md`.
- **Every sentence stays complete.** Density comes from structure and from leaving the argument out,
  never from dropping subjects and verbs, and
  `docs/wiki/practices/documentation/complete-sentences.md` binds a library file unchanged.
- **The rule still stands alone.** It never sends the reader to its wiki page for a requirement, per
  `docs/wiki/practices/documentation/mirrored-cross-references.md`.

```markdown
<!-- Disallowed: the requirement is three bullets, and the paragraph under it argues how the
     lint configuration enforces them, which is the wiki page's job. -->

Both frontends run React 19, so three older forms are obsolete rather than merely discouraged:

- `forwardRef` is unnecessary; `ref` is an ordinary prop.
- `use(Context)` replaces `useContext(Context)`.
- `Context` is rendered directly; `Context.Provider` is not needed.

The `configs/react-19` overlay rejects all three in every workspace that loads it.
`tooling/eslint/src/configs/public/react-19.mjs` sets `@eslint-react/no-forward-ref`,
`@eslint-react/no-use-context` and `@eslint-react/no-context-provider`, and backs the last with a
`no-restricted-syntax` selector on `<X.Provider>` because the plugin rule fires only when the
identifier ends in `Context`.

<!-- Correct: the same requirements, the fact that lint enforces them and the exception. -->

- On React 19, `ref` is an ordinary prop (no `forwardRef`), `use(Context)` replaces `useContext`,
  and a context renders directly (no `.Provider`). Lint rejects all three.
- A workspace on `configs/react-18` keeps all three forms, which are correct there.
```

```markdown
<!-- Disallowed: density bought by dropping subjects and verbs, so the reader supplies them. -->

- React 19: no `forwardRef`, `use` over `useContext`, no `.Provider`. Lint-enforced.
```

## Applying the Convention

- **An existing rule is condensed as a deliberate change of its own, with its argument moved to its
  wiki page in that change.**
- **This rule does not reach a machine-local rule, whose filename carries the `.local.` marker.** A
  local rule has no wiki page to move argument to, so it keeps its own argument.
