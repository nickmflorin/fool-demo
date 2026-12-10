<!-- Rule-sync: a2ba428a0462 -->

# Database Migrations

This page argues why a migration declares no transaction property, stays small and idempotent, and
is never edited once it has run.

## Content

Four of the five constraints on a migration in this repository follow from one decision made
elsewhere: the pending batch runs inside a single transaction, during application boot, before the
process listens. This page is what the mechanism costs the author of a migration, which is four
constraints on what a migration may contain and one on what may be done to it afterwards.

The four content constraints are worth stating together because they are one constraint seen from
four angles. A transaction that covers the whole batch is what makes a failed deploy leave the
schema untouched (the property the design exists for), and anything that punctures the transaction,
lengthens it, or assumes a starting state it cannot verify is trading that property away at the
moment it is least visible.

### What Belongs Here

This page governs what a migration may contain, and what may be done to one after it has run.

## The Transaction Is Not Negotiable

Two of the four constraints are the same prohibition written twice, because the two ways of breaking
the transaction look nothing alike.

A migration class declaring `transaction = false` is the direct form. Under the all-or-nothing
transaction mode `MigrationExecutor` refuses the entire batch when any pending migration declares
the property: not the declaring migration, the batch. It throws before running anything. The failure
is therefore maximally misleading: the deploy crash-loops, the error names the transaction mode, and
nothing in it names the file that caused it. An author reading that error looks at the
configuration, which is correct, rather than at the one migration in the batch that set a property.

```typescript
// Disallowed: nothing in the batch runs, and the error does not name this class.
export class AddItemSlugIndex implements MigrationInterface {
  public transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    /* ... */
  }
}

// Correct: the class declares no transaction of its own, so the batch's own transaction governs it.
export class AddItemSlugIndex implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    /* ... */
  }
}
```

`services/api/src/migrations/registry.spec.ts` catches the declared property, so in practice the
cost is a red suite rather than a dead revision. The guard reads `allMigrations`, which means it
covers a migration that was registered in `services/api/src/migrations/registry.ts` and is silent
about one that was not, and an unregistered migration has a larger problem than this rule.

The indirect form is a statement that cannot run inside a transaction, of which
`CREATE INDEX CONCURRENTLY` is the one anybody reaches for. It is also the one that motivates
reaching for `transaction = false` in the first place, which is why the two constraints travel
together: the author who wants the concurrent index is the author who then wants the property. The
resolution is to build the index without the modifier and pay for the lock by keeping the batch
short.

The indirect form has no central check, and the reason is that the statement is a string passed to
`query`, so there is nothing structural to inspect the way a declared property can be inspected.
What stands in its place is a convention rather than a guarantee: an index-creating migration
asserts against its own generated SQL, in its own spec. Migrations predating the convention carry no
such assertion, so the neighbouring files are not evidence that the constraint is covered.

```typescript
// Every statement the migration's `up` sends to the database, in order.
const sql = await captureQueries(runner => new AddItemSlugIndex().up(runner));

// Disallowed: the spec checks only that the index is built, so a later `CONCURRENTLY` passes.
expect(sql.join('\n')).toContain('CREATE INDEX');

// Correct: the migration's own spec proves the statement it generates stays inside the transaction.
expect(sql.join('\n')).toContain('CREATE INDEX');
expect(sql.join('\n')).not.toContain('CONCURRENTLY');
```

The consequence for an author is that the assertion is written rather than inherited. A new
migration that creates an index and whose spec omits it is unguarded, and nothing anywhere reports
the omission.

## Small Batches Are a Lock Discipline

A batch holds `ACCESS EXCLUSIVE` on every table it alters, inside the boot window (the stretch of
application boot before the process listens), while the previous revision is still serving reads and
writes from that same database. Both halves of that sentence matter. The window is bounded, so a
long batch is a failed startup probe rather than a slow one; and the old revision is live, so the
locks are contended rather than free.

The consequence is that batch size is not a matter of taste. A batch's risk is the sum of its
statements and its lock footprint is the union of the tables they touch, so two migrations shipped
separately are strictly safer than the same two shipped together: they fail independently, they lock
less at once, and the failure names a smaller thing. Ship a migration when it is written rather than
accumulating a release's worth.

## Idempotence Is Cheap Insurance

The databases this schema runs on have not arrived at their current shape by one route. Some were
built by running every migration in order from an empty database; others were stamped at a baseline
and have run only what came after. A statement asserting a particular starting state is therefore a
statement that works on the databases that took one route and fails on the ones that took the other,
and which is which is not something the author can see from the migration.

```sql
-- Disallowed: fails outright where an earlier route already added the column.
ALTER TABLE personas ADD COLUMN locale varchar(16);

-- Correct: converges to the target shape from either starting state.
ALTER TABLE personas ADD COLUMN IF NOT EXISTS locale varchar(16);
```

What makes the idempotent form a default rather than a judgment is that the cost is asymmetric. An
idempotent statement run against a database that would have accepted the plain one does exactly the
same thing and costs nothing. A plain statement run against a database that needed the idempotent
one takes the entire batch down, during boot, on whichever environment happened to take the other
route. One side of that trade is free and the other is a dead revision, so there is nothing to
weigh.

## An Applied Migration Is a Record, Not Source

The fifth constraint is different in kind from the other four: it governs what may be done to a
migration rather than what it may contain.

Once a migration has run, its row is in the ledger of every database that ran it (the table in which
a database records each migration it has run), and the ledger is keyed by name rather than by
content. Editing the file therefore changes nothing on those databases, because the row is already
there and the executor will not run it again, while a database created after the edit replays the
file in its new form. The two sets then hold different schemas, both believing they are current, and
nothing anywhere compares them. That is the whole failure: not that the edit is rejected, but that
it silently applies to some databases and not others.

A correction is therefore a new migration, written to converge any state to the target shape rather
than to assume the broken one got to a particular point. The constraint holds for a migration that
failed as much as for one that succeeded: a failed batch rolls back, but the file has still been
distributed, and the next database built from the migrations will run whatever the file now says.

The original stays as it is, because it is no longer a description of what the schema should be. It
is the record of what was already done to it.

## Applying the Convention

There is no bringing an applied migration into conformance, because the edit that would do it is
itself the fifth violation, so a migration in the ledger stays exactly as it was written, however it
was written, and the four content constraints bind the next migration rather than the last one.

An unapplied migration is ordinary code. One written on a branch and not yet merged is corrected in
place like anything else.
