import { PlanPathState } from '../../../config/plans.mts';

import {
  PathFileExtension,
  PathLocationSuffix,
  PathPatternMarks,
  PlanPathExtensions,
  ScopedPackageMark,
  TrailingSlashes,
} from './constants.mts';

/**
 * Resolves a path a plan names against repository paths, as a file, a path suffix or a directory,
 * and tells a span that names a path from one that names something else.
 *
 * A line or anchor the plan appends to the path takes no part in the resolution, and a scoped
 * package specifier, a pattern or a placeholder is left unchecked.
 */
export class PlanPath {
  readonly #name: string;
  readonly #text: string;

  private constructor(text: string) {
    this.#text = text;
    this.#name = text.replace(PathLocationSuffix, '').replace(TrailingSlashes, '');
  }

  public get isJudgeable(): boolean {
    return this.#name.includes('/') && !this.#isUncheckable;
  }

  /**
   * The path the plan names, without its line or anchor suffix and its trailing slashes.
   */
  public get name(): string {
    return this.#name;
  }

  public get text(): string {
    return this.#text;
  }

  get #isUncheckable(): boolean {
    return (
      this.#text.startsWith(ScopedPackageMark) ||
      PathPatternMarks.some(mark => this.#text.includes(mark))
    );
  }

  public static isPathLike(span: string): boolean {
    if (span.includes(' ') || span.startsWith('--') || span.startsWith('/')) {
      return false;
    }
    const extension = PathFileExtension.exec(span)?.at(1);
    return span.includes('/') || (extension !== undefined && PlanPathExtensions.has(extension));
  }

  public static of(text: string): PlanPath {
    return new PlanPath(text);
  }

  public locationIn(repositoryPath: string): null | string {
    if (repositoryPath === this.#name || repositoryPath.endsWith(`/${this.#name}`)) {
      return repositoryPath;
    }
    if (repositoryPath.startsWith(`${this.#name}/`)) {
      return this.#name;
    }
    const start = repositoryPath.indexOf(`/${this.#name}/`);
    return start === -1 ? null : repositoryPath.slice(0, start + this.#name.length + 1);
  }

  public matches(repositoryPath: string): boolean {
    return this.locationIn(repositoryPath) !== null;
  }

  public namesFile(filePath: string): boolean {
    return filePath === this.#name || filePath.endsWith(`/${this.#name}`);
  }

  public stateIn(repositoryPaths: readonly string[]): PlanPathState {
    if (this.#isUncheckable) {
      return PlanPathState.Unchecked;
    }
    if (repositoryPaths.some(path => this.matches(path))) {
      return PlanPathState.Exists;
    }
    return this.#name.includes('/') ? PlanPathState.Missing : PlanPathState.Unchecked;
  }
}
