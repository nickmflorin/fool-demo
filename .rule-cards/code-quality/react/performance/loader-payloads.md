<!-- Generated from .rule-library/code-quality/react/performance/loader-payloads.md by `yarn rules:build` — edit the library file, never this one. Rule body: 837175bb7be3 -->

# Serialize the Minimum

A loader returns the fields the route renders, never a whole record: its return value is serialized
into the SSR payload on every navigation, internal fields included.

- **Return from a loader only the fields the route renders, never a whole record.**
- **Never read a passing lint run as evidence that a loader satisfies the serialization boundary.**

Full rule: .rule-library/code-quality/react/performance/loader-payloads.md
