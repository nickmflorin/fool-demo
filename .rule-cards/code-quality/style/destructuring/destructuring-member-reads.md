<!-- Generated from .rule-library/code-quality/style/destructuring/destructuring-member-reads.md by `yarn rules:build` — edit the library file, never this one. Rule body: e6b880253bf1 -->

# Destructuring Member Reads

A member of a call's result that is bound to a name is read by destructuring the call. This holds
for destructuring in general and for a React hook's result in particular.

- **A member bound to a name is destructured from the call, and the pattern nests where the member is nested.**
- **A bound member is never chained off the call, whether the chain feeds a pattern or a plain binding**, apart from the `length` read in "A Bound `length` Read".
- **A member picked by a computed key stops at its parent.**
- **A member used once, directly, may be read off the call**: as the value a `return` hands back, as an argument, or as an operand of a larger expression, where no name is bound to the member and destructuring would add a binding `docs/wiki/practices/code-quality/variable-economy.md` refuses.

## What Counts as a Call's Result
- **What `new`, a tagged template or a dynamic import hands back counts as a call's result.**
- **A member read off an awaited call, as in `await load().detail`, is destructured from the call without the await, and the member is awaited afterwards**, as in `const { detail } = load(); await detail`.

## A Bound Member in a Class Field
- **A member chained off a call never initializes a class field, because a field takes no pattern**, apart from a synchronous `length` read.
- **The constructor assigns the field, either by destructuring the call or by assigning the member straight to the property, which binds no name.**
- **A static field is assigned in a `static {}` block, because it has no constructor.**

## A Bound `length` Read
- **A `length` read chained off a synchronous call is bound as it is written, in a declarator, an assignment or a class field.**
- **A `length` read off an awaited call binds the awaited result to a name first, then reads `length` off that name.**

## Reads Outside the Destructuring Member Rule
- **A member assigned to a property of an object, as in `this.total = load().total`, binds no name and stays as it is.**
- **A value already bound stays as it is**, and `docs/wiki/practices/code-quality/variable-economy.md` still bars destructuring it in a function body.
- **A pass-through prop stays as it is**, and `docs/wiki/practices/code-quality/react/prop-funneling.md` still has it read off `props`.
- **A member read inside an expression off a bound name stays allowed**, because the expression chains nothing off a call.
- **A chained call stays as it is.**
- **A hook call is bound as a statement whatever is read from it**, per `docs/wiki/practices/code-quality/react/custom-hooks/hook-result-binding.md`, so a member is never read directly off a hook call.

## What the Destructuring Member Lint Decides
- **The lint fixes no shape but a declarator rooted in a call or an awaited call.**
- **The writer and the model hold every shape the lint does not decide, and the next six lines name them.**
- **A read behind optional chaining is the writer's and the model's**, as in `load()?.total`.
- **A parameter default is the writer's and the model's**, as in `signal = new AbortController().signal`.
- **A member chain that a TypeScript type wrapper (`as`, `satisfies`, `!`, a type assertion or an instantiation expression) wraps on a link of the chain or on an awaited call is the writer's and the model's**, as in `load().at(-1)!.name` or `(await load() as T).items`.
- **A chain holding a computed link with a numeric or string literal key is the writer's and the model's**, as in `load().rows[0]` or `load()['a-b']`.
- **A declarator whose binding carries a type annotation is the writer's and the model's.**
- **A capitalized module-scope constant whose name differs from the member's is the writer's and the model's**, exported or not.

Full rule: .rule-library/code-quality/style/destructuring/destructuring-member-reads.md
