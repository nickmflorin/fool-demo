---
description:
  'A return is never preceded by a blank line, at any body length, and a function, a class or an
  interface spanning more than one line is set off from the statement beside it by one blank line'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'tool'
    by:
      - 'eslint:@stylistic/padding-line-between-statements'
      - 'eslint:larder/blank-line-around-declarations'
    covers: 'complete'
  - type: 'review'
    reviewers: []
    classifications: ['simplicity.consistency']
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/source-text.md -->

# Source Text

This rule sets the conventions for the text of a source file that no formatter rewrites, and a
writer satisfies them as the characters are written.

## No Blank Line Before a `return`

- **A `return` is never preceded by a blank line, at any body length.**
- **A writer extracts a body long enough to lose the reader and never separates it.**

```typescript
// Correct: the return continues the statement above it, which is the only thing it reads.
export const useIsLaneActive = (lane: NavLane): boolean => {
  const location = useLocation();
  return getPathWithoutLocale(location.pathname) === lane.path;
};

// Disallowed: the blank line makes a two-statement hook look like it has parts.
export const useIsLaneActive = (lane: NavLane): boolean => {
  const location = useLocation();

  return getPathWithoutLocale(location.pathname) === lane.path;
};
```

- **A returned JSX block is covered as a returned expression is, and the computed values run
  straight into the `return (`.**

```tsx
// Correct: the computed values and the markup consuming them are one run of statements.
export const LaneBadge: FC<LaneBadgeProps> = ({ lane }) => {
  const isActive = useIsLaneActive(lane);
  const label = formatLaneLabel(lane);
  return (
    <Badge variant={isActive ? 'solid' : 'outline'}>
      <LaneIcon lane={lane} />
      {label}
    </Badge>
  );
};

// Disallowed: the blank line splits a body whose two halves carry no independent meaning.
export const LaneBadge: FC<LaneBadgeProps> = ({ lane }) => {
  const isActive = useIsLaneActive(lane);
  const label = formatLaneLabel(lane);

  return (
    <Badge variant={isActive ? 'solid' : 'outline'}>
      <LaneIcon lane={lane} />
      {label}
    </Badge>
  );
};
```

## A Blank Line Sets Off a Function, a Class or an Interface

- **A function, a class or an interface that spans more than one line is separated from the
  statement beside it by one blank line.**
- **Where the next statement is a `return`, no blank line follows it**, since the `return`
  convention ranks first.

- **The shapes are five**: a `function` declaration, a `declare function` or overload signature, a
  `const` or `let` bound to a function or an arrow expression, a `class` and an `interface`, at
  module scope or inside a body, exported or not. An `export default` arrow or function expression
  is a function too.
- **An overload sequence may touch**: a signature directly followed by another signature, or by the
  implementation, of the same function owes no blank line, since TypeScript keeps a function's
  overloads together.
- **Every other declaration may touch its neighbor**: a `type` alias, or a `const` bound to any
  other value, needs no blank line, whatever it spans.
- **A single-line function, class or interface may touch**: the blank line is owed only where the
  declaration spans more than one line.
- **The members of an interface or an object literal are not declarations**, and keep the no
  blank-line rule `docs/wiki/practices/code-quality/typescript/types-interfaces.md` sets for them.
- **A `return` is not a declaration**: no blank line precedes it, whatever the statement above it
  spans, per _No Blank Line Before a `return`_.

```typescript
// Correct: each multi-line function is set off from its neighbor, and the constants touch.
const DefaultPageSize = 25;
const MaxPageSize = 100;

const pageSizeOf = (requested: number): number => {
  const floored = Math.max(requested, 1);
  return Math.min(floored, MaxPageSize);
};

const pageCountOf = (total: number, size: number): number => {
  if (total === 0) {
    return 1;
  }
  return Math.ceil(total / size);
};

// Disallowed: two multi-line functions touch, so the eye cannot find where one ends.
const DefaultPageSize = 25;
const MaxPageSize = 100;
const pageSizeOf = (requested: number): number => {
  const floored = Math.max(requested, 1);
  return Math.min(floored, MaxPageSize);
};
const pageCountOf = (total: number, size: number): number => {
  if (total === 0) {
    return 1;
  }
  return Math.ceil(total / size);
};
```

## What the Lint Decides

Two rules decide every case the two sections cover, each set to `error` in the shared configuration:

- `@stylistic/padding-line-between-statements` holds the first section, as `never` before a
  `return`.
- `larder/blank-line-around-declarations` holds the second, over exactly the shapes above.
- Both have a fixer, which inserts or removes the blank line at `Stop` and at a commit, so a case is
  left to it.
- A workspace whose older files still break a rule grandfathers it through `withGrandfatheredRules`,
  which lowers it to `warn` there. A new warning on a changed line still fails the bar, as an error
  would.
- The check runner's fixer skips a grandfathered rule: a warning is reported on a changed line and
  left as written, so an edit in such a workspace never rewrites blank lines across a whole legacy
  file.
- **A grandfather entry is removed as its workspace is migrated, under that workspace's own issue.**
