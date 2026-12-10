<!-- Rule-sync: 4baffb996275 -->

# Costly Fields

This page sets how a field that costs work to compute reaches each of a NestJS api's two surfaces.

## Content

A costly field is one that costs work to compute beyond the row it sits on, such as a total over
other rows. GraphQL already lets a caller say whether it wants such a field, by selecting it, so the
field is resolved on selection, batched per request, and typed by what it can answer. REST cannot
select, so its twin always carries the field.

### What Belongs Here

This page sets how a costly field is switched on, typed and batched on the GraphQL surface, and how
its REST twin carries it. The rule does not reach a test file: a `*.test.*` or `*.spec.*` file is
outside it.

### What Does Not

Two neighboring subjects are covered elsewhere:

- **Which surface leads, and what parity between the two means**: [API Surfaces](./api-surfaces.md)
- **How a service expresses a failure to the adapters over it**:
  [Service Boundaries](./service-boundaries.md)

## An Argument Is a Second Switch for One Intent

The tempting design adds a boolean argument to the operation, `withTaskCount: true`, fills the field
only where a caller passes it, and declares the field nullable for every other read. That puts two
switches on one intent: a caller has to select the field and also remember the argument, and a
caller that selects it without the argument receives `null`. The null then carries two meanings at
once, "nobody asked" and "there is none", and nothing in the schema tells them apart, so every
reader handles a null that, for the reads it actually makes, never means anything.

```typescript
// Disallowed: a boolean argument switches the costly field on, so its type admits a null that
// means "not asked", and a reader cannot tell it from a real absence.
@ObjectType()
export class ProjectView {
  @Field(() => ID)
  id!: string;

  @Field(() => Int, { nullable: true })
  openTaskCount!: null | number;
}

@Resolver(() => ProjectView)
export class ProjectResolver {
  constructor(private readonly projects: ProjectService) {}

  @typedQuery(() => [ProjectView])
  myProjects(
    @CurrentUser() user: User,
    @Args('withTaskCount', { defaultValue: false }) withTaskCount: boolean,
  ): Promise<ProjectView[]> {
    return this.projects.listFor(user.id, { withTaskCount });
  }
}

// Correct: the field resolves only when selected, is typed by what it answers, and a
// request-scoped loader in a resolver class of its own batches it across the list.
@ObjectType()
export class ProjectView {
  @Field(() => ID)
  id!: string;
}

@Resolver(() => ProjectView)
export class ProjectResolver {
  constructor(private readonly projects: ProjectService) {}

  @typedQuery(() => [ProjectView])
  myProjects(@CurrentUser() user: User): Promise<ProjectView[]> {
    return this.projects.listFor(user.id);
  }
}

@Injectable({ scope: Scope.REQUEST })
export class OpenTaskCountLoader extends DataLoader<string, number> {
  constructor(projects: ProjectService) {
    super(projectIds => projects.openTaskCounts(projectIds));
  }
}

@Resolver(() => ProjectView)
export class ProjectTaskCountResolver {
  constructor(private readonly openTaskCounts: OpenTaskCountLoader) {}

  @ResolveField(() => Int)
  openTaskCount(@Parent() project: ProjectView): Promise<number> {
    return this.openTaskCounts.load(project.id);
  }
}
```

## The Field Resolves on Selection, Batched per Request

A `@ResolveField` runs only when a query selects the field, so the cost is paid exactly by the reads
that want the value and the operation needs no argument for it. Its type can then say what the field
actually answers: an `Int!` where every parent has a count, and a nullable type only where a parent
genuinely has no value.

A field resolver runs once per parent, so a list of 50 projects calls it 50 times. Resolved naively,
that is the N+1 shape that
[Work Over a Set Is Done Once for the Set](../async-concurrency.md#work-over-a-set-is-done-once-for-the-set)
forbids. A request-scoped DataLoader collects every key the request asks for in one tick and hands
them to one batch function, so a list costs a fixed number of queries whatever its length, and the
loader's cache dies with the request rather than leaking one caller's figures into another's.

The field resolver lives in a resolver class of its own because Nest's injection scope bubbles up
the dependency chain: a class that injects a request-scoped provider becomes request-scoped itself.
Kept apart, only the small field resolver is built per request, and the operation resolver stays the
singleton it was.

### A Loader Whose Answer Depends on More Than the Row

A DataLoader caches each answer under its key for the life of the request. Where the answer depends
only on the row, the row's id is the whole key. Where it also depends on who asks, such as an
order's shipping eligibility for the viewer, a loader keyed by the order alone serves the first
caller's answer to every later caller in the request that asks about the same order, and nothing in
its type stops two callers from sharing it. One batch per key of everything the answer depends on
(the caller's tenant, id and role) keeps each caller's answers apart, and the batch function
receives the caller once rather than reading it per row.

DataLoader requires the batch function to return one value per key, in the order of the keys. A key
the service returned no answer for is a defect, because the service was handed that id and dropped
it. A default in its place reads as a real answer, so the defect never surfaces. An `Error` returned
for that key rejects that key's load alone: the field's error names the row, and the rest of the
list still resolves. That is the invariant row of [Lookup Misses](../style/lookup-misses.md),
applied to a batch.

The field resolver runs once per row and only on the GraphQL surface. A decision written there, such
as a branch on the caller's role, skips the batch for the rows it answers, and the REST twin, which
computes through the service, never makes it, so the two surfaces answer differently. Every decision
therefore sits in the service the batch calls, and the field resolver only reads the loader:

```typescript
// Disallowed: one batch per request keyed by the order alone, so a second viewer in the same
// request reads the first viewer's answer; a miss falls back to a default; and the field resolver
// decides part of the answer itself.
@Injectable({ scope: Scope.REQUEST })
export class ShippingEligibilityLoader extends DataLoader<string, ShippingEligibility> {
  constructor(shipping: ShippingService) {
    super(async orderIds => {
      const answers = await shipping.eligibilityForMany(orderIds);
      return orderIds.map(orderId => answers.get(orderId) ?? ShippingEligibility.Standard);
    });
  }
}

@Resolver(() => OrderView)
export class OrderShippingResolver {
  constructor(private readonly eligibility: ShippingEligibilityLoader) {}

  @ResolveField(() => ShippingEligibility)
  shippingEligibility(
    @Parent() order: OrderView,
    @CurrentUser() viewer: Viewer,
  ): Promise<ShippingEligibility> {
    if (viewer.role === ViewerRole.Staff) {
      return Promise.resolve(ShippingEligibility.Express);
    }
    return this.eligibility.load(order.id);
  }
}

// Correct: one batch per viewer key, a miss rejects that order's load, and the field resolver only
// reads the loader.
type ShippingEligibilityBatch = DataLoader<string, ShippingEligibility>;

@Injectable({ scope: Scope.REQUEST })
export class ShippingEligibilityLoader {
  private readonly batches = new Map<string, ShippingEligibilityBatch>();

  constructor(private readonly shipping: ShippingService) {}

  forViewer(viewer: Viewer): ShippingEligibilityBatch {
    const key = [viewer.tenantId, viewer.userId, viewer.role].join(':');
    const existing = this.batches.get(key);
    if (existing !== undefined) {
      return existing;
    }
    const batch: ShippingEligibilityBatch = new DataLoader(async orderIds => {
      const answers = await this.shipping.eligibilityForMany(orderIds, viewer);
      return orderIds.map(
        orderId =>
          answers.get(orderId) ?? new Error(`No shipping eligibility was derived for ${orderId}`),
      );
    });
    this.batches.set(key, batch);
    return batch;
  }
}

@Resolver(() => OrderView)
export class OrderShippingResolver {
  constructor(private readonly eligibility: ShippingEligibilityLoader) {}

  @ResolveField(() => ShippingEligibility)
  shippingEligibility(
    @Parent() order: OrderView,
    @CurrentUser() viewer: Viewer,
  ): Promise<ShippingEligibility> {
    return this.eligibility.forViewer(viewer).load(order.id);
  }
}
```

## The REST Twin Always Carries the Field

REST has no field selection, so a route cannot ask for a resolved field or leave it out. Copying the
GraphQL argument across as a query parameter would bring the same second switch and the same
ambiguous null to the REST response type. The REST twin therefore always includes the field, and the
service computes it for the whole response in a fixed number of queries. The REST caller pays for
the figure whether or not it reads it, which is the cost of a surface that cannot select, and the
two surfaces still answer the same data:

```typescript
// Disallowed: the REST twin copies the GraphQL switch as a query parameter, so its caller has to
// know to ask, and the response type admits the same "not asked" null.
@Get()
list(
  @CurrentUser() user: User,
  @Query('withTaskCount') withTaskCount?: boolean,
): Promise<ProjectResponse[]> {
  return this.projects.listFor(user.id, { withTaskCount });
}

// Correct: the REST twin always carries the field, and the service computes it for the whole list
// in one query.
@Get()
list(@CurrentUser() user: User): Promise<ProjectWithTaskCountResponse[]> {
  return this.projects.listWithOpenTaskCounts(user.id);
}
```

The field therefore sits on the REST response type and stays off the GraphQL object type's own
projection. That is still parity in the sense [API Surfaces](./api-surfaces.md) sets: both surfaces
answer the same data from the same service, without sharing one transfer object.

## Arguments That Shape the Rows Are Not Switches

An argument that filters, sorts or pages the rows an operation returns changes which data comes
back, not whether a field is computed, so this rule does not reach it. Field selection cannot
express "only the open projects" or "the second page", and an argument is the right tool for both.
