<!-- Generated from .rule-library/code-quality/error-handling/result-pattern.md by `yarn rules:build` — edit the library file, never this one. Rule body: 18304dd84290 -->

# The Result Pattern

An expected failure is part of the return type. A function whose contract admits one returns a
discriminated union of the data and the error, so the consumer has to narrow before it can use
either, and an unexpected error is rethrown rather than returned.

Three neighboring subjects have pages of their own:

## Producing a Result
- **A function that catches returns the classes its signature promised and rethrows everything else.**
- **A `catch` that returns whatever arrived types the unexpected as the expected.**
- **A function that never throws internally constructs the error instead of catching it, with no `try`.**

## Consuming a Result
- **The consumer checks `error` first, handles it, and reads `data` only after the check, with no assertion and no second lookup.**
- **Binding a result and then destructuring it is refused by `docs/wiki/practices/code-quality/variable-economy.md`.**
- **Where the expected errors are handled differently, the consumer narrows within the failure branch on a literal `code` the class carries, exhaustive under `docs/wiki/practices/code-quality/typescript/exhaustiveness.md`, rather than an `instanceof` chain with an unchecked end.**

## Where the Pattern Applies
- **The pattern is for a function whose contract admits at least one expected failure that a caller would handle.**
- **The test is whether the consumer needs to know why: if not, the return type is simpler than a result.**
- **A function whose only failures are defects returns its value plainly and throws, per `docs/wiki/practices/code-quality/error-handling/custom-errors.md`.**
- **An expected absence with one meaning is `| null` or an empty collection, never a result, and `docs/wiki/practices/code-quality/style/lookup-misses.md` fixes what the miss does.**
- **An absence with several meanings (not there, archived, not yours to see) is a result, because a `null` cannot say which and the caller renders each differently.**
- **The same count applies to an absence that is not a failure.**
- **A `services/api` service method whose failure a controller or a resolver turns into a transport error returns a result even where the failure has one meaning: an `ErrorResult`, from `@larder/lib/types`, where success carries no value.**

Full rule: .rule-library/code-quality/error-handling/result-pattern.md
