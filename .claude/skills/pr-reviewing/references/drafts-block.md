# The Drafts Block

A review reader's report ends with a drafts block, which restates each finding of its `## Findings`
in typed form. The `pr-reviewing:reader-drafts` command writes the review's rules and lens sets from
those blocks, numbering and rating each draft in code, so the session never retypes a reader's
finding. Three readers write the block: the `pr-reviewer`, the `pr-rule-reviewer` and the
`pr-lens-reviewer`. The `pr-reviewer` also reads the block of each `pr-lens-reviewer` it launched.
The `feedback-triager` ends its report with a `## Drafts` block too, whose `correctness` list and
fields its own definition sets.

## The Block's Place and Shape

The block is the report's last section and holds one object:

- **The heading is `## Drafts`**, and the section holds exactly one fenced `json` block and nothing
  else. The command refuses a report with no block under the heading, or with more than one.
- **The object is `{ "rules": [...], "lenses": [...] }`.** A list with no draft is an empty list,
  never a missing key.

### One Block per Pull Request for a Shared Reader

A reader that serves several pull requests in one run writes one block per pull request in place of
the single `## Drafts` section:

- **Each block sits under its own `## Drafts: #<n>` heading**, in the order the prompt names the
  pull requests.
- **Each block holds that pull request's drafts alone**, and reads `{ "rules": [], "lenses": [] }`
  where the pull request has no finding.
- **The command writes each pull request's sets from its own block**, and refuses a block for a pull
  request the prompt did not give the reader.

## What Each Reader Puts in the Block

Each reader fills its own list, and three fields take a value that depends on the reader:

| Reader             | `rules`                                                                  | `lenses`                                                                                            | `sources` identity                                                       | `verdict`                                                     | `rule`                                            |
| ------------------ | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------- | ------------------------------------------------- |
| `pr-reviewer`      | Every finding of its own pass, convention and correctness findings alike | Every focus-area finding it kept, from a lens it ran inline or from a lens reviewer's `lenses` list | `pr-reviewer` for its own pass, the focus area's name for a lens finding | The STEP 4 verdict, or `unrefuted` where no refuter ran on it | Present where the finding rests on a rule or page |
| `pr-rule-reviewer` | Every draft, the test reviewer's included                                | Empty, since a focus-area finding is the `pr-reviewer`'s to draw                                    | The reader name, such as `slice-2` or `tests`                            | Always `unrefuted`                                            | Always present                                    |
| `pr-lens-reviewer` | Empty                                                                    | Every draft                                                                                         | The name of the focus area it ran                                        | Always `unrefuted`                                            | Present where a rule covers the finding           |

A `pr-rule-reviewer` and a `pr-lens-reviewer` write `unrefuted` because no refuter runs on their
findings before they return them. The `pr-reviewer` carries the draft of each lens finding it kept
from that lens reviewer's block into its own, so its block agrees with its `## Findings`.

## The Block Agrees With the Findings

The block and `## Findings` describe the same findings:

- **One draft per finding**, with the same anchor and claim, and on the `pr-reviewer`'s the same
  verdict.
- **A finding carrying a `Leave out:` line takes a draft too**, since only the developer leaves a
  finding out.
- **A drafted finding in the `pr-reviewer`'s `## Notes` takes no draft**, because the session
  carries a note through a file of its own.
- **A draft never carries an `id` or a severity**, because the command numbers each draft and rates
  it in code. The command refuses a draft that carries an `id`.

## The Fields of a Draft

A draft carries these fields:

- `kind`: `finding` for a claim about the code, `question` for something the author needs to answer,
  `note` for an observation that asks for no action, and never `proposal`. A reader reports a larger
  rethink as a proposal candidate in its report, never as a draft.
- `path` and `line`: the finding's `file:line` on the right side of the diff. `line` is omitted on a
  finding about a whole file, and a finding about no file carries path `.`.
- `summary`: one line stating the finding, with no line break
- `body`: the draft comment body the finding carries in `## Findings`, never opening with a severity
  badge, since the pipeline renders the badge from the rated severity
- `sources`: an array of one entry, `{ "kind": "own", "identity": "<identity>" }`, with the identity
  the table above gives the reader and no `link`
- `affects` and `classification`: on a finding or a question, each chosen from the definitions in
  `tooling/agents/src/skills/pr-feedback/rubric.generated.md`, with `classification` left out where
  none fits. `affects` is a non-empty array of the rubric's Affects categories, every one the
  finding touches, with no repeats. The only values are `ci`, `codebase`, `cost`, `user` and
  `workflow`, and the command refuses any other, `maintainability` among them, with an error that
  lists them; it separately refuses a classification the registry does not hold.
- `rating`: on a finding or a question that describes a defect, an object `{ impact, likelihood }`
  holding the impact (`critical`, `high`, `medium`, `low` or `none`) and the likelihood (`certain`,
  `likely`, `possible` or `rare`) the reader assessed, where `low` is an impact and never a
  likelihood and the command refuses any other value. The `pr-reviewer` revises it by STEP 4 where a
  refuter ran. A convention, style or organization finding carries none.
- `floors`: on a finding or a question, always present, listing the floor classes from the rubric
  that apply and `[]` when none applies
- `rule`: on a finding or a question, the rule or page the finding rests on, present as the table
  above sets for the reader
- `authority`: on a finding or a question, the authority the finding carries, `repo` or
  `preference`, and never `request`; a finding whose `failingInput` is true is typed `repo`, because
  a draft that types `preference` and sets `failingInput` is refused as invalid
- `verdict`: on a finding or a question, the value the table above sets for the reader
- `failingInput`: on a finding or a question, true only where the finding names a concrete input,
  state or sequence of events on which the code fails, and false for a general worry, a style
  preference or a claim about what could be clearer
- `suggestion`: the exact code that replaces the lines the comment is anchored to, as it would sit
  in the file, and never prose. The review posts it in a GitHub `suggestion` fence, and its Apply
  button writes it over those lines. A fix that is not a replacement of exactly those lines is
  described in the body, and `suggestion` is omitted
- `questionable`: one line saying why, only on a finding the reader reports but could not establish,
  and omitted otherwise

A draft never carries `relation`, which only a `feedback-triager` writes, or `relationToLead`, which
the session sets once it writes the review's lead section.
