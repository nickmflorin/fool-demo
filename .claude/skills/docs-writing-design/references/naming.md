# Naming a Design Document

The naming requirements are set by `.rule-library/documentation/design-documents/document-names.md`,
which argues them in `docs/wiki/practices/documentation/design-documents/document-names.md`. This
page is the summary a skill reads before it names an entry, and the rule wins wherever the two
differ.

## The Name of a Zone Entry

A zone entry is a file or folder directly inside `plans/`, `specs/`, `adr/` or `spikes/` under
`docs/engineering-journal/`. Its name is a subject followed by the date it was written:

```text
<subject>-<Mon><DD><YYYY>        a folder entry, such as a folder plan
<subject>-<Mon><DD><YYYY>.md     a file entry, such as a spec or an ADR

subject   lowercase hyphen-case, starting with a letter
Mon       Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec, matched with exactly this case
DD        01 to 31, always two digits
YYYY      four digits, and the date is a real calendar date
```

The subject comes first so that a zone sorts by subject. These four constraints hold the subject:

- **No leading date**: the subject never opens on a timestamp or a date
- **No kind suffix**: the subject never ends in `-design`, `-plan` or `-spec`, since the zone
  already names the kind
- **Unique in its zone**: no two entries in one zone share a name, ignoring case
- **No numbering**: an ADR carries no sequence number

```text
Correct: the subject leads, and the date closes the name.
  plans/order-export-Mar042027/
  specs/order-export-Mar042027.md
  adr/one-export-per-account-Mar112027.md

Disallowed: an epoch prefix, an ISO date prefix, a kind suffix and a lowercase month.
  plans/1804243200-order-export/
  plans/2027-03-04-order-export.md
  specs/order-export-design-Mar042027.md
  adr/one-export-per-account-mar112027.md
```

A plan and its spec link to each other from their opening pages. Nothing pairs them by name, so the
two may carry different subjects or dates.

## Names Inside a Plan Folder

A page inside a plan folder takes one of three shapes:

| Where the page sits | Its name                                                 | Example                          |
| ------------------- | -------------------------------------------------------- | -------------------------------- |
| `phases/`           | `NN-<slug>.md` or `NN-M-<slug>.md`, `NN` two digits      | `02-1-csv-writer.md`             |
| `research/`         | `<subject>-<Mon><DD><YYYY>.md`, as a zone entry          | `export-row-limits-Mar062027.md` |
| Anywhere else       | The part's fixed name, with no date and no leading digit | `decisions.md`, `roadmap.md`     |

`index.md` and `README.md` are exempt everywhere, and so is everything under
`docs/engineering-journal/imports/`. A new page added inside an older folder follows these in-folder
names, whatever the folder itself is called.

## Older Names

Entries that predate the convention are listed by path in a closed list under
`tooling/monorepo/src/config/`, and a listed path keeps its name. A skill never renames one, since a
rename is a change of its own, and a new entry never copies an older one's shape.

## Where the Name Is Enforced

The scaffold prints a conforming name, so a skill that scaffolds never composes one by hand. Three
mechanisms hold the name:

- **`docs-writing-design:scaffold`**: takes the subject and appends the date from the clock
- **The `design-document-rules` hook**: denies a write that creates a misnamed entry
- **`docs:journal:check`**: reports a misnamed entry, a listed path that no longer exists, and a
  case-insensitive collision, in CI
