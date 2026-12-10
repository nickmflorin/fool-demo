import type { IReviewEngine, IRuleFrontMatter, SeverityBand } from './types.mts';
import type { FeedbackSeverity } from '../../config/pull-requests/feedback/rating.mts';
import type { RuleFrontMatterKey } from '../../config/rules.mts';
import type {
  IClassification,
  IClassificationRegistry,
} from '../github/reviews/classifications/types.mts';

import { FeedbackSeverities } from '../../config/pull-requests/feedback/rating.mts';
import {
  RuleCorpus,
  RuleFrontMatterKeyPlacement,
  RuleFrontMatterKeys,
  RuleGenre,
  RuleKeyPlacement,
  RuleReviewShape,
  RuleSeverityBandKey,
  SeverityKind,
} from '../../config/rules.mts';
import { Lazy } from '../base/index.mts';

export interface Check<Context, Finding = string> {
  readonly applies: (context: Context) => boolean;
  readonly message: (context: Context) => Finding;
}

/**
 * Defines what a {@link ReviewEngine} reads of a rule: where it sits, the corpus and genre it
 * belongs to, and its frontmatter.
 */
export interface ReviewSubject {
  readonly corpus: RuleCorpus;
  readonly frontMatter: IRuleFrontMatter;
  readonly genre: RuleGenre;
  readonly lookForCount: number;
  readonly path: string;
  readonly sources: readonly string[];
  readonly unresolvedGroundedIn: readonly string[];
}

interface KeyContext {
  readonly key: string;
  readonly level: RuleKeyPlacement;
  readonly placement: null | RuleKeyPlacement;
  readonly subject: ReviewSubject;
}

interface SchemaIssueContext {
  readonly issue: string;
  readonly subject: ReviewSubject;
}

interface TagContext {
  readonly classification: IClassification | null;
  readonly earlier: readonly string[];
  readonly subject: ReviewSubject;
  readonly tag: string;
}

interface PairContext {
  readonly ancestor: IClassification;
  readonly descendant: IClassification;
  readonly subject: ReviewSubject;
}

interface RungContext {
  readonly registry: IClassificationRegistry;
  readonly rung: string;
  readonly subject: ReviewSubject;
}

interface BandContext {
  readonly band: SeverityBand;
  readonly label: string;
  readonly subject: ReviewSubject;
}

interface BoundContext {
  readonly bound: typeof RuleSeverityBandKey.Max | typeof RuleSeverityBandKey.Min;
  readonly label: string;
  readonly registry: IClassificationRegistry;
  readonly rung: string;
}

interface LensBoundContext {
  readonly bound: typeof RuleSeverityBandKey.Max | typeof RuleSeverityBandKey.Min;
  readonly registry: IClassificationRegistry;
  readonly rung: string;
  readonly subject: ReviewSubject;
}

interface RangeContext {
  readonly label: string;
  readonly max: FeedbackSeverity;
  readonly min: FeedbackSeverity;
  readonly registry: IClassificationRegistry;
}

export const findingsOf = <Context, Finding = string>(
  checks: readonly Check<Context, Finding>[],
  context: Context,
): Finding[] => checks.flatMap(check => (check.applies(context) ? [check.message(context)] : []));

const isRuleFrontMatterKey = (key: string): key is RuleFrontMatterKey =>
  RuleFrontMatterKeys.includes(key as RuleFrontMatterKey);

const placementOf = (key: string): null | RuleKeyPlacement =>
  isRuleFrontMatterKey(key) ? RuleFrontMatterKeyPlacement[key] : null;

const KeyChecks: Record<RuleKeyPlacement, readonly Check<KeyContext>[]> = {
  [RuleKeyPlacement.Review]: [
    {
      applies: ({ placement }) => placement !== RuleKeyPlacement.Review,
      message: ({ key, subject }) =>
        `${subject.path}: declares the unknown key "${key}" under "review"`,
    },
  ],
  [RuleKeyPlacement.Top]: [
    {
      applies: ({ placement }) => placement === null,
      message: ({ key, subject }) => `${subject.path}: declares the unknown key "${key}"`,
    },
    {
      applies: ({ placement }) => placement === RuleKeyPlacement.Review,
      message: ({ key, subject }) =>
        `${subject.path}: declares the unknown key "${key}" — it now lives under "review"`,
    },
  ],
};

const GroundedInOutsideLens: Check<ReviewSubject> = {
  applies: ({ frontMatter }) => frontMatter.groundedIn.length > 0,
  message: ({ path }) => `${path}: declares "grounded-in", which only a review lens may`,
};

const GenreSubjectChecks: Record<RuleGenre, readonly Check<ReviewSubject>[]> = {
  [RuleGenre.Lens]: [],
  [RuleGenre.Rule]: [GroundedInOutsideLens],
};

const SchemaIssueChecks: readonly Check<SchemaIssueContext>[] = [
  {
    applies: () => true,
    message: ({ issue, subject }) =>
      `${subject.path}: declares a "review" that fails its schema at ${issue}`,
  },
];

const NestedSubjectChecks: readonly Check<ReviewSubject>[] = [
  {
    applies: ({ frontMatter }) => frontMatter.classifications.length === 0,
    message: ({ path }) =>
      `${path}: declares no "classifications" under "review" — every rule and lens names ` +
      `at least one review type from the classification registry`,
  },
];

const TagChecks: readonly Check<TagContext>[] = [
  {
    applies: ({ classification }) => classification === null,
    message: ({ subject, tag }) =>
      `${subject.path}: names "${tag}" under "classifications", which is not in the registry`,
  },
  {
    applies: ({ classification, earlier, tag }) => classification !== null && earlier.includes(tag),
    message: ({ subject, tag }) => `${subject.path}: names "${tag}" twice under "classifications"`,
  },
];

const LocalTagChecks: readonly Check<TagContext>[] = [
  {
    applies: ({ classification }) => classification === null,
    message: ({ subject, tag }) =>
      `${subject.path}: names "${tag}" under "classifications", which is not in the ` +
      `committed registry — a local rule may only use its tags`,
  },
];

const PairChecks: readonly Check<PairContext>[] = [
  {
    applies: ({ ancestor, descendant }) => descendant.isDescendantOf(ancestor.code),
    message: ({ ancestor, descendant, subject }) =>
      `${subject.path}: names "${ancestor.code}" and its descendant "${descendant.code}" under ` +
      `"classifications" — the ancestor already selects the descendant, so name only one`,
  },
];

const RungChecks: readonly Check<RungContext>[] = [
  {
    applies: ({ registry, rung }) => !registry.isRung(rung),
    message: ({ rung, subject }) =>
      `${subject.path}: declares the severity "${rung}", which is not a rung — the ` +
      `rungs are ${FeedbackSeverities.join(', ')}`,
  },
];

const BoundRungChecks: readonly Check<BoundContext>[] = [
  {
    applies: ({ registry, rung }) => !registry.isRung(rung),
    message: ({ bound, label, rung }) =>
      `${label} names "${rung}" as its "${bound}", which is not a rung — the rungs ` +
      `are ${FeedbackSeverities.join(', ')}`,
  },
];

const RangeChecks: readonly Check<RangeContext>[] = [
  {
    applies: ({ max, min, registry }) => registry.compareRungs(min, max) > 0,
    message: ({ label, max, min }) =>
      `${label} has a "min" of "${min}" above its "max" of "${max}"`,
  },
];

const LensSourceChecks: readonly Check<ReviewSubject>[] = [
  {
    applies: ({ lookForCount, sources }) => sources.length !== lookForCount,
    message: ({ lookForCount, path, sources }) =>
      `${path}: declares ${sources.length} source url(s) and ${lookForCount} ` +
      `look-for(s) — every source names what the reviewer is looking for in it, or the ` +
      `fetch is a page with no question`,
  },
];

const LensBoundChecks: readonly Check<LensBoundContext>[] = [
  {
    applies: ({ registry, rung }) => !registry.isRung(rung),
    message: ({ bound, rung, subject }) =>
      `${subject.path}: a severity band sets ${bound} to "${rung}", which is not a rung — the ` +
      `ladder's vocabulary is closed: ${FeedbackSeverities.join(', ')}`,
  },
];

const GenreBandChecks: Record<RuleGenre, readonly Check<BandContext>[]> = {
  [RuleGenre.Lens]: [
    {
      applies: ({ band }) => band.min === null || band.max === null,
      message: ({ label }) => `${label} on a lens needs both a "min" and a "max"`,
    },
    {
      applies: ({ band }) => band.when.length === 0,
      message: ({ label }) => `${label} on a lens needs a "when" naming what the band applies to`,
    },
  ],
  [RuleGenre.Rule]: [
    {
      applies: ({ band }) => band.min === null && band.max === null,
      message: ({ label }) => `${label} on a rule needs a "min", a "max", or both`,
    },
  ],
};

const GenreAbsentSeverityChecks: Record<RuleGenre, readonly Check<ReviewSubject>[]> = {
  [RuleGenre.Lens]: [
    {
      applies: () => true,
      message: ({ path }) => `${path}: is a review lens and declares no "severity" under "review"`,
    },
  ],
  [RuleGenre.Rule]: [],
};

const shapeMessage = ({ frontMatter, path }: ReviewSubject): string =>
  `${path}: declares its review in the ${frontMatter.reviewShape} shape — a committed ` +
  `rule declares "reviewers", "classifications", "severity" and "grounded-in" in a "review" ` +
  `entry of its "enforcement" list`;

const ShapeChecks: Record<RuleReviewShape, (engine: ReviewEngine) => readonly string[]> = {
  [RuleReviewShape.Absent]: ({ subject }) => [shapeMessage(subject)],
  [RuleReviewShape.Legacy]: ({ subject }) => [shapeMessage(subject)],
  [RuleReviewShape.Nested]: ({ nestedDefects }) => nestedDefects,
};

const LocalShapeChecks: Record<RuleReviewShape, (engine: ReviewEngine) => readonly string[]> = {
  [RuleReviewShape.Absent]: () => [],
  [RuleReviewShape.Legacy]: () => [],
  [RuleReviewShape.Nested]: ({ localTagDefects }) => localTagDefects,
};

const CorpusReviewChecks: Record<RuleCorpus, (engine: ReviewEngine) => readonly string[]> = {
  [RuleCorpus.Committed]: ({ committedDefects }) => committedDefects,
  [RuleCorpus.Local]: engine => LocalShapeChecks[engine.subject.frontMatter.reviewShape](engine),
};

/**
 * Checks a rule's review declaration against a classification registry, and resolves the tags the
 * rule declares to the registry's classifications.
 */
export class ReviewEngine implements IReviewEngine {
  readonly #classificationBranches = new Lazy((): readonly IClassification[] =>
    [
      ...new Map(
        this.registeredClassifications.map(({ root }) => [root.code, root] as const),
      ).values(),
    ]
      .filter(root => !root.isDefaultExcluded)
      .toSorted((first, second) => (first.code < second.code ? -1 : 1)),
  );
  readonly #registry: IClassificationRegistry;
  readonly #subject: ReviewSubject;
  readonly #registeredClassifications = new Lazy((): readonly IClassification[] =>
    this.#subject.frontMatter.classifications.flatMap(tag => this.#registry.find(tag) ?? []),
  );

  public constructor(subject: ReviewSubject, registry: IClassificationRegistry) {
    this.#subject = subject;
    this.#registry = registry;
  }

  public get classificationBranches(): readonly IClassification[] {
    return this.#classificationBranches.value;
  }

  public get committedDefects(): readonly string[] {
    if (this.#subject.frontMatter.isMalformed) {
      return [
        `${this.#subject.path}: has malformed frontmatter, so no review declaration can be read`,
      ];
    }
    return [
      ...this.#keyDefects(),
      ...ShapeChecks[this.#subject.frontMatter.reviewShape](this),
      ...findingsOf(GenreSubjectChecks[this.#subject.genre], this.#subject),
    ];
  }

  public get defects(): readonly string[] {
    if (!this.#subject.frontMatter.isPresent) {
      return [];
    }
    return CorpusReviewChecks[this.#subject.corpus](this);
  }

  public get lensContractDefects(): readonly string[] {
    return [...findingsOf(LensSourceChecks, this.#subject), ...this.lensReferenceDefects];
  }

  public get lensReferenceDefects(): readonly string[] {
    return [
      ...this.#subject.frontMatter.severityBounds.flatMap(({ bound, rung }) =>
        findingsOf(LensBoundChecks, {
          bound,
          registry: this.#registry,
          rung,
          subject: this.#subject,
        }),
      ),
      ...this.#subject.unresolvedGroundedIn.map(
        grounding =>
          `${this.#subject.path}: \`grounded-in\` names ${grounding}, which is no rule of the ` +
          'library, so the area cites a rule nothing can read',
      ),
    ];
  }

  public get localTagDefects(): readonly string[] {
    const schemaDefects = this.#schemaDefects();
    return schemaDefects.length > 0
      ? schemaDefects
      : this.#tagContexts().flatMap(context => findingsOf(LocalTagChecks, context));
  }

  public get nestedDefects(): readonly string[] {
    const schemaDefects = this.#schemaDefects();
    if (schemaDefects.length > 0) {
      return schemaDefects;
    }
    return [
      ...findingsOf(NestedSubjectChecks, this.#subject),
      ...this.#tagContexts().flatMap(context => findingsOf(TagChecks, context)),
      ...this.#pairContexts().flatMap(context => findingsOf(PairChecks, context)),
      ...this.#severityDefects(),
    ];
  }

  public get registeredClassifications(): readonly IClassification[] {
    return this.#registeredClassifications.value;
  }

  public get subject(): ReviewSubject {
    return this.#subject;
  }

  #boundContexts(band: SeverityBand, label: string): readonly BoundContext[] {
    return [RuleSeverityBandKey.Min, RuleSeverityBandKey.Max].flatMap(bound => {
      const rung = band[bound];
      return rung === null ? [] : [{ bound, label, registry: this.#registry, rung }];
    });
  }

  #keyDefects(): readonly string[] {
    return [
      ...this.#subject.frontMatter.topLevelKeys.map(
        (key): KeyContext => ({
          key,
          level: RuleKeyPlacement.Top,
          placement: placementOf(key),
          subject: this.#subject,
        }),
      ),
      ...this.#subject.frontMatter.reviewKeys.map(
        (key): KeyContext => ({
          key,
          level: RuleKeyPlacement.Review,
          placement: placementOf(key),
          subject: this.#subject,
        }),
      ),
    ].flatMap(context => findingsOf(KeyChecks[context.level], context));
  }

  #pairContexts(): readonly PairContext[] {
    const known = [
      ...new Map(
        this.#subject.frontMatter.classifications.flatMap(tag => {
          const classification = this.#registry.find(tag);
          return classification === null ? [] : [[classification.code, classification] as const];
        }),
      ).values(),
    ];
    return known.flatMap(ancestor =>
      known.map((descendant): PairContext => ({ ancestor, descendant, subject: this.#subject })),
    );
  }

  #rangeContexts({ max, min }: SeverityBand, label: string): readonly RangeContext[] {
    return min !== null && max !== null && this.#registry.isRung(max) && this.#registry.isRung(min)
      ? [{ label, max, min, registry: this.#registry }]
      : [];
  }

  #schemaDefects(): readonly string[] {
    return this.#subject.frontMatter.reviewSchemaIssues.flatMap(issue =>
      findingsOf(SchemaIssueChecks, { issue, subject: this.#subject }),
    );
  }

  #severityDefects(): string[] {
    const severity = this.#subject.frontMatter.severity;
    switch (severity.kind) {
      case SeverityKind.Absent:
        return findingsOf(GenreAbsentSeverityChecks[this.#subject.genre], this.#subject);
      case SeverityKind.Bands:
        return severity.bands.flatMap((band, position) => {
          const label = `${this.#subject.path}: severity band ${position + 1}`;
          return [
            ...this.#boundContexts(band, label).flatMap(context =>
              findingsOf(BoundRungChecks, context),
            ),
            ...this.#rangeContexts(band, label).flatMap(context =>
              findingsOf(RangeChecks, context),
            ),
            ...findingsOf(GenreBandChecks[this.#subject.genre], {
              band,
              label,
              subject: this.#subject,
            }),
          ];
        });
      case SeverityKind.Rung:
        return findingsOf(RungChecks, {
          registry: this.#registry,
          rung: severity.rung,
          subject: this.#subject,
        });
    }
  }

  #tagContexts(): readonly TagContext[] {
    return this.#subject.frontMatter.classifications.map(
      (tag, position): TagContext => ({
        classification: this.#registry.find(tag),
        earlier: this.#subject.frontMatter.classifications.slice(0, position),
        subject: this.#subject,
        tag,
      }),
    );
  }
}
