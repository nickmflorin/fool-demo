---
description:
  'A migration never declares a transaction property or a statement that cannot run inside one,
  stays small and idempotent, and is never edited once applied'
paths:
  - 'services/api/src/migrations/**/*.<typescript-non-jsx>'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.data']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/database-migrations.md -->

# Database Migrations

<!-- illustrative-paths: docs/wiki/reference/database/migrations.md -->

Five constraints bind every migration, and four of them follow from one fact: the whole pending
batch runs inside a single transaction, during app boot, before the process listens. What that
mechanism does, and what a failed batch leaves behind, is
`docs/wiki/reference/database/migrations.md`.

## Never Declare a `transaction` Property

- `MigrationExecutor` throws `ForbiddenTransactionModeOverrideError` before running anything when
  any pending migration declares one, and the error names the transaction mode rather than the file,
  so the migration at fault is found by reading every pending file.
- `services/api/src/migrations/registry.spec.ts` fails the build on a declared property. It reads
  `allMigrations`, so it covers a migration registered in `services/api/src/migrations/registry.ts`
  and says nothing about one that is not.

```typescript
// Disallowed: nothing in the batch runs, and the error does not name this class.
export class AddItemSlugIndex implements MigrationInterface {
  public transaction = false;
}

// Correct: the class declares no transaction of its own, so the batch's own transaction governs it.
export class AddItemSlugIndex implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    /* ... */
  }
}
```

## Never Write a Statement That Cannot Run Inside a Transaction

- `CREATE INDEX CONCURRENTLY` is the one authors reach for.
- **Build the index without the modifier and keep the batch small instead.**
- No central check covers this, because the statement is a string passed to `query`.
- **Assert it in the migration's own spec.** Migrations predating the convention carry no assertion,
  so neighbouring files are not evidence that the constraint is covered.

```typescript
// Every statement the migration's `up` sends to the database, in order.
const sql = await captureQueries(runner => new AddItemSlugIndex().up(runner));

// Disallowed: the spec checks only that the index is built, so a later `CONCURRENTLY` passes.
expect(sql.join('\n')).toContain('CREATE INDEX');

// Correct: the migration's own spec proves the statement it generates stays inside the transaction.
expect(sql.join('\n')).toContain('CREATE INDEX');
expect(sql.join('\n')).not.toContain('CONCURRENTLY');
```

## Keep the Batch Small

A batch holds `ACCESS EXCLUSIVE` on every altered table inside the boot window, while the previous
revision still serves from that database.

- **Ship a migration as soon as it is written rather than accumulating several behind a release.** A
  batch's risk is the sum of its statements, and its lock footprint is every table any of them
  touches.

## Prefer Idempotent Statements

- **Write `IF NOT EXISTS`, `IF EXISTS` and `ADD COLUMN IF NOT EXISTS` wherever they cost nothing,
  since the databases this schema runs on reached their current shape by more than one route.**

```sql
-- Disallowed: fails outright where an earlier route already added the column.
ALTER TABLE personas ADD COLUMN locale varchar(16);

-- Correct: converges to the target shape from either starting state.
ALTER TABLE personas ADD COLUMN IF NOT EXISTS locale varchar(16);
```

## Never Edit an Applied Migration

- **An applied migration is never edited: its row is already in every ledger, so the edit runs
  nowhere on the databases that have it, and a fresh database replays the file as edited.**
- **A correction is a new migration that converges any state to the target shape.** The original
  stays as the record of what was already run.
- **The rule holds for a migration that failed as much as for one that succeeded.** A repair
  migration is safe whether the broken one got partway or not at all, and safe to run more than
  once.

## Applying the Convention

- **An applied migration is never brought into conformance, because the edit that would do it is the
  fifth violation.** A migration already in the ledger stays as it was written, and the four content
  constraints bind the next migration rather than the last one.
- **An unapplied migration, written on a branch and not yet merged, is ordinary code and is
  corrected in place.**
