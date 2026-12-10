<!-- Rule-sync: 2f8509fe8636 -->

# DOM Queries

This page argues why a test reaches an element through a Testing Library query rather than by
walking the DOM, and what to do when the element a test needs has no query that reaches it.

## Content

A test reaches an element through a Testing Library query, never by walking the DOM by hand. A walk
is any reach through the tree's structure: `container.querySelector` and `document.querySelector`,
which search the markup by selector, and `.parentElement`, `.firstElementChild`, `.children` and
`.closest`, which step from one node to another by position. The `container` the render result hands
back is banned with them, because it is the rendered tree's root, and anything a test does with it
is a walk under another name.

A query and a node walk both return an element, and that is where the resemblance ends. A query
states a claim about the rendered output: this element has that role, carries that accessible name,
or is the element the test was told to look for. A walk states a claim about the shape of the tree,
which is not a thing any reader of the application can perceive and not a thing the component
promised.

The two failure modes follow from that difference, and they point in opposite directions. A walk
fails when the tree moves under it, so a refactor that changes nothing a user sees breaks tests that
were never about the structure. That false failure trains a team to treat the suite as noise. And a
walk passes when the tree is intact but the output is wrong: `container.querySelector('a')` finds an
anchor whose accessible name has been broken by a bad refactor, and reports success.

### What Belongs Here

This page sets how a test gets hold of an element: which queries to reach for and in what order, how
to scope into a subtree, when a test id is warranted, and what to do when nothing reaches the
element.

### What Does Not

Two neighboring subjects have pages of their own:

- **Which matchers the resulting assertion uses**: [Assertion Style](./assertion-style.md)
- **How suites are divided and parameterized**: [Spec Structure](./spec-structure.md)

## The Query Is Half the Assertion

`getByRole('link', { name: 'Library' })` is doing more work than it appears to. It asserts that the
element is an anchor with an `href`, that assistive technology computes its name as `Library`, and
that a reader navigating by role reaches it. A test that then asserts one class on the result has
made four claims, three of them for free.

```tsx
// Correct: the query carries the accessibility claim, so a broken name fails here rather than in
// somebody's screen reader.
expect(screen.getByRole('link', { name: 'Library' })).toHaveAttribute('data-state', 'active');

// Disallowed: the same element, reached in a way that survives every regression the query catches.
expect(container.querySelector('[data-value="library"]')).toHaveAttribute('data-state', 'active');
```

That free assertion is why the order a test tries queries in is a ladder rather than a menu. Each
rung down gives up part of it, and the lowest query rung, a test id, gives up all of it. A test id
says only that somebody labeled this element for a test.

### The Order a Test Tries Queries In

A test takes the first rung that reaches the element and never a lower one for convenience, because
every rung it passes over is a claim it could have made and did not. The ladder has four rungs:

1. **`getByRole`, with its accessible name**: the element is reached the way a reader reaches it, so
   the query itself carries an accessibility claim
2. **A landmark or region role, for a container**: `banner` for a `header`, `navigation` for a
   `nav`, `main` for a `main` and `contentinfo` for a `footer`, so a region is found by what it is
   to assistive technology rather than by its tag
3. **`getByTestId`, for an element with no role of its own**: a decorative box, a text column or a
   styling wrapper, labeled at the render site, as _Test Ids Are Legitimate, and They Are the Floor_
   argues
4. **The leaf component, rendered directly**: for an assertion about the leaf's own output rather
   than its place in a composite

#### A Landmark Role Reaches a Container

The second rung is the one a container's plain markup hides. A container looks like markup with no
meaning, so a test reaches for it by its tag, but a `header` at the top of a page is the `banner`
landmark, and the role reaches it with no test id and no walk:

```tsx
// Correct: the header is the banner landmark, so its role reaches it.
render(<SessionHeader />);
expect(screen.getByRole('banner')).toHaveClass('sticky');

// Disallowed: the same element, reached by its tag through the render result's container.
const { container } = render(<SessionHeader />);
expect(container.querySelector('header')).toHaveClass('sticky');
```

#### Rendering the Leaf Directly

The fourth rung changes what is rendered rather than how it is queried, so a test id stays the
lowest rung a query can take. It fits a fact that belongs to a leaf the composite forwards nothing
to, such as the initials a portrait draws inside a card: rendered alone, the leaf accepts the test
id the composite never passed it, and the assertion no longer depends on where the card puts it.

```tsx
interface ItemPortraitProps extends ComponentProps<'span'> {
  readonly name: string;
}

interface ItemCardProps {
  readonly name: string;
}

// The portrait draws the initials on its root, and spreads its remaining props onto it.
const ItemPortrait: FC<ItemPortraitProps> = ({ name, ...props }) => (
  <span className='portrait' {...props}>
    {name
      .split(' ')
      .map(part => part.charAt(0))
      .join('')}
  </span>
);

// The card renders the portrait and forwards none of its own props to it.
const ItemCard: FC<ItemCardProps> = ({ name }) => (
  <article>
    <ItemPortrait name={name} />
    <h3>{name}</h3>
  </article>
);

// Correct: the initials are the portrait's own output, so the portrait is rendered alone.
render(<ItemPortrait data-testid='portrait' name='Ada Lovelace' />);
expect(screen.getByTestId('portrait')).toHaveTextContent('AL');

// Disallowed: the card is rendered, and the portrait inside it is reached by a walk.
const { container } = render(<ItemCard name='Ada Lovelace' />);
expect(container.querySelector('.portrait')).toHaveTextContent('AL');
```

## Test Ids Are Legitimate, and They Are the Floor

Some elements have no role. A text column that goes `sr-only`, a box that positions an icon, a frame
that carries a width: none of them are perceivable as anything in particular, and inventing an ARIA
role to make one queryable is worse than labeling it, because it lies to assistive technology to
satisfy a test.

For an element with no role, a test id is correct, and it is **passed in at the render site** rather
than reached for afterward. Every component in the shared kit that renders a root element spreads
its remaining props onto it, so a test id is already part of the surface:

```tsx
// Correct: the frame forwards its props, so the test names the element it intends to assert on.
render(
  <RosterFrame data-testid='frame' isInset width={240}>
    <span />
  </RosterFrame>,
);
expect(screen.getByTestId('frame')).toHaveStyle({ width: '240px' });

// Disallowed: the same element, reached afterward through the render result's container.
const { container } = render(
  <RosterFrame isInset width={240}>
    <span />
  </RosterFrame>,
);
expect(container.firstElementChild).toHaveStyle({ width: '240px' });
```

Where no prop spread reaches the element, the honest options are to render the leaf component
directly, or to assert the fact in the suite of the component that owns it. Adding a prop
passthrough to source so a test can reach an internal node is a source change, and it is weighed as
one: sometimes right, never automatic.

## Scope With `within`, Never With a Walk

Containment, ordering and "this element sits inside that one" are the questions a walk sets out to
answer, and each is a `within` question. `within` takes an element a query already returned and
scopes every further query to its subtree, which is what a walk imitates without its guarantees: the
scope is an element found by its role, and the query inside it still names a role of its own. A
climb to `.closest('header')` answers the same question about markup instead, so it goes on passing
after the header has lost the landmark role the test was written to protect. `toContainElement`
states the containment itself, and it takes two queried elements rather than a walk between them:

```tsx
render(<SessionHeader />);
const banner = screen.getByRole('banner');

// Correct: the query is scoped to the banner, and the query inside it still names a role.
expect(within(banner).getByRole('button', { name: 'Save' })).toBeInTheDocument();

// Correct: both ends are queried, and the matcher states the containment.
expect(banner).toContainElement(screen.getByRole('button', { name: 'Save' }));

// Disallowed: `.closest` climbs to a tag, so a header that loses its landmark role still passes.
expect(screen.getByRole('button', { name: 'Save' }).closest('header')).toBeInTheDocument();
```

Order is a `within` question too. `getAllByRole('listitem')` scoped to a list returns its items in
document order, each one a list item to assistive technology, where `.children` returns whatever
elements the list's markup happens to hold:

```tsx
render(<ItemRoster />);
const roster = screen.getByRole('list', { name: 'Larder' });

// Correct: the items are queried by role inside the list, in document order.
expect(within(roster).getAllByRole('listitem')[0]).toHaveTextContent('Ada Lovelace');

// Disallowed: `.children` returns whatever the markup holds, a list item or a wrapper around one.
expect(roster.children[0]).toHaveTextContent('Ada Lovelace');
```

## An Unreachable Fact Is Reported, Not Deleted

The dangerous repair is the quiet one. A walk removed and its assertion removed with it leaves a
test that still passes, still reads as coverage, and proves less than it did, and nothing in the
diff says so.

```tsx
// Disallowed: the walk is gone and so is the claim. This passes with no wordmark rendered at all.
render(<PublicHeader />);
expect(screen.getByRole('link', { name: 'Larder home' })).toBeInTheDocument();

// Correct: the same claim, made where the component that owns the wordmark is under test.
render(<BrandWordmark data-testid='wordmark' />);
expect(screen.getByTestId('wordmark')).not.toHaveClass('hidden');
```

When a fact cannot be reached through any query, three moves are available before deletion: assert
it where the owning component is already under test, substitute a typed double for the child so the
value the parent computes is observable at the seam, or render the leaf directly. Deletion is the
last of them and is stated out loud, in the change description or to whoever asked for the work, so
the coverage that was traded away is a decision somebody made rather than an accident.

## The Rules Sit at Error

`testing-library/no-node-access` and `testing-library/no-container` arrive through the plugin's
`flat/react` preset, which `tooling/eslint/src/configs/base/react.mjs` spreads, and the preset ships
both at `error`. The one rule that preset carries at `warn`, `testing-library/no-debugging-utils`,
the same module raises to `error` beside the spread, so no `testing-library` rule reports a warning
in a test file. The raise follows [the ESLint discipline](../guardrails/eslint.md), which holds that
the shared configuration sets no warnings of its own.

Neither rule appears in the disable catalog, the list of rules a call site may switch off with a
disable directive, so neither can be switched off at a call site. That is deliberate. The pattern
these rules catch is one a reviewer cannot reliably catch by eye: a walk reads as ordinary test
code, and whether it is safe depends on markup somewhere else. That is exactly the shape of defect a
mechanical check exists for.
