# docs-plan-status

The `docs-plan-status` skill reports where a committed plan stands, judged against the code on the
base branch and the open and draft pull requests, and changes nothing: it edits no page and writes
nothing to GitHub. It judges against the code because an unticked box does not show that work is
missing, and a ticked one does not show that the work still holds. Writing the report's verdicts
into the plan, and the issue reorganization the report proposes, are
[docs-syncing-plan](./docs-syncing-plan.md)'s.

## Sections

1. [Division of Work](#division-of-work): what the script decides and what each agent judges
2. [Depths of a Report](#depths-of-a-report): what a quick run and a full run judge
3. [Which Pull Requests and Issues Relate](#which-pull-requests-and-issues-relate): how the report
   finds work the plan names and work it does not
4. [Which Items Are Judged](#which-items-are-judged): the items a full run sends to a judge
5. [A Reused Run](#a-reused-run): what a run directory keeps between reports

The commands and their order are in the skill's own instructions at
`.claude/skills/docs-plan-status/SKILL.md`. Both skills run one command,
`yarn workspace @tooling/agents docs-syncing-plan`, and one report model.

## Division of Work

Everything with one right answer is a model in `tooling/monorepo/src/model/plans/` that the script
runs, and an agent only judges what needs reading. The diagram shows what passes between them in a
full run, where a quick run skips the two judging rounds:

```text
plan pages ─┐
base commit ─┼─► script: facts ─► judge briefs ─► plan-item-judge ─► verdict files
GitHub ─────┘                                                              │
               refute briefs ◄── script ◄──────────────────────────────────┘
                     │
                     ▼
               plan-item-judge (refute) ─► script ─► analysis brief ─► plan-analyst
                                                                           │
                                          report.md ◄── script ◄───────────┘
```

The script reads GitHub for the run, so no agent reads the tracker or explores the plan. A judge
receives a small batch of items, with each named path already marked as present or missing on the
base and the recent commits that touched it. The `plan-analyst` receives one brief for the whole
run, and its verdict file is validated against it: a file naming an item, a page, an issue or a pull
request the brief does not list is refused whole.

The analyst returns four judgments, which the report renders under their own headings:

1. **Related work**: which unlinked candidates relate to the plan, and why
2. **Coverage**: for each page, the open items no open issue's body asks for, grouped into proposed
   issues, since an open issue on a page does not cover every item on it
3. **Reorganization**: for each partly done issue, how it narrows and splits, or the pull request
   that flags it instead
4. **Next work**: the pages ranked by what can start now, with a reason each

Where no analysis verdict exists yet, the report falls back to the script's own coverage and its
sort of next work, and its header says so.

## Depths of a Report

A quick run, the default, collects the facts and runs the analyst, and trusts the plan's checkboxes,
which its header states. A full run, `--full`, also judges items against the code and refutes each
proposed verdict before the analysis:

| Depth | Judges items against the code | Refutes      | Analyst | `sync` accepts it |
| ----- | ----------------------------- | ------------ | ------- | ----------------- |
| Quick | No                            | No           | Yes     | No                |
| Full  | Yes                           | Yes, on Opus | Yes     | Yes               |

The refute round runs the `plan-item-judge` agent on Opus at medium effort, a stronger reader than
the judging round, because a tick it fails to refute is written into the plan.

## Which Pull Requests and Issues Relate

The report separates the work a plan links from the work it does not. An open or draft pull request
relates to the plan where any of these holds:

- it changes a page of the plan, or a file that an open item names
- its title or body names the plan's path or an issue the plan names
- it closes an issue the plan names

Each one is reported with its own base, and no merge is simulated: stacked branches carry copies of
each other's commits, so a combined tree says what no branch holds. An issue is gathered where a
page names it, where its body names the plan's path, where it is a sub-issue of one of those, or
where it sits in the plan's milestone.

### Unlinked Candidates

The report also searches for issues and pull requests the plan never names:

- **Issues**: a search over the plan's title, its phase titles and the directories and file names
  the plan names anywhere, folded into a few combined queries, reading open and recently closed
  issues
- **Pull requests**: among the open ones already read, those that change a directory the plan names
  or share words with a phase title

The pool is capped, and the report says when the pool, the search terms or a search's results were
cut. A shared directory or word only makes a candidate: the analyst decides which candidates relate,
and the report lists those under their own heading with the reason.

## Which Items Are Judged

A full run judges the unticked items of the phase pages and of single-file plans, together with a
ticked item that names a path gone from the base. `--ticked all` judges every ticked item, and
`--ticked none` none. A decision register, an open-item register and a research page hold no Done
When list, so their boxes are never judged.

## A Reused Run

A run directory records the run, its briefs and its verdict files, so the report is reproducible
from it. Running the report again on the same directory keeps every verdict while the base commit is
unchanged, and reads the GitHub facts again. A moved base is refused, and so is `--full` over a
directory that holds a quick run. Where the issues or pull requests read from GitHub changed since
the analysis was written, the analysis is stale and is run again on a refreshed brief, while the
judges' verdicts stand.
