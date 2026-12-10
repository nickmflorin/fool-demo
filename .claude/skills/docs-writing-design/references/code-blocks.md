# Code Blocks in a Design Document

A code block in a design document states a contract the work will honor, and never the
implementation that honors it. The requirements, the size limit, the one home of each contract, the
`// open: D4` marker and the table of what each kind carries are
`.rule-library/documentation/design-documents/code-blocks.md`, argued in
`docs/wiki/practices/documentation/design-documents/code-blocks.md`. Diagrams are
`.rule-library/documentation/diagrams.md`. This page adds what the rule leaves to the writer: the
plan parts its table does not name, and the examples a writer checks a block against.

Every example on this page is invented, because this page is not a design document. The examples
quote a page's block inside a `text` block, so that this page draws no language's code rules.

## The Plan Parts the Rule's Table Does Not Name

Two optional plan parts carry code on the terms of a kind the table does name:

| Part                     | Carries code as                                                   | Never carries                |
| ------------------------ | ----------------------------------------------------------------- | ---------------------------- |
| `architecture.md`        | A spec does, for the flows, layers and contracts that span phases | A contract a phase page owns |
| A page under `research/` | A spike does: the commands that ran and their real output, dated  | A proposed design            |

## A Contract Against a Body

A block shows the shape a reader needs and stops there:

```text
Correct: a phase page's `typescript` block holds the contract the phase adds, and the one undecided
part is marked by its decision.
  export interface ExportRequest {
    readonly accountId: AccountId;
    readonly range: DateRange;
    readonly format: 'csv' | 'xlsx'; // open: D3 decides whether xlsx ships in this phase
  }
  export declare function requestExport(request: ExportRequest): Promise<ExportJob>;

Disallowed: a phase page's `tsx` block holds the whole export button, its state and its class names,
a second copy of code that review sees elsewhere and that goes stale on landing.
  export const ExportButton: FC<ExportButtonProps> = ({ accountId }) => {
    const [isPending, setIsPending] = useState(false);
    return <button className="rounded-md px-3 py-2" disabled={isPending}>Export</button>;
  };
```

## One Home for a Contract

The page that adds a contract shows it, and a later page links to that page:

```text
Correct: the phase that adds the type shows it, and the next phase links to it.
  The importer reads the `ExportRequest` shape that [phase 2](./02-request-model.md) adds.

Disallowed: the next phase copies the block, and the two copies drift once phase 2 lands.
  The importer reads this shape:
    export interface ExportRequest { readonly accountId: AccountId; readonly range: DateRange }
```

## A Command Belongs to a Spike Alone

A spike's blocks record what happened, so it is the one kind where a command belongs. A plan's
blocks never carry the commands that check its work, which `plan-content` rules out as plan work:

```text
Correct, in a spike: the command that ran and what it printed, dated.
  (Mar 06 2027) Exported 50,000 rows in 41 s:
    $ yarn workspace exporter bench --rows 50000
    rows=50000 elapsed=41.2s peak_rss=312MB

Disallowed, in a plan phase: the commands that check the phase.
  yarn workspace exporter typecheck
  yarn workspace exporter test
```

## Choosing a Language Tag

The tag is `typescript` or `tsx` for TypeScript, never `ts` or `js`. Since the
`design-document-rules` hook holds a write on the code rules of every language a document's blocks
use, a writer draws a tree or a diagram in a `text` block and adds a programming language only where
a contract needs it:

```text
Correct: the phase's tree is a `text` block, and its one signature is the page's only `typescript`
block, so the write is held on the TypeScript rules alone.

Disallowed: the tree is tagged `bash` and a config shape `python`, so the write is held on three
families for a page that proposes TypeScript.
```
