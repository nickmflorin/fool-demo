<!-- Rule-sync: 04de015110de -->

# Variable Economy

This page sets how many local bindings a function declares and how a collection is assembled.

## Content

A binding is one more thing between an input and its result, and the reader holds it until the
result appears. It therefore earns its place only by doing work a reader needs: it is read more than
once, it names something the expression does not say, it carries a narrowing, it saves the reader a
harder expression, or it holds an accumulation that is genuinely imperative. Every other binding is
inlined, so among correct forms the one with the fewest bindings is the one to write, and the cases
below are instances of that measure. A collection is declared as one expression rather than
accumulated by side effect, a binding never merely renames a value the scope can already reach, a
result is returned as the expression that produces it rather than named first, and a condition a
loop cannot change is decided before the loop rather than re-tested per iteration. The alias ban
carries two conventions:

- **A property is read inline**: `session.title` and `ts.TypeFlags.Object` are written where they
  are used, never aliased to a local or a module-scope constant first, whether the code reads one
  property or several. The lint rule `larder/no-member-alias` reports a module-scope constant that
  only renames a member chain, and leaves out a snapshot of a global or of an object the file
  mutates, the `default` export, and a constant the module exports
- **A value already bound is destructured in a function signature or not at all**: a function body
  never destructures it, while destructuring the result of a call binds no second name and is
  allowed

Both conventions give way in the two cases _When a Variable Earns Its Place_ names for a local that
does real work: carrying a narrowed value into a closure the narrowing cannot cross, and labeling a
path of three or more members the body reads more than twice.

Collection literals, the alias ban, returned expressions and hoisted conditions share one
justification: the shape of a result should be visible in the one place the result is named, and no
value should carry two names. An accumulator states only that an array exists and distributes its
actual shape across every subsequent `push`, so answering "what comes out of this function" means
executing it mentally, in order, holding a running value. An alias and an in-loop invariant test are
the same cost in miniature. An alias adds a hop, a second name the reader has to trace back to the
first, and an invariant test adds a re-test on every iteration; neither produces anything the reader
could not have had in place. A binding that computes a new value from another is a step, not a
synonym for a value already named, so the alias ban never reaches it, but deriving alone does not
keep its name: a step read once by the next line is one more name between the input and the result,
and it is inlined, as _Inline a Step That Only Feeds the Next Line_ argues.

The cost of an accumulator scales badly. A fourth contribution added to a literal is one more line
inside an expression a reader already understands; a fourth `push` added eighty lines later is
invisible to anyone who stopped reading at the third.

### What Belongs Here

This page decides how a collection is built, when a binding earns its name, and where a
loop-invariant condition sits.

### What Does Not

Three neighboring subjects have pages of their own:

- **What a binding is named**: [Variable Naming](./style/variable-naming.md)
- **How an object literal derives from another object**:
  [Object Mapping](./typescript/object-mapping.md)
- **The broader working-memory levers, such as function size, nesting, liveness and dependency
  order**: [Readability](./readability.md)

## Build a Collection in One Expression

Spread the pieces into a literal in the order they appear. `map` and `flatMap` produce the pieces;
the literal states the arrangement.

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

The literal and the accumulator produce the same array, and the difference is entirely in what a
reader has to do to find that out. The declared expression states the result's shape at the point
the result is named. The accumulator makes the reader reconstruct it from the statements that feed
it.

A `reduce` is not that accumulator. Its seed and its step sit inside the one expression that names
the result, so nothing feeds the array from outside it, and its callback may push into the array the
call seeds or return a new array each step.

A trailing element pushed onto a collection after it is declared is accumulation in miniature, and
is written as another member of the literal:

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

A binding that renames a value the scope can already reach earns nothing: it derives no new value,
and it adds a second name the reader has to trace back to the first before either means anything.
Read the value through its owner, inline, where it is used. The ban covers the plain rename and the
destructuring of a value already bound, which produces the same rename:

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

The number of properties destructured does not change whether the binding is an alias, and the
multi-property form costs more rather than less. `const { title, subtitle, slug } = session` leaves
`session` live beside the three names it produces, so every value now has two access paths and
nothing keeps them in agreement: an edit through one is invisible to a read through the other, and a
reader tracking `title` has to keep asking whether `session.title` still says the same thing. Three
renames are three aliases, not a vocabulary.

```typescript
// Disallowed: `session` stays in scope beside the three names, so each value has two access paths.
const { title, subtitle, slug } = session;
return formatHeading({ slug, subtitle, title });

// Correct: one access path per value, read through the object that owns it.
return formatHeading({ slug: session.slug, subtitle: session.subtitle, title: session.title });
```

A call's result destructured after it is bound is the same alias, and the form most often written,
because a check narrows the result first and the destructuring follows it. Once a result is bound as
`sent`, `const { response } = sent` leaves `sent` live beside `response` for the rest of the
function: `sent.response` and `response` are one value under two names, and a reader meeting either
has to know the other exists.

Destructuring the call itself is the other case, and it is allowed. The result is never bound, so
there is no owner left in scope and no second name for any member: `error` and `response` are the
only names the call's result has. The alias ban is about two names for one value, and this form
produces one. A result is either destructured at the call or bound and read through its name, and it
is never both:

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
filter) is never reported as one: the name marks a step in a computation rather than a synonym for a
value that already has one. Whether the step keeps its name is decided by _When a Variable Earns Its
Place_. It keeps it where it is read more than once, or where inlining it would produce a harder
expression:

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

A value already bound is destructured in a function signature or not at all, and the signature is
the one place the pattern stays for it: there the pieces are the function's vocabulary from its
first line, not a mid-body re-split of an object the code was already reading. The same split made
in the body costs three things the signature form does not:

1. **Two access paths**: the owner stays bound beside the pieces taken from it, so each value has
   two names and nothing keeps them in agreement
2. **Lost provenance**: a property read several lines below the split no longer says which argument
   it came from, so a reader tracing where a value entered the function scrolls back to a `const`
   that sits beside none of its uses
3. **A second idiom**: the body split puts a second destructuring idiom beside the signature one, so
   one operation appears in two forms in the same file with no rule telling them apart

Where some properties are the body's own concern and the rest is pass-through, the rest pattern
separates them: the binding holds only the remainder, so it is still one path per value, and the
signature makes visible which properties this function keeps for itself and which it passes on. A
property the body changes on the way through is still passed on, so it stays in the remainder, and
its new value is written after the spread and read off the remainder, as
[Spread Order](./spread-order.md) requires; pulling it out would claim the callee never receives it:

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

## Return the Expression, Not a Name for It

A result named only to be handed to the `return` on the next line adds a hop and nothing else:
naming it moves the reader's eye away from the `return`, where the result was going to be read
anyway. State it in the `return`:

```typescript
// Disallowed: `total` exists only to be returned.
const total = subtotal + tax;
return total;

// Correct: the return states the result.
return subtotal + tax;
```

The result is still stated in the `return` when unrelated work runs between building it and
returning it:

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

An intermediate variable that only holds a step of a transformation for the next line to read is one
more name between the input and the result. The reader meets the name, finds the line that defines
it, and then reads the next line to learn what became of it, when the expression that uses it could
have stated the whole transformation in order. It is inlined into that expression, unless _When a
Variable Earns Its Place_ keeps it:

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

- **It is read more than once.** The `collapsed` binding in the coercion example under _Do Not Alias
  a Value_ is read three times; inlining it would evaluate the expression three times and read worse
  each time.
- **Deriving a new value is never enough.** A derived step read once chains onto the next step,
  unless another case in this list keeps it. A name kept only because it derives is the intermediate
  variable _Inline a Step That Only Feeds the Next Line_ removes.
- **It names something the expression does not.** A local whose name carries a fact the code cannot
  (`removable`, `unchanged`, `isExpired`) is documentation with a type attached. The name earns its
  place by stating a fact about one value.
  - **A local that joins several inputs for a later condition to read states no such fact.** It
    reaches the reader as one value standing for several causes, defined away from the branch that
    depends on it, and the reader has to expand it back into its inputs to learn which case a path
    is in. The inputs are tested at the branch instead, as
    [Conditional Branching](./typescript/conditional-branching.md) argues.
- **It carries a narrowing into a closure the narrowing cannot cross.** Read through its owner
  inside the closure, the value loses the narrowing the enclosing check gave it, so the local is
  what keeps the type the code already proved, as _Do Not Alias a Value_ sets out.
- **Inlining would nest a multi-line expression inside another, or chain a call onto a parenthesized
  conditional.** Two levels of template literal, a callback inside a callback inside a literal, or
  the `text` binding in the coercion example is harder to read than the hop, and the hop wins.
- **The accumulation is genuinely imperative.** A loop with `await` in it, an accumulator fed by
  control flow that `continue`s and `break`s, or a `Map` built across several passes cannot be one
  expression; forcing one produces worse code than the loop.

Fewer variables is the goal; one unreadable expression is not an improvement on three legible
statements, and treating the count as the target rather than the symptom produces exactly that.

## Applying the Convention

The rule governs new code and deliberate restructures. Do not sweep the repository converting
existing accumulators as a side effect of unrelated work; when a function is already being added,
moved or rewritten, bring it into conformance as part of that change.
