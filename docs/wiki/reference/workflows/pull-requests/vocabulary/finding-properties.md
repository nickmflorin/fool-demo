# Finding Properties

A review item has a kind, and a finding or a question also carries the property answers a reviewer
states about it. The rating reads some of the answers and the review event reads others, so two
reviewers who agree on the answers agree on the outcome. `yarn docs:vocabulary` generates each table
on this page from the constant its section names, and its meaning column from
`tooling/monorepo/src/config/vocabularies/finding-properties.mts`.

## Item Kind

`FeedbackKind` in `tooling/monorepo/src/model/github/reviews/feedback/model.mts` declares what an
item is, and the kind decides whether the item carries the property answers and a severity:

<!-- generated: feedback-kinds -->

| Kind       | Meaning                                                                                                                                 |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `finding`  | A claim about the code, carrying the property answers and rated with a severity                                                         |
| `note`     | An observation that asks for no action, carrying no property answers and no severity                                                    |
| `proposal` | A suggestion to do something a different way, posted only where the developer asks for it, carrying no property answers and no severity |
| `question` | Something the reviewer needs answered, rated at the severity its feared answer would earn                                               |

<!-- /generated -->

## The Property Answers

A finding or a question takes one answer for each property, apart from `affects`, which takes one or
more, and the answers it may take are the members of the constant that declares the property.
Likelihood and impact are answered only for a defect, meaning a regression, a bug or unintended
behavior, and the model that forms the item judges per item whether it is one; a convention, style
or organization item carries neither. The two answers are stored together as one `rating` object,
which a defect carries and every other item lacks. `FeedbackDraft.classified` rates an item from its
likelihood, its impact, what it affects and its authority, and `FeedbackItems.reviewEvent` reads its
authority. The properties are:

1. **Likelihood**: how likely the failure is to occur, for a defect
2. **Impact**: how serious the consequence is once the failure occurs, for a defect
3. **Affects**: who or what the problem reaches
4. **Authority**: what grounds the item
5. **Verdict**: the standing the item holds with respect to refutation

### Likelihood

`FeedbackLikelihoods` in `tooling/monorepo/src/config/pull-requests/feedback/rating.mts` lists the
answers from the most to the least likely. Likelihood is measured against what lies outside the
code, never against the code's current call sites:

<!-- generated: likelihoods -->

| Likelihood | Meaning                                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------------------- |
| `certain`  | The failing input, state or timing is the normal path, so every run of it fails                            |
| `likely`   | Real use produces the input, state or timing, or only an assumption nothing enforces holds the failure off |
| `possible` | A plausible but unusual input, state or timing produces the failure                                        |
| `rare`     | Only a contrived or coincident case produces the failure                                                   |

<!-- /generated -->

### Impact

`FeedbackImpacts` in the same module lists the answers from the most to the least serious, and
`FeedbackSeverityGrid` there gives the rung each impact starts an item at under each likelihood, one
column per likelihood. What counts at each tier for the product's users and for developers is set by
[Feedback Classification](../../../../practices/workflow/feedback-classification.md):

<!-- generated: impacts -->

| Impact     | `certain`  | `likely`   | `possible` | `rare` | Meaning                                                                                                                                                    |
| ---------- | ---------- | ---------- | ---------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `critical` | `blocking` | `blocking` | `blocking` | `fix`  | Data is lost or corrupted, privacy or security is exposed, a user is charged wrongly or cannot use the product, CI is down for everyone, or a secret leaks |
| `high`     | `blocking` | `blocking` | `fix`      | `fix`  | A main flow fails with no workaround or shows a wrong result, or a build breaks with nothing pointing to the cause                                         |
| `medium`   | `fix`      | `fix`      | `fix`      | `nit`  | A recoverable error, a flow that works only with a workaround, a measurably slower frequent path, or a failure made undiagnosable                          |
| `low`      | `nit`      | `nit`      | `nit`      | `nit`  | A visible cosmetic defect, or a small measurable cost on a path nobody hits often                                                                          |
| `none`     | `nit`      | `nit`      | `nit`      | `nit`  | A defect with no tangible consequence, where the wrong behavior changes no result                                                                          |

<!-- /generated -->

### Affects

`FeedbackAffect` in the same module declares who or what a finding's problem can reach. The values
name who or what the problem reaches, and an item carries every one that applies: `user`, `cost`,
`ci`, `workflow` or `codebase`. The `ci`, `workflow` and `codebase` values can cap the rating, as
[Bands and Resolution](./bands-and-resolution.md) sets out:

<!-- generated: affected-parties -->

| Affects    | Meaning                                                                                |
| ---------- | -------------------------------------------------------------------------------------- |
| `ci`       | The pipeline and its checks, such as a CI run that fails or flakes                     |
| `codebase` | The conventions, style, organization and maintainability of the code itself            |
| `cost`     | AI tokens, CI minutes or cloud spend                                                   |
| `user`     | Someone using the product                                                              |
| `workflow` | The local tooling a developer works through, such as hooks, skills, agents and scripts |

<!-- /generated -->

### Authority

`FeedbackAuthority` in `tooling/monorepo/src/model/github/reviews/feedback/model.mts` declares what
grounds an item. The authority decides whether the item counts toward the review event, as
[Severity](./severity.md) sets out, and gives an item with no likelihood and impact its starting
severity, as [Bands and Resolution](./bands-and-resolution.md) sets out:

<!-- generated: feedback-authorities -->

| Authority    | Meaning                                                                                                                    |
| ------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `preference` | Anything else, a local rule or a convention not yet landed included. An item with no rating rates `nit`                    |
| `repo`       | A rule or a lens landed on `main`, the committed `CLAUDE.md`, lint, typecheck or tests. An item with no rating rates `fix` |
| `request`    | The developer asked for the item in the review's invocation. An item with no rating rates `fix`                            |

<!-- /generated -->

### Verdict

`FeedbackVerdict` in the same module declares the standing an item holds with respect to refutation.
`FeedbackDraft.classified` does not read the verdict, so no verdict raises or lowers a rating:

<!-- generated: feedback-verdicts -->

| Verdict     | Meaning                                                                               |
| ----------- | ------------------------------------------------------------------------------------- |
| `confirmed` | A refuter found a reachable path to the failure                                       |
| `contested` | A refuter could not decide, and named the concrete blocker                            |
| `latent`    | A refuter found no path, and only an invariant nothing enforces holds the failure off |
| `refuted`   | A refuter showed the failure cannot happen                                            |
| `unrefuted` | No refuter ran on the finding                                                         |

<!-- /generated -->
