# Expiring Items

This plan gives the pantry a way to list the items that expire within a number of days from a given
day, for any caller that needs to warn about food about to spoil. It is tracked by issue #115, "List
the items that expire within a number of days", in the milestone Pantry upkeep, and the one phase
below closes it. No spec exists for it.

## Sections

1. [Baseline Without the Change](#baseline-without-the-change): what the pantry does today
2. [Goal](#goal): the behavior the plan delivers
3. [Design](#design): the two parts the change touches
4. [Phases](#phases): the one phase, its issue and its status
5. [Phase 1: The Expiring-Items Listing](#phase-1-the-expiring-items-listing): the work and its
   `Done When` list

## Structure

The plan is one page, because its one phase and its design fit on it. It has no child modules.

## Content

The plan is organized into the sections its list names.

### What Belongs Here

This plan decides and builds one predicate in the pantry's expiry logic and one listing on the
pantry collection that uses it.

### What Does Not

The following neighboring subjects have homes of their own:

- **The API and the command-line tool**: out of scope, so neither exposes the listing
- **How items are stored**: unchanged
- **Items already expired before the start day**: not listed, since the window starts at the given
  day

## Baseline Without the Change

The table records what happens without the change, observed on Dec 12 2026 by reading the pantry
package, and the failure the plan predicts will continue until it lands:

| Observed without the change                                                                                                                        | Predicted failure                                                                                 | Where it was observed |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------- |
| The pantry says whether one item is expired against a given day and lists low-stock items, but offers no listing of items expiring within a window | Every caller filters the whole item list itself, and each repeats the rule for an undated item    | The pantry package    |
| Items may have no expiry date                                                                                                                      | A caller that forgets the case treats an undated item as expiring, or fails on it, in its own way | The pantry package    |

## Goal

The pantry lists the items that expire within a number of days from a given day. From 2026-03-01 for
7 days, an item expiring 2026-03-01 or 2026-03-08 is listed, 2026-03-09 is not, and an item with no
expiry date is never listed.

## Design

The pantry's expiry logic gains one predicate that says whether a single item expires within a
number of days from a day. The window holds both the start day and the day that many days later.
Days are plain calendar dates in the string form the items already use. An item expiring before the
start day falls outside the window. An item with no expiry date has no day to fall inside any
window, so the predicate is false for it and the listing leaves it out, whatever the start day and
the number of days, and raises no error.

The pantry collection gains one method that filters its name-sorted item list by that predicate,
built as its low-stock listing is.

The diagram shows the parts and the direction of each arrow, from the caller to the part it uses:

```text
caller ──► pantry collection (new listing) ──► pantry's expiry logic (new predicate)
```

## Phases

The phase table is the one home of the phase's status, and the diagram below it draws the order:

| Phase | Name                       | Issue | Depends on | Status |
| ----- | -------------------------- | ----- | ---------- | ------ |
| 1     | The expiring-items listing | #115  | none       | Done   |

```text
1 expiring-items listing (#115)
```

Two agents write the phase at the same time, on separate files. One `planned-code-writer` agent owns
the code of the pantry's expiry logic and the pantry collection, and one `test-writer` agent owns
the specs for both.

## Phase 1: The Expiring-Items Listing

This phase lands as issue #115.

### Depends On

This phase depends on no other phase and on no decision.

### Done When

- [x] An item expiring on the start day, 2026-03-01, is listed for a 7-day window from that day, and
      the pantry collection's new listing returns it. (Dec 12 2026: landed in #120)
- [x] An item expiring on the last day of the window, 2026-03-08, is listed for that window. (Dec 12
      2026: landed in #120)
- [x] An item expiring the day after the window, 2026-03-09, is not listed for that window. (Dec 12
      2026: landed in #120)
- [x] An item with no expiry date is left out of the listing, whatever the start day and the number
      of days, and listing it raises no error. (Dec 12 2026: landed in #120)
- [x] The listing keeps the pantry's name order, as the low-stock listing does. (Dec 12 2026: landed
      in #120)
- [x] The new listing is reachable from the pantry package's public entry. (Dec 12 2026: landed in
      #120)

## Related Plans

No other plan relates to this one.

## Amendment Log

- Dec 12 2026: the plan states what happens to an item with no expiry date: it is left out and
  raises no error, in the Design section and the fourth `Done When` item;
  expiring-items-Dec122026.md.
