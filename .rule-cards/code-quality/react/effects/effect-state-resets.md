<!-- Generated from .rule-library/code-quality/react/effects/effect-state-resets.md by `yarn rules:build` — edit the library file, never this one. Rule body: beb2e15b631d -->

# State That Resets Is Stored Relative to What Changed

State that must reset when something changes is stored **relative to that thing**, never reset by an
effect watching it.

- **Record the state against the value it belongs to.**
- **Reset a whole subtree's worth of state by passing a `key` to the component holding it, never by clearing fields one at a time from an effect.**

Full rule: .rule-library/code-quality/react/effects/effect-state-resets.md
