<!-- Generated from .rule-library/code-quality/database-migrations.md by `yarn rules:build` — edit the library file, never this one. Rule body: a2ba428a0462 -->

# Database Migrations

Five constraints bind every migration, and four of them follow from one fact: the whole pending
batch runs inside a single transaction, during app boot, before the process listens. What that
mechanism does, and what a failed batch leaves behind, is
`docs/wiki/reference/database/migrations.md`.

## Never Write a Statement That Cannot Run Inside a Transaction
- **Build the index without the modifier and keep the batch small instead.**
- **Assert it in the migration's own spec.**

## Keep the Batch Small
- **Ship a migration as soon as it is written rather than accumulating several behind a release.**

## Prefer Idempotent Statements
- **Write `IF NOT EXISTS`, `IF EXISTS` and `ADD COLUMN IF NOT EXISTS` wherever they cost nothing, since the databases this schema runs on reached their current shape by more than one route.**

## Never Edit an Applied Migration
- **An applied migration is never edited: its row is already in every ledger, so the edit runs nowhere on the databases that have it, and a fresh database replays the file as edited.**
- **A correction is a new migration that converges any state to the target shape.**
- **The rule holds for a migration that failed as much as for one that succeeded.**

## Applying the Convention
- **An applied migration is never brought into conformance, because the edit that would do it is the fifth violation.**
- **An unapplied migration, written on a branch and not yet merged, is ordinary code and is corrected in place.**

Full rule: .rule-library/code-quality/database-migrations.md
