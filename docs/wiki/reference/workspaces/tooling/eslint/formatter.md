# The ESLint Formatter

`@tooling/eslint` ships a formatter, published as `@tooling/eslint/formatter` and held in
`src/formatter/`, that turns an ESLint result into a report a reader can act on: errors first, then
the warnings a change touched, then a condensed account of the rest.

## Where the Formatter Prints

The `eslint-all` and `eslint-changed` bins print through the formatter by default, in place of
ESLint's `stylish`. Every script that runs them therefore prints with it: `eslint`,
`eslint:changed`, `eslint:cached` and their errors and format variants. `--format <name>` still
overrides it.

| Surface                                | Output                                                          |
| -------------------------------------- | --------------------------------------------------------------- |
| `eslint-all`, `eslint-changed`         | The formatter, unless `--format <name>` names another           |
| The local-files section of a run       | `stylish`                                                       |
| CI's `--format json` run               | ESLint's JSON, unchanged                                        |
| `eslint:format:fast` (eslint-progress) | Its own output, which never uses the formatter                  |
| `mcp__eslint__lint-files`              | The tool's own output, which never uses the formatter           |
| `eslint-report <report.json>`          | The formatter, over a report saved earlier with `--format json` |

A clean run prints nothing.

## What a Report Holds

A report lists its parts in this order:

1. **Errors**: highlighted, each with its location and rule
2. **Warnings on changed lines**: the warnings on lines the change touched, each with its location,
   printed only where a changed-lines document is given, and leaving out a warning from a rule
   exempt on changed lines, which is listed under the other warnings
3. **Other warnings**: listed in full while a rule has at most the threshold of them, and condensed
   past it into one line that names the warning count, the file count and the areas, never every
   file
4. **A frequency table**: one row per rule
5. **Totals**: and, when anything was condensed, a hint that names how to drill down

An area is the first directories of a path under the run's directory, two deep by default. The
footer's count of warnings on changed lines leaves out a warning from an exempt rule too, so the
section and the count match what the gate blocks on, as
[Rules Exempt on Changed Lines](./index.md#rules-exempt-on-changed-lines) describes.

## Settings

The settings are environment variables. The defaults are `LintDigestDefaults` in
`tooling/eslint/src/formatter/defaults.mts`.

| Variable                      | Sets                                                                                                |
| ----------------------------- | --------------------------------------------------------------------------------------------------- |
| `ESLINT_SUMMARY_THRESHOLD`    | How many warnings a rule may carry before it is condensed: a count, or `none` to list every warning |
| `ESLINT_SUMMARY_EXPAND_RULES` | Comma-separated rules that are listed in full                                                       |
| `ESLINT_SUMMARY_EXPAND_AREAS` | Comma-separated areas or path prefixes that are listed in full                                      |
| `ESLINT_SUMMARY_AREA_DEPTH`   | How many leading directories name an area                                                           |
| `ESLINT_CHANGED_LINES`        | A changed-lines document; absent means plain summarization                                          |
| `ESLINT_SUMMARY_MARKDOWN`     | A file a markdown summary is appended to                                                            |

An unreadable changed-lines document prints a notice and falls back to plain summarization. Colour
follows `NO_COLOR`, `FORCE_COLOR` and whether the output is a terminal.

```bash
ESLINT_SUMMARY_THRESHOLD=none yarn workspace api eslint:changed
```

## Rendering a Saved Report

The `eslint-report <report.json>` bin renders a saved `--format json` report through the same
formatter. Its flags override the variables:

- **`--threshold`**: the condensing threshold
- **`--all`**: the same as a threshold of `none`
- **`--expand-rule`** and **`--expand-area`**: a rule or an area listed in full, repeatable
- **`--area-depth`** and **`--area-root`**: how areas are named, and the directory they are measured
  from
- **`--changed-lines`**: the changed-lines document
- **`--markdown`**: the file the markdown summary is appended to
