import type { FeedbackSeverity, FeedbackSeverityBand } from './pull-requests/feedback/rating.mts';

export const ClassificationSplitBranches = 3;

export const ClassificationMode = Object.freeze({ Fixed: 'fixed', Grid: 'grid' } as const);

export type ClassificationMode = (typeof ClassificationMode)[keyof typeof ClassificationMode];

/**
 * Defines the range of rungs a classification spans, from its `min` to its `max`.
 */
export type ClassificationBand = FeedbackSeverityBand;

export interface ClassificationSpecNode {
  readonly band?: ClassificationBand;
  readonly children?: Readonly<Record<string, ClassificationSpecNode>>;
  readonly defaultExcluded?: boolean;
  readonly floor?: FeedbackSeverity | null;
  /**
   * Whether feedback tagged with the classification is kept off the committed-rule floor, taken
   * from the parent where it is left out.
   */
  readonly holdsAgainstRuleFloor?: boolean;
  readonly mode?: ClassificationMode;
}

export interface ClassificationSpecRoot extends ClassificationSpecNode {
  readonly band: ClassificationBand;
  readonly defaultExcluded: boolean;
  readonly floor: FeedbackSeverity | null;
  readonly holdsAgainstRuleFloor: boolean;
  readonly mode: ClassificationMode;
}

/**
 * Defines the shape of a table of top-level classification specs by slug, which lets a registry be
 * built over any table and not only the committed one.
 */
export type ClassificationSpecTable = Readonly<Record<string, ClassificationSpecRoot>>;

const FullBand = { max: 'blocking', min: 'nit' } as const;

export const ClassificationSpec = {
  ai: {
    band: FullBand,
    children: { agents: {}, context: {}, skills: {} },
    defaultExcluded: false,
    floor: null,
    holdsAgainstRuleFloor: false,
    mode: ClassificationMode.Grid,
  },
  architecture: {
    band: { max: 'fix', min: 'fix' },
    children: {
      boundaries: {},
      components: {},
      dependencies: {},
      modules: {},
      nestjs: {},
      placement: {},
      'react-router': {},
      'server-first': {},
      state: {},
    },
    defaultExcluded: false,
    floor: null,
    holdsAgainstRuleFloor: false,
    mode: ClassificationMode.Fixed,
  },
  build: {
    band: FullBand,
    children: { ci: {}, config: {}, guardrails: {}, versions: {}, workspace: {} },
    defaultExcluded: false,
    floor: null,
    holdsAgainstRuleFloor: false,
    mode: ClassificationMode.Grid,
  },
  correctness: {
    band: FullBand,
    children: {
      async: {},
      contract: {},
      data: {},
      errors: { floor: 'fix' },
      react: {},
      typing: { children: { exhaustiveness: { floor: 'fix' } } },
    },
    defaultExcluded: false,
    floor: null,
    holdsAgainstRuleFloor: false,
    mode: ClassificationMode.Grid,
  },
  documentation: {
    band: { max: 'fix', min: 'nit' },
    children: {
      /**
       * The classification of feedback on a plan's own bookkeeping: a ticked item, a landing note,
       * a status cell, or a rewording that changes no fact.
       *
       * Feedback on that bookkeeping is never more than a nit, even where it breaks a committed
       * rule.
       */
      bookkeeping: { band: { max: 'nit', min: 'nit' }, holdsAgainstRuleFloor: true },
      comments: {},
      examples: {},
      jsdoc: {},
      placement: {},
      prose: {},
      structure: {},
      truth: { floor: 'fix' },
    },
    defaultExcluded: false,
    floor: null,
    holdsAgainstRuleFloor: false,
    mode: ClassificationMode.Fixed,
  },
  performance: {
    band: { max: 'blocking', min: 'fix' },
    children: { bundle: {}, compute: {}, network: {}, render: {} },
    defaultExcluded: false,
    floor: 'fix',
    holdsAgainstRuleFloor: false,
    mode: ClassificationMode.Grid,
  },
  process: {
    band: { max: 'fix', min: 'nit' },
    children: { commits: {}, session: {}, skills: {} },
    defaultExcluded: true,
    floor: null,
    holdsAgainstRuleFloor: false,
    mode: ClassificationMode.Fixed,
  },
  security: {
    band: { max: 'blocking', min: 'fix' },
    children: {
      auth: {},
      exposure: {},
      input: { floor: 'fix' },
      secrets: {},
      'supply-chain': {},
    },
    defaultExcluded: false,
    floor: null,
    holdsAgainstRuleFloor: false,
    mode: ClassificationMode.Grid,
  },
  simplicity: {
    band: { max: 'nit', min: 'nit' },
    children: {
      /**
       * The simplicity classification for complexity, whose feedback is never a nit, unlike the
       * rest of simplicity's.
       */
      complexity: { band: { max: 'fix', min: 'fix' }, floor: 'fix' },
      consistency: {},
      economy: {},
      indirection: {},
      naming: {},
      redundancy: {},
    },
    defaultExcluded: false,
    floor: null,
    holdsAgainstRuleFloor: false,
    mode: ClassificationMode.Fixed,
  },
  testing: {
    band: { max: 'fix', min: 'nit' },
    children: { assertions: {}, scope: {}, setup: {}, structure: {} },
    defaultExcluded: false,
    floor: null,
    holdsAgainstRuleFloor: false,
    mode: ClassificationMode.Fixed,
  },
  ux: {
    band: { max: 'fix', min: 'nit' },
    children: { accessibility: {}, copy: {}, feedback: {}, layout: {} },
    defaultExcluded: false,
    floor: null,
    holdsAgainstRuleFloor: false,
    mode: ClassificationMode.Grid,
  },
} as const satisfies Readonly<Record<string, ClassificationSpecRoot>>;

type ClassificationSpecCodes<Parent extends string, Children> = {
  [Slug in keyof Children & string]:
    | `${Parent}.${Slug}`
    | (Children[Slug] extends { readonly children: infer Grandchildren }
        ? ClassificationSpecCodes<`${Parent}.${Slug}`, Grandchildren>
        : never);
}[keyof Children & string];

export type ClassificationCodesOf<Table extends ClassificationSpecTable> = Extract<
  {
    [Slug in keyof Table & string]: ClassificationSpecCodes<Slug, Table[Slug]['children']> | Slug;
  }[keyof Table & string],
  string
>;

/**
 * Defines the dotted code of any classification in the registry, a top-level one and every
 * descendant alike.
 */
export type ClassificationCode = ClassificationCodesOf<typeof ClassificationSpec>;
