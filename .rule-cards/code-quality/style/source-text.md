<!-- Generated from .rule-library/code-quality/style/source-text.md by `yarn rules:build` — edit the library file, never this one. Rule body: 8cef4d1d4b43 -->

# Source Text

This rule sets the conventions for the text of a source file that no formatter rewrites, and a
writer satisfies them as the characters are written.

## No Blank Line Before a `return`
- **A `return` is never preceded by a blank line, at any body length.**
- **A writer extracts a body long enough to lose the reader and never separates it.**
- **A returned JSX block is covered as a returned expression is, and the computed values run straight into the `return (`.**

## A Blank Line Sets Off a Function, a Class or an Interface
- **A function, a class or an interface that spans more than one line is separated from the statement beside it by one blank line.**
- **Where the next statement is a `return`, no blank line follows it**, since the `return` convention ranks first.
- **The shapes are five**: a `function` declaration, a `declare function` or overload signature, a `const` or `let` bound to a function or an arrow expression, a `class` and an `interface`, at module scope or inside a body, exported or not.
- **An overload sequence may touch**: a signature directly followed by another signature, or by the implementation, of the same function owes no blank line, since TypeScript keeps a function's overloads together.
- **Every other declaration may touch its neighbor**: a `type` alias, or a `const` bound to any other value, needs no blank line, whatever it spans.
- **A single-line function, class or interface may touch**: the blank line is owed only where the declaration spans more than one line.
- **The members of an interface or an object literal are not declarations**, and keep the no blank-line rule `docs/wiki/practices/code-quality/typescript/types-interfaces.md` sets for them.
- **A `return` is not a declaration**: no blank line precedes it, whatever the statement above it spans, per _No Blank Line Before a `return`_.

## What the Lint Decides
- **A grandfather entry is removed as its workspace is migrated, under that workspace's own issue.**

Full rule: .rule-library/code-quality/style/source-text.md
