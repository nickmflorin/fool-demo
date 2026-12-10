import type { PlanEditAuditOptions, PlanItemPlace, PlanItemRevision } from './types.mts';
import type { PlanItem, PlanPage } from '../document/index.mts';

import { PlanEditFindingKind } from '../../../config/plans.mts';
import { Lazy } from '../../base/index.mts';

import { SplitSubItem } from './constants.mts';
import { PlanEditFinding } from './plan-edit-finding.mts';

/**
 * Audits an edit of a plan for the items it drops, un-ticks, or ticks with no landed pull request.
 *
 * An unticked item may be dropped or reworded when the same edit adds an Amendment Log line,
 * because an amendment may rewrite work that has not landed. A ticked item records landed work, so
 * dropping, rewording or unticking it is refused whatever the edit adds.
 *
 * An unticked item may also be dropped when the edit splits it: a new ticked item naming a landed
 * pull request, followed directly by an unticked item whose first sub-item is a `Split <date>
 * from:` line carrying the dropped item's text. Each split accounts for one dropped item on its
 * page.
 */
export class PlanEditAudit {
  readonly #options: PlanEditAuditOptions;
  readonly #findings = new Lazy((): PlanEditFinding[] =>
    this.#options.before.pages.flatMap(page =>
      page.items.flatMap(item =>
        this.#findingsOf({ after: this.#options.after.item(item.id), before: item }),
      ),
    ),
  );
  readonly #isAmended = new Lazy((): boolean =>
    [...this.#options.after.amendmentLines].some(
      line => !this.#options.before.amendmentLines.has(line),
    ),
  );
  readonly #splitAccountedIds = new Lazy(
    (): Set<string> =>
      new Set(
        this.#options.before.pages.flatMap(page => {
          const afterPage = this.#options.after.page(page.relativePath);
          const originals = afterPage === null ? [] : this.#splitOriginalsOn(afterPage);
          const dropped = page.items.filter(
            item => !item.isChecked && this.#options.after.item(item.id) === null,
          );
          return dropped.flatMap((item, index) =>
            dropped.slice(0, index + 1).filter(other => other.text === item.text).length <=
            originals.filter(original => original === item.text).length
              ? [item.id]
              : [],
          );
        }),
      ),
  );

  private constructor(options: PlanEditAuditOptions) {
    this.#options = options;
  }

  public get findings(): PlanEditFinding[] {
    return this.#findings.value;
  }

  static #placeOf({ indent, line }: PlanItemPlace): string {
    return `${indent}:${line}`;
  }

  #findingsOf({ after, before }: PlanItemRevision): PlanEditFinding[] {
    if (after === null) {
      return before.isChecked || !this.#isAccountedFor(before)
        ? [PlanEditFinding.of({ item: before, kind: PlanEditFindingKind.Missing })]
        : [];
    }
    if (before.isChecked) {
      return after.isChecked
        ? []
        : [PlanEditFinding.of({ item: after, kind: PlanEditFindingKind.Unticked })];
    }
    return after.isChecked && after.landedPullRequests.length === 0
      ? [PlanEditFinding.of({ item: after, kind: PlanEditFindingKind.UnattributedTick })]
      : [];
  }

  #isAccountedFor(before: PlanItem): boolean {
    return this.#isAmended.value || this.#splitAccountedIds.value.has(before.id);
  }

  #isNewLandedTick(item: PlanItem): boolean {
    return (
      item.isChecked &&
      item.landedPullRequests.length > 0 &&
      this.#options.before.item(item.id) === null
    );
  }

  #splitOriginalsOn(page: PlanPage): string[] {
    const tickedHalves = new Set(
      page.items.flatMap(item =>
        this.#isNewLandedTick(item)
          ? [PlanEditAudit.#placeOf({ indent: item.indent, line: item.blockEndLine })]
          : [],
      ),
    );
    return page.items.flatMap(item => {
      if (item.isChecked) {
        return [];
      }
      const original = SplitSubItem.exec(item.subItems.at(0) ?? '')?.at(1);
      return original !== undefined &&
        tickedHalves.has(PlanEditAudit.#placeOf({ indent: item.indent, line: item.line - 1 }))
        ? [original]
        : [];
    });
  }

  public static of(options: PlanEditAuditOptions): PlanEditAudit {
    return new PlanEditAudit(options);
  }
}
