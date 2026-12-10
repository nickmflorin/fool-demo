<!-- Generated from .rule-library/code-quality/spread-order.md by `yarn rules:build` — edit the library file, never this one. Rule body: 34f241d35dcf -->

# Spread Order

A spread communicates intent twice. Where a member sits against a spread says who wins, because a
later member overwrites an earlier one. What is pulled out of a spread says who uses it, because a
property taken out of an object is one the function keeps for itself. Both are chosen for that
meaning, in an object literal, a JSX element and a function signature alike, and never for
appearance.

## A Member Sits Where Its Precedence Says
- **A default goes before the spread**, where the spread may override it.
- **A value the code owns goes after the spread**, where it visibly wins.
- **Never place a member before a spread it is meant to override, and never after a spread it is meant to yield to.**
- **Order by that intent even where the spread can never carry the key.**

## A Property Is Pulled Out Only Where This Function Alone Uses It
- **Destructure a property out of an object only where this function, method or component uses it for itself and does not pass it on.**
- **A property the child also takes stays in the object, including one this function changes on the way through.**
- **The same holds wherever a function spreads an object into a function it wraps or chains**, not only in a component.

## Two Spreads State Which Source Is Weaker
- **One spread per literal is the norm.**
- **Where two spreads sit in one literal, the later wins on every key they share, and the order states that on purpose**: the weaker source comes first, as in `{ ...defaults, ...options }`.

## A Copy With One Change Is the Spread, Then the Change
- **A copy with one change writes the spread first and the change after**, never the change first.

## A Spread Never Only Restates
- **Remove a spread followed by members that re-assign every key it carries.**
- **Remove a spread of an object into a literal with nothing else in it where the object itself would do.**
- **A deliberate shallow copy that protects an input from mutation stays.**

## An `undefined` Member Still Overwrites
- **A member after a spread overwrites even with `undefined`.**
- **Write a conditional override as the property itself, falling back to the spread's value**, as `label: label ?? button.label`.
- **Where `null` is a value the override carries, test `undefined` alone**, as `note: note === undefined ? button.note : note`.
- **Where a whole object of optional overrides is applied, spread it through `pruneObject`, from `@larder/lib/primitives`**, as `{ ...order, ...pruneObject(overrides) }`, so a key holding `undefined` overwrites nothing.
- **Never write the override as a conditional spread, and never as the bare member after the spread.**

## JSX Props Follow the Same Rule
- **A prop in a JSX element sits against `{...props}` by the same precedence.**

## What the Tooling Checks
- **`perfectionist/sort-objects` and `perfectionist/sort-jsx-props` sort the members between two spreads and never move a member across one**, because each treats a spread as the boundary of a separate group.
- **`react/jsx-props-no-spread-multi` forbids spreading the same expression more than once in one JSX element.**

Full rule: .rule-library/code-quality/spread-order.md
