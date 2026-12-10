<!-- Rule-sync: 8cef4d1d4b43 -->

# Source Text

This page sets the conventions for the literal text of a source file that Prettier does not rewrite,
and argues the two it holds: no blank line before a `return`, and one around a multi-line function,
class or interface.

## Content

Prettier owns layout. It reflows code to `printWidth`, normalizes quoting and spacing, and rewrites
whatever it decides about the shape of a statement, and a writer who reasons about any of that
spends effort the formatter makes free. What is left over is this page: the decisions that survive a
formatting pass untouched, because the formatter holds no opinion about them.

A blank line inside a function body is one of the decisions the formatter holds no opinion about.
Prettier preserves a single blank line where it finds one and produces none where it does not, so
the formatter never settles it. That makes it a convention rather than a preference a formatter
settles later, and the two lint rules below hold it, with fixers that put it right.

### What Belongs Here

This page holds the conventions about the text of a TypeScript or JavaScript file that no formatter
touches. It sets two conventions, both about blank lines: none before a `return`, and one setting
off a function, a class or an interface that spans more than one line.

### What Does Not

This page leaves out anything a checker already owns, and five neighboring subjects are covered
elsewhere:

- **Blank lines between class members**: `@stylistic/lines-between-class-members`, enabled in
  `tooling/eslint/src/configs/base/stylistic.mjs` and fixed without the writer's involvement
- **Blank lines between JSX siblings**: `@stylistic/jsx-newline`, enabled in the same configuration
  and fixed the same way
- **Line length inside a string**: [Strings](strings.md)
- **Line length inside a comment**: [Comments](commenting/comments.md)
- **What a declaration is called**: [Variable Naming](variable-naming.md)

## No Blank Line Before a `return`

A `return` is never preceded by a blank line (not in a two-line hook, and not in a long component
body).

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

The usual defense is length: a blank line gives the eye somewhere to rest at the foot of a body long
enough to need one. That argument concedes the point. A blank line inside a body marks a seam (the
lines above it do one thing, the lines below do another), and the return is not a second thing. It
is the value the lines above it were computed to produce, so separating it claims a division that is
not there. A body long enough for the reader to lose the thread is a body that wants extracting, and
inserting a blank line instead is the cheaper move made in the wrong place.

There is therefore no threshold to calibrate. A rule that applied past some number of statements
would have to name the number, and every reader would draw it differently.

### A Returned JSX Block Is Not an Exception

The convention covers a returned JSX block exactly as it covers a returned expression. A component
that computes a few values and then returns markup runs straight into the `return (`:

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

A component reads as though it had two halves (the hooks and derivations, then the markup), which is
what makes the blank line tempting in a component even where it is resisted elsewhere. The halves
are not independent. Every value above the return exists for the markup below it, and a reader who
reaches `isActive` has to carry it to the `Badge` regardless of what sits between them. The
separator adds a beat without adding a boundary.

## A Blank Line Sets Off a Function, a Class or an Interface

A function, a class or an interface that spans more than one line is separated from the statement
beside it by one blank line. Where the next statement is a `return`, no blank line follows it, since
the `return` convention ranks first. A function is a `function` declaration, a `declare function` or
overload signature, or a `const` or `let` bound to a function or an arrow expression, at module
scope or inside a body, and an `export default` arrow or function expression is a function too.
Every other declaration, and a single-line function, class or interface, may touch its neighbor.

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

The argument is the `return` convention's, run the other way. A blank line marks a seam, and two
multi-line functions are two things: each has a body a reader enters and leaves, and the blank line
is where one ends and the next begins. Without it, the closing `};` of one function and the
signature of the next sit on adjacent lines, and a reader scanning for the start of a function reads
the end of the previous one first. Class members already get this from
`@stylistic/lines-between-class-members`; the convention gives a module's functions, classes and
interfaces the same separation.

The convention is limited to multi-line functions, classes and interfaces because they are the ones
with a body a reader enters. A multi-line constant, such as an object literal or a long call, reads
as one value however many lines it takes, and a `type` alias reads as one type, so neither owes a
blank line. A one-line function, class or interface has no body to enter either, and a run of them
reads as a list.

An overload sequence is the one pair of functions that may touch. TypeScript's convention keeps a
function's overload signatures together and directly above its implementation, and a blank line
between them would split one function into several, so a signature directly followed by another
signature or by the implementation of the same function owes no blank line. A signature followed by
a function of another name is two functions, and owes one.

The convention stops at declarations. The members of an interface or an object literal are not
declarations, and they keep the no-blank-line form
[Types and Interfaces](../typescript/types-interfaces.md) sets for them. A `return` is not a
declaration either, so the convention in No Blank Line Before a `return` still holds: no blank line
precedes it, however many lines the statement above it spans.

## What the Lint Decides

Two rules decide every case the two conventions cover, each set to `error` in the shared
configuration. `@stylistic/padding-line-between-statements` holds the first, configured as `never`
before a `return`. The second is the repository's own `larder/blank-line-around-declarations`,
because the vendor rule's selectors name statement kinds rather than what a `const` is bound to, so
it cannot tell a function bound to a `const` from a multi-line object literal. The custom rule
covers exactly the shapes the convention names. A blank line is a fact a lint can decide from the
text alone, so neither convention is left to a reader's judgment, and no review applies them.

Both rules have a fixer, which puts both conventions in the fixer's group of
[Write Scope](../../write-scope.md): the check runner inserts or removes the blank line at `Stop`,
the pass at the end of an agent's turn where it fixes what it can over the changed files, and again
at a commit.

A workspace whose older files still break a rule grandfathers it through `withGrandfatheredRules`,
which lowers it to `warn` there, so the workspace's lint stays green while the backlog stands. A new
warning on a changed line still fails the bar, as an error would, so the lower severity excuses
nothing new. Each grandfather entry is removed as its workspace is migrated, under that workspace's
own issue.

The check runner's fixer skips a grandfathered rule. A rule at `warn` is reported on a changed line
and left as written, because `warn` is the one severity the configuration uses for grandfathering
and a fixer that rewrote it would put the blank lines right across every legacy line of the file an
agent touched, which is the sweep the grandfather entry exists to postpone.
