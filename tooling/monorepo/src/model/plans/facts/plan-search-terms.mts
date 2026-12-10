import { posix } from 'node:path';

import type { Plan } from '../document/index.mts';

import {
  IssueSearchQueryLengthLimit,
  IssueSearchQueryOperatorLimit,
  PlanGenericBasenames,
  PlanGenericTitleWords,
  PlanIssueSearchQueryLimit,
  PlanTitleWordMinLength,
} from '../../../config/plans.mts';
import { Lazy } from '../../base/index.mts';
import {
  MarkdownFileExtension,
  PathFileExtension,
  PathPatternMarks,
  PlanPath,
  PlanPathExtensions,
} from '../document/index.mts';

import { IssueSearchQueryJoiner, PlanIndexPage, PlanTitleWord } from './constants.mts';

/**
 * Derives the terms a plan's unlinked issues and pull requests are found by: the search queries
 * built from the plan's title, its phase titles and the paths it names, and the directories and
 * phase title words a pull request is matched on.
 */
export class PlanSearchTerms {
  readonly #plan: Plan;
  readonly #namedPaths = new Lazy((): string[] => [
    ...new Set(
      this.#plan.pages.flatMap(page => page.namedPaths.map(named => PlanPath.of(named).name)),
    ),
  ]);
  readonly #basenames = new Lazy((): string[] =>
    this.#namedPaths.value.flatMap(named => {
      const basename = posix.basename(named);
      return PlanSearchTerms.#isFile(named) &&
        !PlanGenericBasenames.has(basename) &&
        !PathPatternMarks.some(mark => basename.includes(mark))
        ? [basename]
        : [];
    }),
  );
  readonly #directories = new Lazy((): PlanPath[] =>
    [
      ...new Set(
        this.#namedPaths.value.map(named =>
          PlanSearchTerms.#isFile(named) ? posix.dirname(named) : named,
        ),
      ),
    ].flatMap(directory => {
      const path = PlanPath.of(directory);
      return path.isJudgeable ? [path] : [];
    }),
  );
  readonly #phaseTitles = new Lazy((): string[] =>
    this.#plan.pages.flatMap(page =>
      page.phaseId === null || page.title === null ? [] : [page.title],
    ),
  );
  readonly #phrases = new Lazy((): string[] => [
    ...new Set(
      [
        ...(this.#title === null ? [] : [this.#title]),
        ...this.#phaseTitles.value,
        ...this.#directories.value.map(directory => directory.text),
        ...this.#basenames.value,
      ].flatMap(term => {
        const phrase = `"${term.replaceAll('"', '').trim()}"`;
        return phrase.length > 2 ? [phrase] : [];
      }),
    ),
  ]);
  readonly #queryGroups = new Lazy((): readonly (readonly string[])[] =>
    this.#phrases.value
      .reduce<readonly (readonly string[])[]>((groups, phrase) => {
        const current = groups.at(-1);
        if (current !== undefined && PlanSearchTerms.#fits([...current, phrase])) {
          return [...groups.slice(0, -1), [...current, phrase]];
        }
        return PlanSearchTerms.#fits([phrase]) ? [...groups, [phrase]] : groups;
      }, [])
      .slice(0, PlanIssueSearchQueryLimit),
  );
  readonly #droppedTermCount = new Lazy(
    (): number => this.#phrases.value.length - this.#queryGroups.value.flat().length,
  );
  readonly #queries = new Lazy((): string[] =>
    this.#queryGroups.value.map(group => group.join(IssueSearchQueryJoiner)),
  );
  readonly #titleWords = new Lazy(
    (): Set<string> =>
      new Set(this.#phaseTitles.value.flatMap(title => PlanSearchTerms.#wordsOf(title))),
  );

  private constructor(plan: Plan) {
    this.#plan = plan;
  }

  public get droppedTermCount(): number {
    return this.#droppedTermCount.value;
  }

  public get queries(): string[] {
    return this.#queries.value;
  }

  get #title(): null | string {
    const root = this.#plan.path.endsWith(MarkdownFileExtension)
      ? this.#plan.pages.at(0)
      : this.#plan.page(PlanIndexPage);
    return root?.title ?? null;
  }

  static #fits(group: readonly string[]): boolean {
    return (
      group.length - 1 <= IssueSearchQueryOperatorLimit &&
      group.join(IssueSearchQueryJoiner).length <= IssueSearchQueryLengthLimit
    );
  }

  static #isFile(named: string): boolean {
    const extension = PathFileExtension.exec(named)?.at(1);
    return extension !== undefined && PlanPathExtensions.has(extension);
  }

  static #wordsOf(text: string): string[] {
    return (text.toLowerCase().match(PlanTitleWord) ?? []).filter(
      word => word.length >= PlanTitleWordMinLength && !PlanGenericTitleWords.has(word),
    );
  }

  public static of(plan: Plan): PlanSearchTerms {
    return new PlanSearchTerms(plan);
  }

  public directoriesChangedBy(paths: readonly string[]): string[] {
    return this.#directories.value.flatMap(directory =>
      paths.some(path => directory.locationIn(path) !== null) ? [directory.text] : [],
    );
  }

  public titleWordsIn(text: string): string[] {
    return [...new Set(PlanSearchTerms.#wordsOf(text))].filter(word =>
      this.#titleWords.value.has(word),
    );
  }
}
