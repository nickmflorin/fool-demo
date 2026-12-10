<!-- Generated from .rule-library/code-quality/react/custom-hooks/hook-result-binding.md by `yarn rules:build` — edit the library file, never this one. Rule body: a3d899ecfa13 -->

# A Hook's Result Is Bound Before It Is Used

A hook call's result is bound to a variable and used through that name. A hook call is a call of an
identifier `use` followed by a capital letter or a digit, of the identifier `use` itself, or of a
member such as `React.useState`.

A thin wrapper hook returns another hook's result directly, because the return is one of the four
positions:

- **A hook call sits in one of four positions**: a variable declarator's initializer, destructuring included; an expression statement; the returned value or arrow body of a wrapper; or the right side of an assignment.
- **A hook call never sits inside another expression**: the test of a conditional, an operand of a logical or unary expression, a JSX child or attribute value, a call argument, a template-literal piece, or the object of a member access.

Full rule: .rule-library/code-quality/react/custom-hooks/hook-result-binding.md
