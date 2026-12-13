# List the Items That Expire Within a Number of Days

This plan gives callers of the pantry package one query for the items that expire within a number of
days of a date, so none of them filters the pantry's list and compares dates itself. Issue #103
tracks it.

## Baseline Without the Change

The table records what happens without the change, observed on the day the plan is written, and the
failure the plan predicts will continue until it lands:

| Observed without the change                                                                                                      | Predicted failure                                                       | Where it was observed                                     |
| -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------- |
| The expiry module holds only `isExpired(item, today)`, which compares ISO YYYY-MM-DD strings, and `Pantry` has no expiry listing | A caller must filter `list()` and compare dates itself, once per caller | The pantry package's expiry module and its `Pantry` class |

## Goal

`pantry.expiringWithin(from, days)` returns the items whose expiry is on `from` or within `days`
days after it, never an item with no expiry date, in the order `Pantry.list` returns.

## Design

The expiry module gains a predicate `expiresWithin(item, from, days)` beside `isExpired`, and a
small `addDays(from, days)` helper that computes in UTC on YYYY-MM-DD strings, so the comparison
stays a string comparison. `Pantry.expiringWithin(from, days)` filters `this.list()` with the
predicate, as `lowStock` does with `needsReorder`.

An item with no expiry date is never listed: the predicate is false for it before any date is
compared, as `isExpired` is.

The contracts the phase adds are:

```text
expiresWithin(item, from, days) -> boolean
Pantry.expiringWithin(from, days) -> readonly PantryItem[]
```

The diagram shows the call direction, each arrow pointing at the part the caller uses:

```text
Pantry.expiringWithin ──► expiresWithin ──► addDays
```

## Related Plans

No other plan relates to this one.

## Phase 1: The Expiring Query

This phase lands as issue #103.

```text
1 the expiring query (#103)
```

### Depends On

This phase depends on no other phase.

### Changes

The phase changes the pantry package's expiry module, its `Pantry` class and the expiry spec. The
`planned-code-writer` agent owns the expiry module and the `Pantry` class, and the `test-writer`
agent owns the expiry spec.

### Done When

- [ ] From 2026-03-01 for 7 days, `Pantry.expiringWithin` lists an item expiring on 2026-03-01 or
      2026-03-08 and not one expiring on 2026-03-09.
- [ ] `Pantry.expiringWithin` never lists an item with no expiry date.
- [ ] `Pantry.expiringWithin` lists items in the order `Pantry.list` does.

## Amendment Log

The plan has not been amended.
