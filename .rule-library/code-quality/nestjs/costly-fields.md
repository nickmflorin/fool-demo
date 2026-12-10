---
description:
  'A costly GraphQL field resolves on selection through a request-scoped loader that batches the
  list, keys by everything its answer depends on and rejects a miss, never on an argument switch,
  and its REST twin always carries it'
paths:
  - 'services/api/src/**/*.<typescript-non-jsx>'
select:
  acts: ['plan', 'design-document']
  exclude: ['<spec-file>']
  design-units: ['prose', 'code-block', 'table']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.nestjs', 'correctness.contract']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/nestjs/costly-fields.md -->

# Costly Fields

A costly field is one that costs work to compute beyond the row it sits on, such as a total over
other rows. On a GraphQL surface it resolves on selection, and its REST twin always carries it.

## A Costly Field Resolves on Selection

- **A costly GraphQL field is never switched on by an argument that leaves it nullable for "not
  asked".** Field selection is the switch, so a second one is never added beside it.
- **A costly field is a `@ResolveField`, resolved only when a query selects it.**
- **Its type is what it can actually answer**: non-null where every parent has a value, and nullable
  only where a parent genuinely has none.
- **It is batched per request**, through a request-scoped DataLoader, so a list costs a fixed number
  of queries whatever its length.
- **Its field resolver lives in a resolver class apart from the operation resolver**, so the
  operation resolver stays a singleton while the loader is request-scoped.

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

### A Loader Whose Answer Depends on More Than the Row

- **The loader is keyed by everything the answer depends on beyond the row's id**, such as the
  caller's tenant, id and role, with one batch per such key, so a cached answer never crosses
  callers.
- **A key missing from the batch result rejects that key's load with an `Error` naming it, never a
  default value**: the batch's keys are invariant ids, so a miss is a defect, per
  `docs/wiki/practices/code-quality/style/lookup-misses.md`.
- **The field resolver reads the loader and holds no logic of its own**: every decision about the
  answer sits in the service the batch calls.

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

## The REST Twin Always Carries a Costly Field

- **The REST twin always includes a costly field**, because REST has no field selection. The service
  computes it for the whole response in a fixed number of queries.
- **The field sits on the REST response type and not on the GraphQL object type's own projection**,
  which keeps the parity `docs/wiki/practices/code-quality/nestjs/api-surfaces.md` requires: the
  same data from the same service.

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

## Arguments That Shape the Rows

- **An argument that filters, sorts or pages rows is not a switch for a field, and this rule does
  not reach it.**
