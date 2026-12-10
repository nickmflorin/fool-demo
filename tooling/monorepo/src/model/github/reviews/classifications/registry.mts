import type {
  ClassificationBandSource,
  IClassification,
  IClassificationRegistry,
} from './types.mts';
import type {
  ClassificationBand,
  ClassificationCode,
  ClassificationCodesOf,
  ClassificationSpecNode,
  ClassificationSpecRoot,
  ClassificationSpecTable,
} from '../../../../config/classifications.mts';
import type { FeedbackSeverity } from '../../../../config/pull-requests/feedback/rating.mts';

import { ClassificationSpec } from '../../../../config/classifications.mts';
import {
  FeedbackSeverities,
  feedbackSeverityRankOf,
} from '../../../../config/pull-requests/feedback/rating.mts';
import { Lazy } from '../../../base/index.mts';

import { Classification } from './classification.mts';

interface RawClassification {
  readonly band: ClassificationBand;
  readonly code: string;
  readonly defaultExcluded: boolean;
  readonly floor: FeedbackSeverity | null;
  readonly holdsAgainstRuleFloor: boolean;
  readonly mode: ClassificationSpecRoot['mode'];
  readonly parent: null | string;
  readonly segments: readonly string[];
}

const rootOf = (slug: string, spec: ClassificationSpecRoot): RawClassification => ({
  band: spec.band,
  code: slug,
  defaultExcluded: spec.defaultExcluded,
  floor: spec.floor,
  holdsAgainstRuleFloor: spec.holdsAgainstRuleFloor,
  mode: spec.mode,
  parent: null,
  segments: [slug],
});

const childOf = (
  slug: string,
  spec: ClassificationSpecNode,
  parent: RawClassification,
): RawClassification => ({
  band: spec.band ?? parent.band,
  code: `${parent.code}.${slug}`,
  defaultExcluded: spec.defaultExcluded ?? parent.defaultExcluded,
  floor: spec.floor === undefined ? parent.floor : spec.floor,
  holdsAgainstRuleFloor: spec.holdsAgainstRuleFloor ?? parent.holdsAgainstRuleFloor,
  mode: spec.mode ?? parent.mode,
  parent: parent.code,
  segments: [...parent.segments, slug],
});

const descendantsOf = (
  spec: ClassificationSpecNode,
  node: RawClassification,
): readonly RawClassification[] =>
  Object.entries(spec.children ?? {}).flatMap(([slug, child]) => {
    const childNode = childOf(slug, child, node);
    return [childNode, ...descendantsOf(child, childNode)];
  });

const rawClassificationsOf = (spec: ClassificationSpecTable): readonly RawClassification[] =>
  Object.entries(spec).flatMap(([slug, root]) => {
    const rootNode = rootOf(slug, root);
    return [rootNode, ...descendantsOf(root, rootNode)];
  });

const codeOf = <Code extends string>(code: string): Code => code as Code;

const classificationAt = <Code extends string>(
  byCode: ReadonlyMap<string, IClassification<Code>>,
  code: string,
): IClassification<Code> => {
  const classification = byCode.get(code);
  if (classification === undefined) {
    throw new Error(`The classification ${code} is not in the registry.`);
  }
  return classification;
};

/**
 * Owns the tree of classifications built over one spec table.
 */
export class ClassificationRegistry<
  Code extends string = string,
> implements IClassificationRegistry<Code> {
  static readonly #committed = new Lazy(() => ClassificationRegistry.of(ClassificationSpec));
  readonly #byCode = new Lazy(
    (): ReadonlyMap<string, IClassification<Code>> =>
      new Map(this.classifications.map(classification => [classification.code, classification])),
  );
  readonly #spec: ClassificationSpecTable;
  readonly #classifications = new Lazy((): readonly IClassification<Code>[] => {
    const built = new Map<string, IClassification<Code>>();
    for (const { code, parent, ...node } of rawClassificationsOf(this.#spec)) {
      built.set(
        code,
        Classification.of<Code>({
          ...node,
          code: codeOf<Code>(code),
          parent: parent === null ? null : classificationAt(built, parent),
        }),
      );
    }
    return [...built.values()];
  });
  readonly #codes = new Lazy((): readonly Code[] => this.classifications.map(({ code }) => code));
  readonly #roots = new Lazy((): readonly IClassification<Code>[] =>
    this.classifications.filter(({ parent }) => parent === null),
  );

  private constructor(spec: ClassificationSpecTable) {
    this.#spec = spec;
  }

  /**
   * The registry built over the repository's own classification spec.
   */
  public static get committed(): ClassificationRegistry<ClassificationCode> {
    return ClassificationRegistry.#committed.value;
  }

  public get classifications(): readonly IClassification<Code>[] {
    return this.#classifications.value;
  }

  public get codes(): readonly Code[] {
    return this.#codes.value;
  }

  public get roots(): readonly IClassification<Code>[] {
    return this.#roots.value;
  }

  /**
   * Spans the given bands from the lowest minimum to the highest maximum, or null when none is
   * given.
   *
   * The result is asserted as a {@link ClassificationBand} because that type is a union of valid
   * minimum and maximum pairs, and the type system cannot see that the lowest minimum never exceeds
   * the highest maximum. The assertion is sound for that reason.
   */
  #hullOf(bands: readonly ClassificationBand[]): ClassificationBand | null {
    return bands.reduce<ClassificationBand | null>(
      (hull, band) =>
        hull === null
          ? band
          : ({
              max: this.compareRungs(hull.max, band.max) >= 0 ? hull.max : band.max,
              min: this.compareRungs(hull.min, band.min) <= 0 ? hull.min : band.min,
            } as ClassificationBand),
      null,
    );
  }

  /**
   * Builds a registry over the given spec table, which need not be the repository's own.
   */
  public static of<Table extends ClassificationSpecTable>(
    spec: Table,
  ): ClassificationRegistry<ClassificationCodesOf<Table>> {
    return new ClassificationRegistry<ClassificationCodesOf<Table>>(spec);
  }

  /**
   * Resolves the band that bounds a feedback item's severity, or null when nothing bounds it.
   */
  public bandFor({
    declared,
    ruleTags = [],
    tag,
  }: ClassificationBandSource): ClassificationBand | null {
    if (declared !== undefined) {
      return declared;
    }
    const attributed = tag === undefined ? null : this.find(tag);
    if (attributed !== null) {
      return attributed.band;
    }
    return this.#hullOf(
      ruleTags.flatMap(ruleTag => this.find(ruleTag) ?? []).map(({ band }) => band),
    );
  }

  public compareRungs(lower: FeedbackSeverity, upper: FeedbackSeverity): number {
    return feedbackSeverityRankOf(lower) - feedbackSeverityRankOf(upper);
  }

  public find(tag: string): IClassification<Code> | null {
    return this.#byCode.value.get(tag) ?? null;
  }

  public get(code: Code): IClassification<Code> {
    return classificationAt(this.#byCode.value, code);
  }

  public has(tag: string): tag is Code {
    return this.#byCode.value.has(tag);
  }

  public isRung(value: string): value is FeedbackSeverity {
    return FeedbackSeverities.some(rung => rung === value);
  }
}
