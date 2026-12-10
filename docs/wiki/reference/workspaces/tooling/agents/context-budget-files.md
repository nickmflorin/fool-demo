# Context Budget Files

This page describes the two files at the repository root the context budget reads and writes: the
hand-authored `context-budget.config.yaml`, with every key it accepts, and the machine-written
`context-budget.ledger.yaml`, with every figure it records. Running the checker is
[Context Budget Checker](./context-budget.md).

## The Two Files

Both sit at the repository root, and the split is authorship. One is written by a person and read by
the checker; the other is written by the checker and read by a reviewer.

```text
context-budget.config.yaml   hand-authored: what is bounded, if anything, and when a figure is flagged
context-budget.ledger.yaml   machine-written: the figures the last recording run measured
```

The ledger is never hand-edited, and it sits in `.prettierignore`: a formatting pass would put it
permanently at odds with what the checker writes, and every run would then report drift the diff
cannot explain. It is committed on `main` alone, by the workflow
[How the Ledger Reaches `main`](./context-ledger-workflow.md#how-the-ledger-reaches-main) describes,
and never on a branch.

## The Configuration File

Every key has a default, so the file is valid at any degree of completeness, empty included. The
file's whole shape is:

```yaml
# Whether the budget does anything at all. Optional, defaults to true, so this key only ever has to
# be written to turn it off. False stops every invocation before it measures or writes anything.
enabled: true

# The measurements that are bounded. Every entry is optional, and so is this whole block: a
# measurement with no entry here is measured and recorded, and never flagged. A figure that passes
# its limit is printed as a warning, and only plan-tier's fails anything: `yarn rules:check`.
limits:
  always-on:
    limit: 10000 # A positive integer, in tokens. Required within an entry.
  universal:
    limit: 10000
  per-file-type:
    limit: 78000
  total:
    limit: 100000
  plan-tier:
    limit: 52000
  plan-start:
    limit: 70000
  plan-start-with-signals:
    limit: 76000
```

The table gives each key's type, its default and what it does:

| Key                          | Type                     | Default  | Effect                                                                                   |
| ---------------------------- | ------------------------ | -------- | ---------------------------------------------------------------------------------------- |
| `enabled`                    | boolean                  | `true`   | Whether the budget runs at all. False stops every caller before it measures or writes.   |
| `limits`                     | object                   | `{}`     | The bounded measurements. Absent means nothing is bounded.                               |
| `limits.<measurement>`       | object                   | _absent_ | One bounded measurement. Absent means that measurement is tracked and never flagged.     |
| `limits.<measurement>.limit` | positive integer, tokens | -        | The ceiling. Required inside an entry: an entry without one is a read error, not a zero. |

`<measurement>` is one of the names `ConfigKeys` declares in
`tooling/monorepo/src/config/context-budget.mts` (`always-on`, `universal`, `per-file-type`,
`total`, `plan-tier`, `plan-start` and `plan-start-with-signals`), spelled as
[ai/context-budget.md](../../../ai/context-budget.md) defines them. They are hyphenated because the
checker prints the key beside a figure that passes its limit, so the name in the terminal is the
name to go and edit.

### `enabled: false` Is the Way Out

Setting `enabled: false` stops the budget everywhere, and it is the only key that does.
`yarn context-budget:report` and `yarn context-budget:record` each warn and exit zero before
measuring anything, so the ledger is left exactly as it was found; `yarn context-budget:compare`
reports nothing, so no new pull request comment is posted, and an existing one is rewritten to say
the pull request no longer moves the corpus.

```yaml
enabled: false
```

`--record` does not override it, and neither does anything else: a switch some invocation ignores is
not one anybody can rely on in the moment they reach for it.

It defaults to `true` so that nothing has to declare it while the budget is wanted. The key exists
for the case where the measurement itself has become the problem (a derivation gap leaving the
figures wrong, a corpus change nobody can record), and the alternative to having it is deleting the
CI step under pressure.

### A Limit Warns, and `plan-tier` Fails `rules:check`

A limit is `{ limit: <positive integer> }` and nothing more. A figure that passes it is printed as a
warning line by `yarn context-budget:report` and `yarn context-budget:record`, which exit zero
regardless, so no limit fails a budget command. `plan-tier` is the exception everywhere else:
`yarn rules:check` measures the tier and fails while it passes its limit, so a passed `plan-tier`
limit fails CI's `static` job and the local `validators` check. With `enabled: false`, or no
`plan-tier` entry, `rules:check` reports nothing for it. No key sets what a passed limit does, at
the top level or on a limit: the schema is strict, so a file carrying an `on-exceed` key is a read
error.

```yaml
# Read error: `on-exceed` is an unrecognized key, at the top level and inside a limit alike.
on-exceed: error

limits:
  always-on:
    limit: 10000
    on-exceed: warn
```

### The Shipped Policy Bounds the Plan Tier Alone

The committed file bounds one measurement:

```yaml
enabled: true
limits:
  plan-tier:
    limit: 65000
```

`plan-tier` is bounded because every design document pays the whole tier at its start, so raising
the limit is the edit that says a rule added to the tier earns its place. The limit sits a little
above what the report measures for the tier.

Every other measurement is unbounded, and that is the default posture rather than a gap waiting to
be filled. A limit that fails nothing is a warning line every run repeats until readers stop seeing
it, and a limit that fails the build is raised under deadline rather than with the evidence in hand.
The record stands where a gate would: every pull request that moves the corpus gets a comment naming
the figures it moves, so the cost of a change arrives on the page a reviewer is already reading, at
the moment they can still act on it.

Add a limit when a measurement is one somebody is prepared to defend.

### What the Schema Rejects

The file is validated with a zod schema on read, and every object in it is closed. Optionality is
exactly what makes that strictness load-bearing: read leniently, a misspelled `per-file-types` would
be indistinguishable from a measurement deliberately left unbounded, so the limit somebody wrote
would never fire again and nothing would ever say so. Each input the reader can hand it meets one
outcome:

| Input                                          | Outcome                                                      |
| ---------------------------------------------- | ------------------------------------------------------------ |
| The file is absent                             | Throws, naming the file and the directory it was looked for. |
| The file is empty, or only comments            | Valid. Every default applies, so nothing is bounded.         |
| An unrecognized key, at any level              | Read error, listing the offending key's path.                |
| A limit entry with no `limit`                  | Read error. It is not read as an unbounded measurement.      |
| A `limit` that is zero, negative or fractional | Read error.                                                  |
| An `on-exceed`, at the top level or in a limit | Read error, as an unrecognized key.                          |

A read error names every offending key at once rather than the first one, so a file with three
problems takes one run to fix rather than three. The schema is in
`src/context-budget/load-config.mts`.

## The Ledger File

The ledger records every measurement, the floor every turn pays, and the whole per-file-type table:

```yaml
measurements:
  always-on: 9012
  per-file-type: 89313
  plan-start: 61204
  plan-start-with-signals: 66890
  plan-tier: 47318
  total: 108106
  universal: 8685
per-turn-floor: 17696
types:
  tsconfig.json:
    rules: 1
    scoped-tokens: 2703
    turn-tokens: 20399
```

Each ledger key holds one figure or one file type's figures:

| Key                          | Type                 | Holds                                                                                |
| ---------------------------- | -------------------- | ------------------------------------------------------------------------------------ |
| `measurements.<measurement>` | non-negative integer | What that measurement came to, in tokens. Every measurement is always present.       |
| `per-turn-floor`             | non-negative integer | The always-on and universal tiers together: what a turn pays before it reads a file. |
| `types.<path>`               | object               | One representative path per file type the corpus targets.                            |
| `types.<path>.rules`         | non-negative integer | How many scoped rules that path attaches.                                            |
| `types.<path>.scoped-tokens` | non-negative integer | What those rules cost, the floor excluded.                                           |
| `types.<path>.turn-tokens`   | non-negative integer | What a turn touching that path pays in total: the floor plus `scoped-tokens`.        |

Three choices in the ledger's shape are load-bearing, and each answers a way the file could have
been less useful:

- **Every type carries both its total and its own contribution**, because the headline figure is
  mostly not about the type. In the example ledger, `tsconfig.json` costs 20,399 tokens and only
  2,703 of them are its own, the remaining 17,696 being the floor charged identically to every row,
  so the total alone misreads as the weight of the file type. `scoped-tokens` is derived by
  subtracting the floor rather than measured on its own, so the two components always add up to the
  figure printed beside them.
- **The floor is recorded rather than left to be added up**, because it is rounded once over the sum
  of its tiers and so can differ by one token from adding the rounded figures. Every file type's
  cost is built on the floor, so the ledger states the number the checker actually used.
- **Types are keyed and sorted by path, and there is no `measured-at` field.** Sorting by cost would
  make a file type overtaking another reorder the whole file into an unreadable diff, and a
  timestamp would dirty the ledger on runs where no figure moved, and an unchanged file is the
  signal the drift check reads.
