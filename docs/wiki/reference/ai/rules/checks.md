# The Checks

The rule corpus is spread across four trees, so a rule edited in one place can drift from the others
without any tool noticing, and a divergence in the index or the mirror is a behavioral defect and
not a documentation one: the two assistants working the same file are handed different instructions,
and neither reports it. Several scripts hold the corpus, and a hook reminds an author of what an
edit owes the other faces.

## What Each Check Holds

The checks differ by what they read and what they guard. Each fails on a committed finding and exits
zero when the corpus agrees:

| Check                             | What it holds                                                                                                                      |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `yarn rules:check`                | The library, the index, the mirror and the wiki pages against each other, and each rule's frontmatter                              |
| `yarn rules:build:check`          | The committed mirror, cards and card bundles against what `yarn rules:build` would write, and that no bundle omits a named stem    |
| `yarn rules:reach:check`          | That every rule a read attaches counts toward the context budget's per-file-type figures                                           |
| `yarn workspaces:globs:check`     | That every rule bound by the manifests reaches exactly the workspaces they name, and every path token drawn from them matches them |
| `yarn rules:mirror-ceiling:check` | That the Copilot mirrors matching any one changed path stay under the byte ceiling a review can read                               |

### The Parity Check

`yarn rules:check` is the substantive one, and it never fails open: a file its walk sees but cannot
attach, such as one with the wrong suffix or no frontmatter, is an error and not a silent skip. The
numbered invariants are the header of `tooling/agents/src/rules/parity/validate.mts`, and they fall
into five groups:

1. **The faces exist**: every library rule is argued on one wiki page, its own or another stem's,
   every page argues a rule or names the tool that enforces its convention, and every mirror has a
   library rule. The review lens is the one rule with no page, and neither a rule whose every line
   is agent-only nor a rule no Copilot feature reads has a mirror
2. **The mirror agrees**: the source and the mirror carry identical bodies outside the agent-only
   regions, and their frontmatter agrees on the globs, the description and the `excludeAgent` that
   the rule's acts, its `hold` entry and its `review` entry map to
3. **The markers are present**: each source names the one page that argues it in a `Parity` comment,
   that page pins the current digest of the source's body, each named pin on a page names a rule
   whose `Parity` comment names that page, each `Enforced-by` comment names a checker in the forms a
   `tool` entry's `by` takes, and each mirror names its source
4. **The frontmatter is well formed**: a committed rule writes its keys in the nested groups and
   declares no flat key, the keys are declared and drawn from their sets, a rule names an act, a
   `hold` entry or a reviewer unless a hook hands it to the agent, every `select.exclude` glob
   matches a tracked file, and so does every `paths` glob of a rule that reaches any tracked file,
   `select.anticipates` matches no tracked file, and a warning hold's `when` is one sentence in the
   required form. Every `binds.contexts` entry is `main`, a built-in agent type or a stem under
   `.claude/agents/`, `binds.contexts` is refused beside the `read` act, and a rule whose
   `select.text` names `jsdoc` or `comment` binds the whole prose audience.
   [Frontmatter Fields](./frontmatter.md) lists what the check refuses in the groups
5. **The index is sound**: every entry is a symlink resolving into the library at the same stem,
   every rule that attaches on a read has one, and no rule that opts out of read attachment does

Two further checks read the judgment a rule records. A rule whose `tool` entry covers `complete`
names no reviewer, and every checker a `tool` entry's `by` names is an ESLint rule some
configuration enables or a script some manifest declares. The same run also holds the plan tier to
its cap, each design document directory to holding a tracked file, the generated rule identifiers to
the rules the library tracks, and the card of every rule that holds writes to keeping a bold-led
requirement.

### The Mirror Check

`yarn rules:build:check` rebuilds every mirror and card file in memory and fails when a committed
one is stale, missing or has no library rule to generate it, naming each one. It fails in the same
way on a stale or stray card bundle and on a bundle no committed agent definition lists, and reports
a stale local mirror or card file without failing. It also fails on a bundle that leaves out a stem
its kind names, which a rebuild does not fix. It exists because Copilot would otherwise keep
enforcing the old wording of a rule whose library file was edited without a rebuild.

### The Reach Check

The context budget measures what reading a file loads by deriving one example path per file type
from the rules' own globs. A glob shape the derivation cannot turn into a filename, such as a brace
set, leaves its rule out of every figure, and nothing else says so. `yarn rules:reach:check` fails
on such a rule by path.

### The Workspace Binding Check

A glob cannot say "every reusable package" or "every workspace built on NestJS", so a rule bound by
a sub-type, a framework or a dependency lists its workspaces by path, and a workspace that moves or
joins that basis would go without the rule unnoticed. `yarn workspaces:globs:check` reads the
expected workspaces from the manifests and fails on a committed rule whose `paths` miss one or reach
one outside the basis, and on a path token whose members drift from the manifests, as
[Path Tokens](./frontmatter.md#path-tokens) describes. A local rule's finding is reported and fails
nothing.

### The Mirror Ceiling Check

Copilot code review reads, for each changed path, every mirror whose `applyTo` matches it and that
is not excluded from code review, and a set that grows past what a review can read makes the review
fail across the repository with no message naming the rule that tipped it over.
`yarn rules:mirror-ceiling:check` totals the mirror bytes matched by each tracked path and fails on
every path over `CopilotMirrorCeilingBytes`, reporting paths with the same matched mirrors once. A
rule Copilot does not review, whose mirror is excluded from code review, a local rule and an
agent-only rule have no mirror a review loads, so none of them counts. The ceiling is a provisional
measurement of the largest set the repository had when the check landed, so a mirror added later
must fit beneath it.

## Where the Checks Run

The checks are enforced in CI and can be enforced earlier, and only the point nearest the author's
edit is advisory. A reminder fires at the first edit to a rule in a session, the schedule can run
the scripts at a commit and a push, and CI always runs them, so a divergence that survived the
reminder fails before it merges:

```text
edit a rule file ───▶ the parity reminder names what the other faces owe       advises, never blocks
commit or push ─────▶ the validators check may run the scripts                 per the machine's settings
pull request ───────▶ the static CI job runs them as one step each             fails the job
```

The parity reminder is a hook that fires on a session's first edit to any face of a rule and names
what the rule's other faces owe. The schedule's `validators` check lists the scripts and can run
them at a commit and at a push, and [Check Schedule](../../workflows/checks/schedule/index.md) holds
each cell's default.

## What a Finding Does

A committed finding fails the run. A finding in a local rule is printed beneath the verdict and
fails nothing, because a local rule binds one machine, so a defect in it costs that machine alone.
[Local Rules](./local-rules.md) describes the corpus, and a tracked file that carries the local
marker is a committed error, since it would otherwise escape both sets of checks.
