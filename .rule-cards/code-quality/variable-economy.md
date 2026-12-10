<!-- Generated from .rule-library/code-quality/variable-economy.md by `yarn rules:build` — edit the library file, never this one. Rule body: 04de015110de -->

# Variable Economy

A binding is one more thing between an input and its result, so it earns its place only by doing
work a reader needs:

A binding that computes a new value from another is a step, not a synonym, so the alias ban never
reaches it. Deriving alone does not keep its name: a step read once by the next line is inlined, per
_Inline a Step That Only Feeds the Next Line_.

- **A binding stays only where it is read more than once, names something the expression does not say, carries a narrowing, saves the reader a harder expression, or holds an accumulation that is genuinely imperative.**
- **Every other binding is inlined.**
- **Declare a collection as one expression and return or spread it into place, never building it by seeding an empty accumulator and pushing into it.**
- **Never bind a name that merely renames a value the scope can already reach**, whether the binding is a local, a module-scope constant or a destructured property.
- **Read a property inline where it is used, as `session.title` or `ts.TypeFlags.Object`, and never alias it to a binding**, whether the code reads one property or several.
- **Destructure a value already bound in a function signature or not at all**: a function body never destructures it.
- **Keep the alias or the body destructure only where the local carries a narrowed value into a closure the narrowing cannot cross, or labels a path of three or more members the body reads more than twice.**
- **Return a result as the expression that produces it rather than naming it first.**
- **Decide a condition a loop cannot change before the loop rather than inside it.**

## Build a Collection in One Expression
- **Spread the pieces into a literal in the order they appear.**
- **Write a trailing element as another member of the literal, never appended after the fact.**

## Do Not Alias a Value
- **Read a value through its owner, inline, where it is used, rather than binding a rename or destructuring a value already bound.**
- **Read each property through its owner whatever the property count.**
- **Give a call's result one name and read its members through it, or destructure the call itself, and never bind the result and then destructure it.**
- **A binding that derives is never an alias, and it keeps its name where it is read more than once or where inlining it would produce a harder expression.**
- **Destructure a value already bound in a function signature or not at all.**
- **Use the rest pattern in the signature to separate what the body keeps for itself from what it passes on, so the binding holds only the remainder.**
- **A property the body changes on the way through stays in the remainder**, and its new value is written after the spread and read off the remainder, per `.rule-library/code-quality/spread-order.md`.
- **Keep a local rename that does real work: carrying a narrowed value into a closure the narrowing cannot cross, or labeling a path of three or more members that the body reads more than twice.**

## Return the Expression, Not a Name for It
- **State a result named only to be handed to the `return` on the next line in the `return`.**
- **State a result in the `return` when unrelated work runs between the assembly and the return.**

## Hoist a Loop-Invariant Condition Out of the Loop
- **Hoist a condition that cannot change across iterations out of the loop.**

## Inline a Step That Only Feeds the Next Line
- **Inline an intermediate variable that only holds a step of a transformation for the next line to read into the expression that uses it, unless _When a Variable Earns Its Place_ keeps it.**

## When a Variable Earns Its Place
- **Keep a name that is read more than once.**
- **Never keep a name only because it derives a new value.**
- **Keep a name that names something the expression does not.**
- **Keep a name that carries a narrowing into a closure the narrowing cannot cross**, as _Do Not Alias a Value_ sets out.
- **Keep a name where inlining would nest a multi-line expression inside another, or chain a call onto a parenthesized conditional.**
- **Keep a name where the accumulation is genuinely imperative.**

Full rule: .rule-library/code-quality/variable-economy.md
