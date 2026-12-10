import type { Result } from '@tooling/lib/errors';

import type {
  GeneratedMarksOptions,
  IGeneratedMarks,
  IGeneratedMarksGit,
  IUnmarkedGeneratedFile,
} from './types.mts';

import {
  GeneratedHeaderFixedText,
  GeneratedHeaderLineCount,
} from '../../config/generated-headers.mts';
import { Lazy } from '../base/index.mts';

import { carriesGeneratedHeader } from './carries-generated-header.mts';
import { GeneratedEvidence } from './constants.mts';
import { Regeneration } from './regeneration.mts';
import { UnmarkedGeneratedFile } from './unmarked-generated-file.mts';

/**
 * Finds the tracked files that a generated-file header or the regenerated-files list shows to be
 * generated and that `.gitattributes` leaves without the `linguist-generated` mark.
 *
 * GitHub collapses a file in a pull request's diff only where `.gitattributes` marks it
 * `linguist-generated`, so a generated file needs the mark for its diff to collapse.
 */
export class GeneratedMarks implements IGeneratedMarks {
  readonly #git: IGeneratedMarksGit;
  readonly #unmarked = new Lazy(() => this.#unmarkedFiles());

  private constructor({ git }: GeneratedMarksOptions) {
    this.#git = git;
  }

  public get unmarked(): Result<readonly IUnmarkedGeneratedFile[], Error> {
    return this.#unmarked.value;
  }

  #evidenced(): Result<ReadonlyMap<string, GeneratedEvidence>, Error> {
    const paths = this.#git.getIndexedPaths();
    if (paths.error !== undefined) {
      return paths;
    }
    const headers = this.#git.getLeadingLinesContaining({
      count: GeneratedHeaderLineCount,
      text: GeneratedHeaderFixedText,
    });
    if (headers.error !== undefined) {
      return headers;
    }
    return {
      data: new Map([
        ...[...headers.data].flatMap(([path, lines]) =>
          carriesGeneratedHeader(path, lines) ? [[path, GeneratedEvidence.Header] as const] : [],
        ),
        ...paths.data.flatMap(path =>
          Regeneration.declared.commandOf(path) === null
            ? []
            : [[path, GeneratedEvidence.Regenerated] as const],
        ),
      ]),
    };
  }

  #unmarkedFiles(): Result<readonly IUnmarkedGeneratedFile[], Error> {
    const evidenced = this.#evidenced();
    if (evidenced.error !== undefined) {
      return evidenced;
    }
    const marked = this.#git.getLinguistGeneratedPaths({ paths: [...evidenced.data.keys()] });
    if (marked.error !== undefined) {
      return marked;
    }
    return {
      data: [...evidenced.data]
        .flatMap(([path, evidence]) =>
          marked.data.has(path) ? [] : [UnmarkedGeneratedFile.of({ evidence, path })],
        )
        .toSorted((left, right) => left.path.localeCompare(right.path)),
    };
  }

  public static of(options: GeneratedMarksOptions): GeneratedMarks {
    return new GeneratedMarks(options);
  }
}
