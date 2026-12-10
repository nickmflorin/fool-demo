# Bands and Resolution

A finding's or a question's severity is computed from its property answers, never stated by hand.
`FeedbackDraft.classified` in
`tooling/monorepo/src/model/github/reviews/feedback/feedback-draft.mts` reads the impact and the
likelihood off a grid, or takes the rung the authority sets for an item that carries no rating,
holds the result within a band, then applies the developer's request, the floors, the `affects` cap
and the attributed classification's floor. A note passes through unrated. `yarn docs:vocabulary`
generates each table on this page from the constant its section names, and its meaning column from
the vocabulary definitions in `tooling/monorepo/src/config/vocabularies/`.

## The Order of the Adjustments

`FeedbackDraft.classified` derives a severity in these steps, in this order:

1. **The grid** gives the starting rung from the impact and the likelihood. `FeedbackSeverityGrid`
   in `tooling/monorepo/src/config/pull-requests/feedback/rating.mts` declares it, and the
   [Impact](./finding-properties.md#impact) table lists the rung for each pair, one column per
   likelihood. An item with no rating, which is no defect, starts instead at the rung
   `FeedbackAuthoritySeverities` in the same module gives its authority: `fix` for `repo` and
   `request`, and `nit` for `preference`, so a non-defect never rates above `fix` on its own.
2. **The band** clamps the starting rung between the band's lowest and highest rung, where a band
   applies.
3. **The developer's severity request**, where the review's invocation gives one, raises the rung to
   at least the requested one, and the band still holds the result.
4. **The floors** raise the rung to at least the floor severity when the item lists any floor class,
   whatever the band. A `repo` item with no rating, a violation of a committed rule, is raised the
   same way, even where a band such as simplicity's caps it at `nit`, unless a lens or the cited
   rule declares its band explicitly, or the attributed classification node sets
   `holdsAgainstRuleFloor`, as `documentation.bookkeeping` does.
5. **The `affects` cap** lowers a defect's rung to the lowest cap among its `affects` values when
   every value carries one, unless the item's impact is the one that cap exempts. The `ci`,
   `workflow` and `codebase` values carry a cap, so an item that also affects `user` or `cost` is
   not capped.
6. **The classification's floor** raises the rung to at least the `floor` the attributed
   classification node declares, whatever the earlier steps gave it.

The diagram shows the six steps as one pipeline, with the inputs each step reads on its left and the
box around the two steps the band holds:

```text
what the step reads                      the step
───────────────────────────────────────  ──────────────────────────────────────────
draft.rating, draft.authority ─────────▶ FeedbackSeverityGrid[impact][likelihood], or
                                         FeedbackAuthoritySeverities[authority] without a rating
                                                             │
                                         ┌───────────────────┼───────────────────┐
                                         │                   ▼                   │
registry.bandFor(declaredBand, ────────▶ │  clamp between band.min and band.max  │
  draft.classification, ruleTags)        │                   │                   │
                                         │                   ▼                   │
requestedSeverity ─────────────────────▶ │  raise to at least requestedSeverity, │
                                         │  then clamp to the band again         │
                                         └───────────────────┼───────────────────┘
                                                             ▼
draft.floors, draft.authority, ────────▶ raise to at least FeedbackFloorSeverity, for a floor
  declaredBand, holdsAgainstRuleFloor    class or a repo non-defect with no declaredBand whose
                                         node does not hold against the rule floor
                                                             │
                                                             ▼
FeedbackAffects[affect].cap for each ──▶ lower to the lowest cap.severity when every affect
  of draft.affects, draft.rating         is capped, unless rating.impact is its exemptImpact
                                                             │
                                                             ▼
the attributed node's floor ───────────▶ raise to at least that floor, where the node declares one
                                                             │
                                                             ▼
                                                          severity
```

A step whose input is absent passes the rung through unchanged: no band, no `requestedSeverity`, an
empty `floors` list on an item that is no `repo` non-defect, an `affects` value whose cap is `null`,
no rating at the cap, or no floor on the attributed node. The floors and the `affects` cap sit
outside the box, so a floor can lift a rating above its band's highest rung, and a cap can lower one
below the requested rung or the floor-class floor. Nothing lowers a rating below the attributed
node's floor, since that step runs last.

No verdict enters the computation, so a finding keeps the rung these steps give it whatever its
verdict.

## The Band That Bounds a Rating

A band is a lowest and a highest rung, and the lowest is never above the highest.
`ClassificationRegistry.bandFor` in
`tooling/monorepo/src/model/github/reviews/classifications/registry.mts` resolves the band that
applies to an item, taking the first source that yields one:

1. **A declared band**: the band a lens or the cited rule declares explicitly, which no band from
   the classification tree narrows
2. **The attributed tag's band**: the band of the classification node the item is attributed to
3. **The cited rule's tags**: the span from the lowest to the highest rung of the bands of every tag
   the cited rule carries, skipping a tag the registry does not hold
4. **No band**: an item with none of the three is not clamped

Each node's band is listed on [Classifications](./classifications.md).

## The Floors

A floor class names a kind of finding that is never rated below the floor severity,
`FeedbackFloorSeverity`. `FeedbackFloor` in
`tooling/monorepo/src/model/github/reviews/feedback/model.mts` declares the classes, and an item
lists the classes it falls in under its `floors` field:

<!-- generated: severity-floors -->

| Floor class                  | Lowest severity | Meaning                                                       |
| ---------------------------- | --------------- | ------------------------------------------------------------- |
| `documentation-untrue`       | `fix`           | A statement in documentation made untrue                      |
| `error-swallowed`            | `fix`           | An error caught and swallowed                                 |
| `finite-branching-unchecked` | `fix`           | Branching over a finite type that the compiler does not check |
| `performance`                | `fix`           | A measurable performance cost                                 |
| `untrusted-assertion`        | `fix`           | An `as` assertion on an untrusted value                       |

<!-- /generated -->

A classification node can declare a floor of its own in `ClassificationSpec`, in
`tooling/monorepo/src/config/classifications.mts`, which a child inherits unless it sets another.
`FeedbackRating` applies the attributed node's floor as its last step, so an item tagged with such a
node never rates below that floor, whatever its band, requested severity or `affects` cap. Each
node's floor is listed on [Classifications](./classifications.md).

## The Affects Caps

`FeedbackAffects` in `tooling/monorepo/src/config/pull-requests/feedback/rating.mts` gives each
`affects` value its severity cap, and the impact that exempts an item from the cap. An item is
capped only when every value it carries has a cap, so one value with no cap leaves the rating as the
earlier steps set it:

<!-- generated: party-caps -->

| Affects    | Severity cap | Impact exempt from the cap | Meaning                                                                                |
| ---------- | ------------ | -------------------------- | -------------------------------------------------------------------------------------- |
| `ci`       | `fix`        | `critical`                 | The pipeline and its checks, such as a CI run that fails or flakes                     |
| `codebase` | `fix`        | `critical`                 | The conventions, style, organization and maintainability of the code itself            |
| `cost`     | None         | None                       | AI tokens, CI minutes or cloud spend                                                   |
| `user`     | None         | None                       | Someone using the product                                                              |
| `workflow` | `fix`        | `critical`                 | The local tooling a developer works through, such as hooks, skills, agents and scripts |

<!-- /generated -->
