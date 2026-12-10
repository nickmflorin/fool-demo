<!-- Rule-sync: 0983671c1325 -->

# Zones of Responsibility

A package (reusable, UI or tooling) encodes only what it can decide from inside its own box. A value
that the consumer around it also has to know is the consumer's decision, and the package receives it
as input rather than declaring it.

## Content

This page's rule binds every package, and it is easy to read as a UI rule because the examples are
components: a shared rail, a breakpoint, a label. A tooling package that hard-codes the path of a
workspace it is run against, or a reusable client that declares the timeout the application promises
its users, has made the same mistake in a different domain. What the three sub-types share is a
consumer they cannot see, and that is what the rule is about. The rule does not reach a test file: a
`*.test.*` or `*.spec.*` file is outside it.

A package boundary is a boundary of knowledge. A package sees its own inputs (the props it is
handed, the arguments it receives, the width it was given) and nothing else: not the window it will
be rendered in, not the routes of the application that imports it, not the words that application
shows its users. Every constant it declares is a decision made with only that knowledge, and a
decision that turns on something outside the box has been made by the wrong party.

[Dependency Direction](../../dependencies/dependency-direction.md) governs which way an edge in the
workspace graph may point, and the checks there enforce it. This page governs what may travel along
an edge that already legitimately exists, and nothing enforces it. A decision sitting in the wrong
package travels an edge nobody would question, compiles in every workspace, passes every suite, and
is discovered months later as behavior that matches nothing written down.

### What Belongs Here

This page sets which package owns a value (a constant, a threshold, a breakpoint, a piece of copy)
and the test that decides it, explains why a misplaced value is invisible to the toolchain, and
shows how a shared component takes a decision from its consumer without learning the consumer's
vocabulary.

### What Does Not

Three neighboring subjects have pages of their own:

- **Whether one package may depend on another at all**:
  [Dependency Direction](../../dependencies/dependency-direction.md)
- **How a component merges the classes it is handed**:
  [The className Prop](../../../code-quality/react/class-name.md)
- **Whether a value should be a named constant in the first place**:
  [Values](../../../code-quality/style/commenting/jsdoc/extraction/values.md)

Which workspace a whole module belongs in is a prior question, and it is answered per workspace
rather than on this page, in the `## Boundary` section of each page under
[Reference → Workspaces](../../../../reference/workspaces/index.md), which
[Adding a Workspace](../../adding-a-workspace.md) defines. Read a workspace's boundary before
creating a module in it; this page governs what a module already placed may know.

## The Own-Box Test

One question settles where a value lives, asked before it goes into a package: **must the consumer
know the same value?** If it must, the value is the consumer's, and the package takes it as input.
If the package can decide it from what it was handed and nothing the consumer does depends on it,
the value is the package's own.

The two answers can sit one line apart, which is what makes the test worth stating rather than
assuming. Take a navigation rail shipped from a shared UI package. Its padding steps up as it is
given more room, and it reads its own width to decide when:

```tsx
// Correct: a container query reads the width the rail was given. Nothing outside the rail has an
// opinion about what the rail does with its own interior, so the thresholds are the rail's to set.
'px-1 @min-[240px]/rail:px-1.5 @min-[280px]/rail:px-2';
```

The same rail also hides itself below a viewport width, so that a drawer can take its place on a
narrow window:

```tsx
// Disallowed in a package: a viewport query reads the window. The application decides its
// own layout at that width (where its page gutters change, where its content measure changes)
// and it will name the same number in every one of those places. The rail's copy is one more copy
// that none of the others can see.
'hidden min-[960px]:block';
```

Both are numbers, both are breakpoints, and both live in a component that ships to several
applications. The line between them is not the syntax. `240` and `280` answer to the rail's own box:
the rail was handed a width, and it is the only thing positioned to say what to do at that width.
`960` answers to the application's window, which the rail never sees and which every other part of
the application's layout is also arranged around. So the first pair is the package's, and the second
is a consumer decision that happened to be written in the package.

The test is not "no numbers in a package". That reading would delete the container queries along
with the viewport one, and what it removes is exactly the knowledge the package is entitled to. The
test is whose knowledge the number encodes.

## Why Nothing Catches a Value Duplicated Across Packages

Inside one workspace, a value stated twice is usually found. A type refers to both, a test renders
both, or a reader sees both while scrolling one directory. None of that survives a package boundary:

- **No type error**: both copies are a `string` or a `number`, and neither references the other, so
  there is no declaration either one could be checked against
- **No test**: each workspace's suite passes against its own copy, and neither suite has any reason
  to import the other's
- **No proximity**: the edit that breaks the pair happens in a different package from the one that
  reveals it, usually in a different session, by someone who never opened the other file

So the copies drift, and the drift surfaces as behavior nobody can trace back to an edit: a rail
that appears one pixel before the gutter it was supposed to change with, on one viewport width, with
both files reading exactly as their authors intended.

The absence of any check is also why placing a value cannot be delegated to tooling. No lint rule
compares a literal in one workspace against a literal in another, and writing one would mean
teaching it which pairs of literals are supposed to agree, which is the knowledge this page exists
to place correctly in the first place.

## Consumer Decisions That Recur in Packages

Six kinds of value are consumer decisions that read, at the moment of writing one, as though they
were shared infrastructure:

| The value                                    | Belongs to the consumer because                      |
| -------------------------------------------- | ---------------------------------------------------- |
| Viewport widths and breakpoints              | The window is the application's layout               |
| Page ids, route shapes and path builders     | The router is the application's                      |
| Product wording, labels and empty-state copy | The dictionary and its locales are the application's |
| Gutter, measure and spacing scales           | They are set against the app's own type and chrome   |
| Which surfaces a control appears on          | The app composes the surfaces                        |
| A limit the app also promises to its users   | The promise is the app's to make and to keep         |

The common thread is that each has a correct answer only relative to something the package cannot
see. A gutter scale is right or wrong against a particular type scale and a particular set of
chrome; a package has neither, so what it would be encoding is one consumer's answer, promoted to a
default the next consumer inherits without being asked. A request timeout in a shared client is the
same shape in a different domain: if the application tells its users that a request gives up after
thirty seconds, the number is a promise the application made, and the client that declares it has
taken custody of a promise it cannot keep.

A package may still name the **slot** (a prop, a `className`, an option, a token whose value the
consumer supplies). Naming the slot is the package doing its job. Answering is the part that belongs
somewhere else.

## The Fix Removes a Prop Rather Than Adding One

Once a value is found to be the consumer's, the instinct is to keep the concept in the shared
package and add a prop through which the consumer passes the value in. Adding the prop reads as
moving the decision out, and it is not. The package still owns the vocabulary (the enum of
breakpoints, the code that resolves a breakpoint into classes) and still has an opinion about the
window. What has moved is one argument.

```tsx
// Disallowed: the shared rail still knows what a breakpoint is and still resolves one into
// classes. The consumer has been handed a choice between the rail's opinions, not the decision.
<NavigationRail railBreakpoint={RailBreakpoint.Wide} />
```

The surface a component already exposes is where the decision arrives. Visibility at a viewport
width is placement (where the component sits in the application's layout, and whether it appears at
all), and placement is the caller's to decide through `className`, which the component merges and
never interprets:

```tsx
// Correct: the consumer supplies the classes that decide when the rail shows. The rail keeps only
// the merge, and the breakpoint enum leaves the package along with the prop.
<NavigationRail className={RailVisibilityClasses[RailBreakpoint.Wide].rail} />
```

So the fix deletes `railBreakpoint` and the enum behind it from the package rather than adding
anything, and the component ends up knowing less.
[The className Prop](../../../code-quality/react/class-name.md) governs how the component merges
what it is handed, and the two rules meet here: the caller owns placement, and a breakpoint deciding
whether a component appears at all is placement in its most literal form.

## Move the Guarantee, Never Drop It

A value resolved inside a package is usually buying something real, and most often it is that two
related values cannot disagree: the rail hides at the same width the drawer's trigger appears,
because one enum member produced both. That guarantee is the reason the value looked as though it
belonged in the package, and it is the thing most likely to be lost in the move.

The guarantee does not have to be lost. It relocates to the package that now owns the value, by
declaring the related halves adjacently in one record rather than by hoisting them into a package,
and the rail and the trigger both read their classes from that record:

```tsx
// Correct: both halves of each breakpoint sit in one entry, so the rail and the trigger cannot
// drift: the same guarantee the shared enum was buying, now owned by the application.
export const RailVisibilityClasses: Record<RailBreakpoint, RailVisibility> = {
  [RailBreakpoint.Narrow]: { rail: 'hidden min-[640px]:block', trigger: 'min-[640px]:hidden' },
  [RailBreakpoint.Wide]: { rail: 'hidden min-[960px]:block', trigger: 'min-[960px]:hidden' },
};

<NavigationRail className={RailVisibilityClasses[RailBreakpoint.Wide].rail} />;
<RailTrigger className={RailVisibilityClasses[RailBreakpoint.Wide].trigger} />;

// Disallowed: two independently written strings, with nothing to stop one naming 960 and the
// other 961. Preventing that was the guarantee the shared value was buying, discarded on the way
// out of it.
<NavigationRail className='hidden min-[960px]:block' />;
<RailTrigger className='min-[961px]:hidden' />;
```

"The consumer might get it wrong" is an argument for keeping the guarantee. It is never an argument
for keeping the value, because the package was not preventing the mistake: it was preventing it in
one direction while creating a second copy that nothing prevented at all.

## Applying the Convention

Existing values convert as
[Change Scope](../../../workflow/change-scope.md#existing-code-and-prose-convert-when-a-change-edits-them-never-in-a-sweep)
sets out.
