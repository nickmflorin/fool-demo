import type { IClassification } from './types.mts';
import type {
  ClassificationBand,
  ClassificationMode,
} from '../../../../config/classifications.mts';
import type { FeedbackSeverity } from '../../../../config/pull-requests/feedback/rating.mts';

import { Lazy } from '../../../base/index.mts';

/**
 * Defines the facts a {@link Classification} is built from, each already settled against its
 * parent.
 */
export interface ClassificationOptions<Code extends string = string> {
  readonly band: ClassificationBand;
  readonly code: Code;
  readonly defaultExcluded: boolean;
  readonly floor: FeedbackSeverity | null;
  /**
   * Whether feedback tagged with the classification is kept off the committed-rule floor.
   */
  readonly holdsAgainstRuleFloor: boolean;
  readonly mode: ClassificationMode;
  readonly parent: IClassification<Code> | null;
  readonly segments: readonly string[];
}

/**
 * Owns the facts of one node of the classification tree: its code, its place under a parent, and
 * the settings in force at it.
 */
export class Classification<Code extends string = string> implements IClassification<Code> {
  readonly #options: ClassificationOptions<Code>;
  readonly #ancestors = new Lazy((): readonly IClassification<Code>[] =>
    this.#options.parent === null ? [] : [this.#options.parent, ...this.#options.parent.ancestors],
  );
  readonly #root = new Lazy((): IClassification<Code> => this.#options.parent?.root ?? this);

  private constructor(options: ClassificationOptions<Code>) {
    this.#options = options;
  }

  public get ancestors(): readonly IClassification<Code>[] {
    return this.#ancestors.value;
  }

  public get band(): ClassificationBand {
    return this.#options.band;
  }

  public get code(): Code {
    return this.#options.code;
  }

  public get floor(): FeedbackSeverity | null {
    return this.#options.floor;
  }

  public get holdsAgainstRuleFloor(): boolean {
    return this.#options.holdsAgainstRuleFloor;
  }

  public get isDefaultExcluded(): boolean {
    return this.#options.defaultExcluded;
  }

  public get mode(): ClassificationMode {
    return this.#options.mode;
  }

  public get parent(): IClassification<Code> | null {
    return this.#options.parent;
  }

  public get root(): IClassification<Code> {
    return this.#root.value;
  }

  public get segments(): readonly string[] {
    return this.#options.segments;
  }

  public static of<Code extends string>(
    options: ClassificationOptions<Code>,
  ): Classification<Code> {
    return new Classification(options);
  }

  public isDescendantOf(ancestor: Code): boolean {
    return this.ancestors.some(candidate => candidate.code === ancestor);
  }

  public isMatchedBy(selector: Code): boolean {
    return this.code === selector || this.isDescendantOf(selector);
  }
}
