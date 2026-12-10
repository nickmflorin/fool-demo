import type { PlanEditFindingOptions } from './types.mts';
import type { PlanEditFindingKind } from '../../../config/plans.mts';
import type { PlanItem } from '../document/index.mts';

import { PlanEditFindingKinds } from '../../../config/plans.mts';

/**
 * Records one defect an edit audit found on an item, and renders the line that reports it.
 */
export class PlanEditFinding {
  readonly #options: PlanEditFindingOptions;

  private constructor(options: PlanEditFindingOptions) {
    this.#options = options;
  }

  public get item(): PlanItem {
    return this.#options.item;
  }

  public get kind(): PlanEditFindingKind {
    return this.#options.kind;
  }

  public get line(): string {
    return [
      `${this.#options.item.page}:${this.#options.item.line}`,
      PlanEditFindingKinds[this.#options.kind].description,
      this.#options.item.text,
    ].join(': ');
  }

  public static of(options: PlanEditFindingOptions): PlanEditFinding {
    return new PlanEditFinding(options);
  }
}
