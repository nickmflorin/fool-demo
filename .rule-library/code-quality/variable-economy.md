---
description:
  'A collection is declared as one expression, a binding never aliases a value already in reach, and
  a result is returned as the expression that produces it'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'model'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.economy', 'performance.compute']
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/variable-economy.md -->

# Variable Economy

A binding is one more thing between an input and its result, so it earns its place only by doing
work a reader needs:

- **A binding stays only where it is read more than once, names something the expression does not
  say, carries a narrowing, saves the reader a harder expression, or holds an accumulation that is
  genuinely imperative.**
- **Every other binding is inlined.**

- **Declare a collection as one expression and return or spread it into place, never building it by
  seeding an empty accumulator and pushing into it.** A `reduce` is that one expression, so its
  callback may push into the array the call seeds, or return a new array each step.
- **Never bind a name that merely renames a value the scope can already reach**, whether the binding
  is a local, a module-scope constant or a destructured property.
- **Read a property inline where it is used, as `session.title` or `ts.TypeFlags.Object`, and never
  alias it to a binding**, whether the code reads one property or several.
- **Destructure a value already bound in a function signature or not at all**: a function body never
  destructures it. Destructuring the result of a call binds no second name, so it is allowed.
- **Keep the alias or the body destructure only where the local carries a narrowed value into a
  closure the narrowing cannot cross, or labels a path of three or more members the body reads more
  than twice.**
- **Return a result as the expression that produces it rather than naming it first.**
- **Decide a condition a loop cannot change before the loop rather than inside it.**

A binding that computes a new value from another is a step, not a synonym, so the alias ban never
reaches it. Deriving alone does not keep its name: a step read once by the next line is inlined, per
_Inline a Step That Only Feeds the Next Line_.

## Build a Collection in One Expression

Spread the pieces into a literal in the order they appear. `map` and `flatMap` produce the pieces;
the literal states the arrangement.

- **Spread the pieces into a literal in the order they appear.**

```typescript
// Correct: the shape of the result is visible in one place — three contributions and one
// conditional, in that order.
const operations = [
  ...creations.map(entry => insertOperation(entry)),
  ...updates.flatMap(entry => updateOperations(entry)),
  ...(shouldPrune ? [pruneOperation()] : []),
];

// Disallowed: the result is assembled by side effect. Nothing states what `operations` ends up
// holding, and the loop exists only to move elements from one collection into another.
const operations = [];
operations.push(...creations.map(entry => insertOperation(entry)));
for (const entry of updates) {
  operations.push(...updateOperations(entry));
}
if (shouldPrune) {
  operations.push(pruneOperation());
}
```

A trailing element appended after the fact is the same mistake in miniature, and is written as
another member of the literal:

- **Write a trailing element as another member of the literal, never appended after the fact.**

```typescript
// Correct: the separator and the totals line are members of the literal, where they are visible.
return [...sessions.flatMap(renderSession), '', renderTotals(sessions)].join('\n');

// Disallowed: two pushes hide the report's last two lines below its declaration.
const lines = sessions.flatMap(renderSession);
lines.push('');
lines.push(renderTotals(sessions));
return lines.join('\n');
```

## Do Not Alias a Value

A binding that renames a value the scope can already reach derives no new value and adds a second
name. Read the value through its owner, inline, where it is used. This covers the plain rename and
the destructuring of a value already bound:

- **Read a value through its owner, inline, where it is used, rather than binding a rename or
  destructuring a value already bound.**

```typescript
// Disallowed: `title` derives nothing — it renames `session.title` for a single read.
const title = session.title;
return formatHeading(title);

// Disallowed: the destructuring is the same rename written as a pattern.
const { title } = session;
return formatHeading(title);

// Correct: the property is read through the object that owns it.
return formatHeading(session.title);
```

The property count does not change the answer: `const { title, subtitle, slug } = session` leaves
`session` live beside the three names, so every value has two access paths:

- **Read each property through its owner whatever the property count.**

```typescript
// Disallowed: `session` stays in scope beside the three names, so each value has two access paths.
const { title, subtitle, slug } = session;
return formatHeading({ slug, subtitle, title });

// Correct: one access path per value, read through the object that owns it.
return formatHeading({ slug: session.slug, subtitle: session.subtitle, title: session.title });
```

A call's result bound to a name is the same case: the result keeps one name, and its members are
read through it. Binding the result and then destructuring it leaves `sent.response` and `response`
as two names for one value. Destructuring the call itself leaves no such pair, because the result is
never bound, so it is allowed:

- **Give a call's result one name and read its members through it, or destructure the call itself,
  and never bind the result and then destructure it.**

```typescript
// Disallowed: `sent` stays live beside `response`, so the member has two names below this line.
const readTranscript = async (sessionId: string): Promise<null | string> => {
  const sent = await send(`/sessions/${sessionId}/transcript`);
  if (sent.error !== undefined) {
    return null;
  }
  const { response } = sent;
  return response.text();
};

// Correct: the call is destructured directly, so the result has no name beside its members.
const readTranscript = async (sessionId: string): Promise<null | string> => {
  const { error, response } = await send(`/sessions/${sessionId}/transcript`);
  if (error !== undefined) {
    return null;
  }
  return response.text();
};

// Correct: the result keeps one name, and the check narrows the member read through it.
const readTranscript = async (sessionId: string): Promise<null | string> => {
  const sent = await send(`/sessions/${sessionId}/transcript`);
  if (sent.error !== undefined) {
    return null;
  }
  return sent.response.text();
};
```

An operation on a value is not an alias, so a binding that derives (a coercion, a `.replace`, a
filter) is never reported as one. Whether it keeps its name is decided by _When a Variable Earns Its
Place_:

- **A binding that derives is never an alias, and it keeps its name where it is read more than once
  or where inlining it would produce a harder expression.**

```typescript
// Correct: `collapsed` is read three times, and inlining `text` would chain `.replace` onto a
// parenthesized conditional.
const text = typeof value === 'string' ? value : JSON.stringify(value);
const collapsed = text.replace(/\s+/g, ' ');
return collapsed.length > ValueWidth ? `${collapsed.slice(0, ValueWidth - 3)}...` : collapsed;

// Disallowed: the steps inlined to save two names, so the derivation runs three times and every
// reader re-parses it at each use.
const collapse = (raw: unknown) =>
  (typeof raw === 'string' ? raw : JSON.stringify(raw)).replace(/\s+/g, ' ');
return collapse(value).length > ValueWidth
  ? `${collapse(value).slice(0, ValueWidth - 3)}...`
  : collapse(value);
```

A value already bound is destructured in a function signature or not at all. Destructuring in a
parameter signature stays: the owner is never bound beside the pieces. Where some properties are the
body's own concern and the rest is pass-through, the rest pattern separates them, and the binding
holds only the remainder:

- **Destructure a value already bound in a function signature or not at all.**
- **Use the rest pattern in the signature to separate what the body keeps for itself from what it
  passes on, so the binding holds only the remainder.**
- **A property the body changes on the way through stays in the remainder**, and its new value is
  written after the spread and read off the remainder, per
  `.rule-library/code-quality/spread-order.md`.

```typescript
// Correct: the signature pulls out `notify`, which only the body reads, and `title` stays in
// `session`, with its lowered form written after the spread.
const publishSession = async ({ notify, ...session }: SessionType) => {
  await saveSession({ ...session, title: session.title.toLowerCase() });
  if (notify) {
    announce(session.id);
  }
};

// Disallowed: the same split made in the body, so `request` stays live beside the pieces taken
// from it.
const publishSession = async (request: SessionType) => {
  const { notify, ...session } = request;
  await saveSession({ ...session, title: session.title.toLowerCase() });
  if (notify) {
    announce(session.id);
  }
};
```

A local rename also stays when it does real work: carrying a narrowed value into a closure the
narrowing cannot cross, or labeling a path of three or more members that the body reads more than
twice.

- **Keep a local rename that does real work: carrying a narrowed value into a closure the narrowing
  cannot cross, or labeling a path of three or more members that the body reads more than twice.**

## Return the Expression, Not a Name for It

A result named only to be handed to the `return` on the next line is stated in the `return`:

- **State a result named only to be handed to the `return` on the next line in the `return`.**

```typescript
// Disallowed: `total` exists only to be returned.
const total = subtotal + tax;
return total;

// Correct: the return states the result.
return subtotal + tax;
```

A result is also stated in the `return` when unrelated work runs between the assembly and the
return:

- **State a result in the `return` when unrelated work runs between the assembly and the return.**

```typescript
// Correct: the statements that run before the result is built come first, then the result.
for (const session of sessions) {
  scheduler.planReminders(session, issues);
}
return { larder, orphans, sessions, unmatched };

// Disallowed: the object is named, then unrelated work runs, then the name is returned.
const rosterSync = { larder, orphans, sessions, unmatched };
for (const session of sessions) {
  scheduler.planReminders(session, issues);
}
return rosterSync;
```

## Hoist a Loop-Invariant Condition Out of the Loop

A condition that cannot change across iterations belongs outside the loop, which usually removes a
level of nesting as well:

- **Hoist a condition that cannot change across iterations out of the loop.**

```typescript
// Correct: `removable` is decided once, so the loop only runs when it has work to do.
if (!removable) {
  for (const item of absent) {
    issues.warning(item.slug, RetainedItemMessage);
  }
}

// Disallowed: the loop iterates in order to re-answer a question whose answer never changes.
for (const item of absent) {
  if (!removable) {
    issues.warning(item.slug, RetainedItemMessage);
  }
}
```

## Inline a Step That Only Feeds the Next Line

- **Inline an intermediate variable that only holds a step of a transformation for the next line to
  read into the expression that uses it, unless _When a Variable Earns Its Place_ keeps it.**

```typescript
// Disallowed: `activeUsers` and `names` only carry a step to the line below, so the reader holds
// two names to follow one transformation.
const activeUsers = users.filter(user => user.isActive);
const names = activeUsers.map(user => user.name);
return names.toSorted();

// Correct: the transformation is one expression, read from its input to its result.
return users
  .filter(user => user.isActive)
  .map(user => user.name)
  .toSorted();
```

## When a Variable Earns Its Place

The rule targets unnecessary bindings, never inlining for its own sake. Keep a name when it does
real work:

- **Keep a name that is read more than once.** `collapsed` in the coercion example under _Do Not
  Alias a Value_ is read three times.
- **Never keep a name only because it derives a new value.** A derived step read once chains onto
  the next step, unless another case in this list keeps it.
- **Keep a name that names something the expression does not.** A local whose name carries a fact
  the code cannot (`removable`, `unchanged`, `isExpired`) is documentation with a type attached. The
  name states a fact about one value: a local that joins several inputs for a later condition to
  read is not kept by it, per
  `docs/wiki/practices/code-quality/typescript/conditional-branching.md`.
- **Keep a name that carries a narrowing into a closure the narrowing cannot cross**, as _Do Not
  Alias a Value_ sets out.
- **Keep a name where inlining would nest a multi-line expression inside another, or chain a call
  onto a parenthesized conditional.** Two levels of template literal, a callback inside a callback
  inside a literal, or `text` in the coercion example reads worse than the hop, and the hop wins.
- **Keep a name where the accumulation is genuinely imperative.** A loop with `await` in it, an
  accumulator fed by control flow that `continue`s and `break`s, or a `Map` built across several
  passes cannot be one expression.

One unreadable expression is never an improvement on three legible statements.
