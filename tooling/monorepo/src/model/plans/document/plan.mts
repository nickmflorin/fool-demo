import { join, posix, relative } from 'node:path';

import type { Result } from '@tooling/lib/errors';
import { readText } from '@tooling/lib/files';
import { filesUnder, toPosixPath } from '@tooling/lib/fs';

import type { PlanItem } from './plan-item.mts';
import type {
  PlanAtOptions,
  PlanInWorkTreeOptions,
  PlanOptions,
  PlanPagePlacement,
  PlanPageSourceOptions,
  PlanPhaseRow,
  PlanStatement,
  PlanStatusDrift,
} from './types.mts';

import { PlanPhaseStatus } from '../../../config/plans.mts';
import { Lazy } from '../../base/index.mts';

import {
  MarkdownFileExtension,
  PhaseIdFilter,
  PhaseIndexPage,
  TodayStatementSuffix,
  TrailingSlashes,
} from './constants.mts';
import { PlanReadError, PlanSelectionError } from './errors.mts';
import { PlanPage } from './plan-page.mts';
import { PlanSequencing } from './plan-sequencing.mts';

/**
 * Owns the pages of one plan, read at a git ref or from the working tree: the amendments the plan
 * logs, the agreement of its phase sequencing, and the work items, Today statements and phase
 * status drift of the pages a filter selects.
 */
export class Plan {
  public readonly path: string;
  readonly #pages: readonly PlanPage[];
  readonly #amendmentLines = new Lazy(
    (): Set<string> => new Set(this.#pages.flatMap(page => page.amendmentLines)),
  );
  readonly #filters: readonly string[];
  readonly #itemsById = new Lazy(
    (): Map<string, PlanItem> =>
      new Map(this.pages.flatMap(page => page.items.map(item => [item.id, item] as const))),
  );
  readonly #pagesByPath = new Lazy(
    (): Map<string, PlanPage> => new Map(this.#pages.map(page => [page.relativePath, page])),
  );
  readonly #sequencing = new Lazy((): PlanSequencing => PlanSequencing.of(this));
  readonly #statements = new Lazy((): readonly PlanStatement[] =>
    this.workPages.flatMap(page => {
      if (
        page.todayStatement === null ||
        !page.items.some(item => item.isChecked || item.isPartlyLanded)
      ) {
        return [];
      }
      return [
        {
          id: `${page.relativePath}${TodayStatementSuffix}` as const,
          page,
          text: page.todayStatement,
        },
      ];
    }),
  );
  readonly #workPages = new Lazy((): readonly PlanPage[] =>
    this.#pages.filter(page => page.isWorkPage && this.#isSelected(page)),
  );

  private constructor({ pages, path }: PlanOptions, filters: readonly string[]) {
    this.path = path;
    this.#pages = pages;
    this.#filters = filters;
  }

  public get amendmentLines(): Set<string> {
    return this.#amendmentLines.value;
  }

  public get issueNumbers(): readonly number[] {
    return [...new Set(this.workPages.flatMap(page => page.issueNumbers))].toSorted(
      (left, right) => left - right,
    );
  }

  public get openItems(): readonly PlanItem[] {
    return this.workItems.filter(item => !item.isChecked);
  }

  public get pages(): readonly PlanPage[] {
    return this.#pages;
  }

  public get phaseRows(): readonly PlanPhaseRow[] {
    return this.page(PhaseIndexPage)?.phaseRows ?? [];
  }

  public get sequencing(): PlanSequencing {
    return this.#sequencing.value;
  }

  public get statements(): readonly PlanStatement[] {
    return this.#statements.value;
  }

  public get statusDrift(): readonly PlanStatusDrift[] {
    const selected = new Map(this.workPages.map(page => [page.relativePath, page]));
    return this.phaseRows.flatMap(row => {
      const page = selected.get(row.pagePath);
      if (page === undefined) {
        return [];
      }
      const derived = page.derivedStatus;
      const stated = Object.values(PlanPhaseStatus).find(status => row.status.startsWith(status));
      if (derived === null || stated === undefined || stated === derived) {
        return [];
      }
      return [{ derived, isRewritable: row.status.trim() === stated, row }];
    });
  }

  public get workItems(): readonly PlanItem[] {
    return this.workPages.flatMap(page => page.items);
  }

  public get workPages(): readonly PlanPage[] {
    return this.#workPages.value;
  }

  static #read({ pagePaths, path, textOf }: PlanPageSourceOptions): Result<Plan, PlanReadError> {
    const pages = pagePaths.flatMap(pagePath => {
      const text = textOf(pagePath);
      return text === null
        ? []
        : [
            PlanPage.of({
              path: pagePath,
              relativePath: Plan.relativePathIn({ pagePath, planPath: path }),
              text,
            }),
          ];
    });
    const readPaths = new Set(pages.map(page => page.path));
    const unread = pagePaths.find(pagePath => !readPaths.has(pagePath));
    if (pagePaths.length === 0 || unread !== undefined) {
      return { error: new PlanReadError({ path: unread ?? path }) };
    }
    return { data: Plan.of({ pages, path }) };
  }

  #isSelected(page: PlanPage): boolean {
    return (
      this.#filters.length === 0 ||
      this.#filters.some(filter =>
        PhaseIdFilter.test(filter)
          ? page.phaseId === Plan.pageFilterOf(filter)
          : page.relativePath.includes(filter),
      )
    );
  }

  public static at({ path, ref, tree }: PlanAtOptions): Result<Plan, PlanReadError> {
    const planPath = path.replace(TrailingSlashes, '');
    const paths = tree.getTrackedPaths(ref);
    if (paths.error !== undefined) {
      return { error: new PlanReadError({ cause: paths.error, path: planPath }) };
    }
    return Plan.#read({
      pagePaths: Plan.pagePathsIn(paths.data, planPath),
      path: planPath,
      textOf: pagePath => tree.getFileTextAt({ path: pagePath, ref }),
    });
  }

  public static inWorkTree({ path, root }: PlanInWorkTreeOptions): Result<Plan, PlanReadError> {
    const planPath = path.replace(TrailingSlashes, '');
    const filePaths = planPath.endsWith(MarkdownFileExtension)
      ? [planPath]
      : filesUnder(join(root, planPath)).map(file => toPosixPath(relative(root, file)));
    return Plan.#read({
      pagePaths: Plan.pagePathsIn(filePaths, planPath),
      path: planPath,
      textOf: pagePath => readText(join(root, pagePath)),
    });
  }

  public static of(options: PlanOptions): Plan {
    return new Plan(options, []);
  }

  /**
   * Reads the form in which a page filter is compared, a phase number written as its phase id, so
   * that `09` and `9` name the same phase.
   */
  public static pageFilterOf(filter: string): string {
    const phase = PhaseIdFilter.exec(filter);
    return phase === null ? filter : PlanPage.phaseIdOf(phase);
  }

  public static pagePathsIn(allPaths: readonly string[], planPath: string): readonly string[] {
    if (planPath.endsWith(MarkdownFileExtension)) {
      return allPaths.filter(path => path === planPath);
    }
    return allPaths
      .filter(path => path.startsWith(`${planPath}/`) && path.endsWith(MarkdownFileExtension))
      .toSorted();
  }

  public static relativePathIn({ pagePath, planPath }: PlanPagePlacement): string {
    return planPath.endsWith(MarkdownFileExtension)
      ? posix.basename(pagePath)
      : posix.relative(planPath, pagePath);
  }

  public item(id: string): null | PlanItem {
    return this.#itemsById.value.get(id) ?? null;
  }

  public page(relativePath: string): null | PlanPage {
    return this.#pagesByPath.value.get(relativePath) ?? null;
  }

  public revised(texts: ReadonlyMap<string, string>): Plan {
    return new Plan(
      {
        pages: this.#pages.map(page => {
          const text = texts.get(page.relativePath);
          return text === undefined ? page : page.revised(text);
        }),
        path: this.path,
      },
      this.#filters,
    );
  }

  public selected(pageFilters: readonly string[]): Plan {
    return new Plan({ pages: this.#pages, path: this.path }, pageFilters);
  }

  /**
   * Selects the work pages the page filters name, or returns a {@link PlanSelectionError} where the
   * filters select none.
   */
  public selecting(filters: readonly string[]): Result<Plan, PlanSelectionError> {
    const selection = this.selected(filters);
    return filters.length > 0 && selection.workPages.length === 0
      ? { error: new PlanSelectionError({ filters, path: this.path }) }
      : { data: selection };
  }

  public statement(id: string): null | PlanStatement {
    return this.#statements.value.find(statement => statement.id === id) ?? null;
  }
}
