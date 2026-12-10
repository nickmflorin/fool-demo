import type { Result, ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type {
  IClassification,
  IClassificationRegistry,
  ReviewPresetTable,
  ReviewSelectionInput,
} from './types.mts';
import type { ClassificationCode } from '../../../../config/classifications.mts';

import { ReviewPresetDepthLimit } from '../../../../config/review-selection.mts';
import { Lazy } from '../../../base/index.mts';

import { ClassificationRegistry } from './registry.mts';

/**
 * Defines the ways resolving a selection can fail.
 */
export const ReviewSelectionFailure = Object.freeze({
  ConflictingCode: 'conflicting-code',
  ExcludedInclude: 'excluded-include',
  NestedCodes: 'nested-codes',
  PresetCycle: 'preset-cycle',
  PresetTooDeep: 'preset-too-deep',
  UnknownCode: 'unknown-code',
  UnknownPreset: 'unknown-preset',
  VacuousExclude: 'vacuous-exclude',
} as const);

export type ReviewSelectionFailure =
  (typeof ReviewSelectionFailure)[keyof typeof ReviewSelectionFailure];

const ReviewSelectionFailureMessages: Record<ReviewSelectionFailure, (subjects: string) => string> =
  {
    [ReviewSelectionFailure.ConflictingCode]: subjects =>
      `The selection names a code in both the include and the exclude list: ${subjects}`,
    [ReviewSelectionFailure.ExcludedInclude]: subjects =>
      'The selection includes a code that another preset or the caller excludes, so it selects ' +
      `nothing: ${subjects}`,
    [ReviewSelectionFailure.NestedCodes]: subjects =>
      `The selection names an ancestor and its descendant in one list: ${subjects}`,
    [ReviewSelectionFailure.PresetCycle]: subjects =>
      `The selection's presets reference each other in a cycle: ${subjects}`,
    [ReviewSelectionFailure.PresetTooDeep]: subjects =>
      `The selection's presets nest deeper than the limit allows: ${subjects}`,
    [ReviewSelectionFailure.UnknownCode]: subjects =>
      `The selection names a code the registry does not hold: ${subjects}`,
    [ReviewSelectionFailure.UnknownPreset]: subjects =>
      `The selection names a preset the preset table does not hold: ${subjects}`,
    [ReviewSelectionFailure.VacuousExclude]: subjects =>
      `The selection excludes a code that matches nothing the include list selects: ${subjects}`,
  };

/**
 * Defines the failure a {@link ReviewSelectionError} reports and the codes or preset names it
 * concerns.
 */
export interface ReviewSelectionErrorConfig extends ToolingErrorConfig {
  readonly failure: ReviewSelectionFailure;
  readonly subjects: readonly string[];
}

/**
 * An extension of {@link ToolingError} that reports why a review selection could not be resolved.
 */
export class ReviewSelectionError extends ToolingError<ReviewSelectionErrorConfig> {
  public get failure(): ReviewSelectionFailure {
    return this.config.failure;
  }

  public get subjects(): readonly string[] {
    return this.config.subjects;
  }

  protected describe(): string {
    return ReviewSelectionFailureMessages[this.config.failure](this.config.subjects.join(', '));
  }
}

const SelectorSide = Object.freeze({ Exclude: 'exclude', Include: 'include' } as const);

type SelectorSide = (typeof SelectorSide)[keyof typeof SelectorSide];

const SelectorSideSurvivals = {
  [SelectorSide.Exclude]: false,
  [SelectorSide.Include]: true,
} as const satisfies Record<SelectorSide, boolean>;

interface Selector<Code extends string = string> {
  readonly code: Code;
  readonly depth: number;
  readonly side: SelectorSide;
}

interface SelectorLists<Code extends string = string> {
  readonly exclude: readonly Code[];
  readonly include: readonly Code[];
}

interface SelectionContext extends SelectorLists {
  readonly registry: IClassificationRegistry;
}

interface SelectionCheck {
  readonly failure: ReviewSelectionFailure;
  readonly offenders: (groups: SelectionGroups) => readonly string[];
}

interface PresetExpansionOptions {
  readonly path: readonly string[];
  readonly table: ReviewPresetTable;
}

interface ReviewSelectionOptions<Code extends string> {
  readonly registry: IClassificationRegistry<Code>;
  readonly selectors: SelectorLists<Code>;
}

interface SelectionGroups {
  readonly groups: readonly SelectorLists[];
  readonly registry: IClassificationRegistry;
}

type PresetExpansion = Result<readonly SelectorLists[], ReviewSelectionError>;

const selectedBy = ({ include, registry }: SelectionContext): readonly IClassification[] =>
  include.length === 0
    ? registry.classifications
    : registry.classifications.filter(classification =>
        include.some(selector => classification.isMatchedBy(selector)),
      );

const eachGroup =
  (offenders: (context: SelectionContext) => readonly string[]) =>
  ({ groups, registry }: SelectionGroups): readonly string[] =>
    groups.flatMap(group => offenders({ ...group, registry }));

const SelectionChecks: readonly SelectionCheck[] = [
  {
    failure: ReviewSelectionFailure.UnknownCode,
    offenders: eachGroup(({ exclude, include, registry }) =>
      [include, exclude].flatMap(list => list.filter(code => !registry.has(code))),
    ),
  },
  {
    failure: ReviewSelectionFailure.NestedCodes,
    offenders: eachGroup(({ exclude, include, registry }) =>
      [include, exclude].flatMap(list =>
        list.flatMap(code =>
          list.flatMap(ancestor =>
            registry.get(code).isDescendantOf(ancestor) ? [ancestor, code] : [],
          ),
        ),
      ),
    ),
  },
  {
    failure: ReviewSelectionFailure.ConflictingCode,
    offenders: eachGroup(({ exclude, include }) => {
      const excluded = new Set(exclude);
      return include.filter(code => excluded.has(code));
    }),
  },
  {
    failure: ReviewSelectionFailure.VacuousExclude,
    offenders: eachGroup(context => {
      const selected = selectedBy(context);
      return context.exclude.filter(
        code => !selected.some(classification => classification.isMatchedBy(code)),
      );
    }),
  },
  {
    failure: ReviewSelectionFailure.ExcludedInclude,
    offenders: ({ groups }) =>
      groups.flatMap(({ include }, index) =>
        include.filter(code =>
          groups.some((other, otherIndex) => otherIndex !== index && other.exclude.includes(code)),
        ),
      ),
  },
];

/**
 * Resolves which classification codes a review loads from the include, exclude and preset lists a
 * caller supplies.
 */
export class ReviewSelection<Code extends string = string> {
  readonly #options: ReviewSelectionOptions<Code>;
  readonly #selectors = new Lazy((): readonly Selector<Code>[] => [
    ...this.#options.selectors.include.map(code => this.#selectorOf(code, SelectorSide.Include)),
    ...this.#options.selectors.exclude.map(code => this.#selectorOf(code, SelectorSide.Exclude)),
  ]);
  readonly #survivingTags = new Lazy((): readonly Code[] =>
    this.#options.registry.classifications.flatMap(classification =>
      this.#isKept(classification) ? [classification.code] : [],
    ),
  );
  readonly #survivingTagSet = new Lazy((): ReadonlySet<Code> => new Set(this.survivingTags));

  private constructor(options: ReviewSelectionOptions<Code>) {
    this.#options = options;
  }

  public get survivingTags(): readonly Code[] {
    return this.#survivingTags.value;
  }

  static #expand(name: string, { path, table }: PresetExpansionOptions): PresetExpansion {
    const chain = [...path, name];
    if (path.includes(name)) {
      return {
        error: new ReviewSelectionError({
          failure: ReviewSelectionFailure.PresetCycle,
          subjects: chain,
        }),
      };
    }
    if (chain.length > ReviewPresetDepthLimit) {
      return {
        error: new ReviewSelectionError({
          failure: ReviewSelectionFailure.PresetTooDeep,
          subjects: chain,
        }),
      };
    }
    const preset = Object.hasOwn(table, name) ? table[name] : undefined;
    if (preset === undefined) {
      return {
        error: new ReviewSelectionError({
          failure: ReviewSelectionFailure.UnknownPreset,
          subjects: [name],
        }),
      };
    }
    const nested = ReviewSelection.#expandAll(preset.presets ?? [], { path: chain, table });
    return nested.error === undefined
      ? {
          data: [...nested.data, { exclude: preset.exclude ?? [], include: preset.include ?? [] }],
        }
      : nested;
  }

  static #expandAll(names: readonly string[], options: PresetExpansionOptions): PresetExpansion {
    return names.reduce<PresetExpansion>(
      (expansion, name) => {
        if (expansion.error !== undefined) {
          return expansion;
        }
        const next = ReviewSelection.#expand(name, options);
        return next.error === undefined ? { data: [...expansion.data, ...next.data] } : next;
      },
      { data: [] },
    );
  }

  static #failureOf(
    check: SelectionCheck,
    { groups, registry }: SelectionGroups,
  ): null | ReviewSelectionError {
    const offenders = [...new Set(check.offenders({ groups, registry }))];
    return offenders.length === 0
      ? null
      : new ReviewSelectionError({ failure: check.failure, subjects: offenders });
  }

  static #merge(...lists: readonly SelectorLists[]): SelectorLists {
    return {
      exclude: [...new Set(lists.flatMap(({ exclude }) => exclude))],
      include: [...new Set(lists.flatMap(({ include }) => include))],
    };
  }

  #isKept(classification: IClassification<Code>): boolean {
    const deepest = this.#selectors.value
      .filter(selector => classification.isMatchedBy(selector.code))
      .reduce<null | Selector<Code>>(
        (found, selector) => (found === null || selector.depth > found.depth ? selector : found),
        null,
      );
    if (deepest !== null) {
      return SelectorSideSurvivals[deepest.side];
    }
    return this.#options.selectors.include.length === 0 && !classification.isDefaultExcluded;
  }

  #matches(tag: string): boolean {
    return this.#options.registry.has(tag) && this.#survivingTagSet.value.has(tag);
  }

  #selectorOf(code: Code, side: SelectorSide): Selector<Code> {
    const { segments } = this.#options.registry.get(code);
    return { code, depth: segments.length, side };
  }

  public static resolve(
    input: ReviewSelectionInput,
  ): Result<ReviewSelection<ClassificationCode>, ReviewSelectionError>;
  public static resolve<Code extends string>(
    input: ReviewSelectionInput,
    registry: IClassificationRegistry<Code>,
  ): Result<ReviewSelection<Code>, ReviewSelectionError>;
  public static resolve(
    input: ReviewSelectionInput,
    registry: IClassificationRegistry = ClassificationRegistry.committed,
  ): Result<ReviewSelection, ReviewSelectionError> {
    const expansion = ReviewSelection.#expandAll(input.presets ?? [], {
      path: [],
      table: input.presetTable ?? {},
    });
    if (expansion.error !== undefined) {
      return expansion;
    }
    const groups = [
      ...expansion.data,
      { exclude: input.exclude ?? [], include: input.include ?? [] },
    ];
    const failure = SelectionChecks.reduce<null | ReviewSelectionError>(
      (found, check) => found ?? ReviewSelection.#failureOf(check, { groups, registry }),
      null,
    );
    return failure === null
      ? {
          data: new ReviewSelection({ registry, selectors: ReviewSelection.#merge(...groups) }),
        }
      : { error: failure };
  }

  public loads(ruleTags: readonly string[]): boolean {
    if (ruleTags.length === 0) {
      return this.#options.selectors.include.length === 0;
    }
    return ruleTags.some(tag => this.#matches(tag));
  }
}
