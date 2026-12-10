import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { Result } from '@tooling/lib/errors';

import type {
  ConflictBrief,
  ConflictBriefsOptions,
  ConflictHunk,
  ConflictSide,
  ConflictSideFile,
  IConflictSidesGit,
  ResidueConflictReportEntry,
} from './types.mts';

import { Lazy } from '../base/index.mts';

import {
  AbsentSideText,
  ConflictSideName,
  ConflictSidesDirectoryName,
  NoHunksText,
  NoSubjectText,
} from './constants.mts';

/**
 * Writes both sides of each residue conflict to files, and renders the brief of each conflict that
 * names those files beside its hunks.
 *
 * The sides go to files rather than into the brief because whole sides printed inline make the
 * brief too large to read, even for small conflicts.
 */
export class ConflictBriefs {
  readonly #options: ConflictBriefsOptions;
  readonly #briefs = new Lazy<readonly ConflictBrief[]>(() =>
    this.#options.entries.map(entry => ({
      base: this.#sideFileOf(entry, ConflictSideName.Base),
      entry,
      replayed: this.#sideFileOf(entry, ConflictSideName.Replayed),
    })),
  );

  private constructor(options: ConflictBriefsOptions) {
    this.#options = options;
  }

  /**
   * The briefs as JSON, each naming its side files, its last commit subjects and its hunks.
   */
  public get json(): string {
    return JSON.stringify(
      this.#briefs.value.map(({ base, entry, replayed }) => ({
        base: { file: base?.file ?? null, subject: entry.base.subject },
        hunks: entry.hunks,
        path: entry.path,
        replayed: { file: replayed?.file ?? null, subject: entry.replayed.subject },
      })),
      null,
      2,
    );
  }

  /**
   * The files the conflicts' sides are written to, leaving out each side the path is absent on.
   */
  public get sideFiles(): readonly ConflictSideFile[] {
    return this.#briefs.value.flatMap(({ base, replayed }) =>
      [base, replayed].flatMap(side => (side === null ? [] : [side])),
    );
  }

  /**
   * The briefs as text, one block per conflicted path.
   */
  public get text(): string {
    return this.#briefs.value.map(brief => ConflictBriefs.textOf(brief)).join('\n\n');
  }

  private static hunkLinesOf(hunks: readonly ConflictHunk[]): readonly string[] {
    if (hunks.length === 0) {
      return [NoHunksText];
    }
    return hunks.flatMap(({ firstLine, lines }) => [
      `----- hunk at line ${firstLine} -----`,
      ...lines,
    ]);
  }

  private static textOf({ base, entry, replayed }: ConflictBrief): string {
    return [
      `path: ${entry.path}`,
      `base subject: ${entry.base.subject ?? NoSubjectText}`,
      `replayed subject: ${entry.replayed.subject ?? NoSubjectText}`,
      `base side: ${base?.file ?? AbsentSideText}`,
      `replayed side: ${replayed?.file ?? AbsentSideText}`,
      ...ConflictBriefs.hunkLinesOf(entry.hunks),
      `----- end: ${entry.path} -----`,
    ].join('\n');
  }

  #sideFileOf(entry: ResidueConflictReportEntry, name: ConflictSideName): ConflictSideFile | null {
    const side: ConflictSide = entry[name];
    return side.text === null
      ? null
      : { file: join(this.#options.directory, name, entry.path), text: side.text };
  }

  /**
   * Locates the directory, inside the per-worktree git directory, that conflict sides are written
   * under.
   */
  public static locate<E extends Error>(git: IConflictSidesGit<E>): Result<string, E> {
    return git.getGitPath(ConflictSidesDirectoryName);
  }

  public static of(options: ConflictBriefsOptions): ConflictBriefs {
    return new ConflictBriefs(options);
  }

  /**
   * Writes each conflict's sides to their files, after removing every side file an earlier rebase
   * stop left in the directory.
   */
  public write(): void {
    rmSync(this.#options.directory, { force: true, recursive: true });
    for (const { file, text } of this.sideFiles) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, text);
    }
  }
}
