import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Result } from '@tooling/lib/errors';

import type {
  ConflictAnalysis,
  ConflictHunk,
  ConflictReportEntry,
  ConflictResolution,
  ConflictSide,
  ConflictSideOptions,
  DroppedResolutionsQuery,
  IRebaseGit,
  MergeFileBlobs,
  ModuleStatement,
  RebaseConflictsOptions,
  RegenerateResolution,
  RegenerationOptions,
  ResidueConflictReportEntry,
  UnmergedStageIds,
} from './types.mts';
import type { LockfileResolution } from '../lockfile/index.mts';

import { isScriptPath } from '../../config/extensions.mts';
import { LockfilePath } from '../../config/regeneration.mts';
import { Lazy } from '../base/index.mts';
import { YarnLockfile } from '../lockfile/index.mts';
import { Regeneration } from '../regeneration/index.mts';

import { ConflictedText } from './conflicted-text.mts';
import {
  CheckedOutRef,
  ConflictClass,
  ConflictMarkerPattern,
  ConflictResolutionKind,
  ModuleBindingNamePattern,
  ModuleBindingSeparatorPattern,
  ModuleStatementGroup,
  ModuleStatementPattern,
  ReplayedCommitRef,
  UndecodableCharacters,
} from './constants.mts';
import { DroppedResolutionsError, ResidueConflictError } from './errors.mts';

/**
 * Classifies the conflicted paths of a rebase stop, resolves those that have a mechanical
 * resolution, and reports the lockfile resolutions of the branch that a regeneration dropped.
 *
 * A side holding the Unicode replacement character or a NUL is residue before any other class is
 * tried. Writing such text back, a regeneration included, would corrupt the file, because the
 * first is what a lossy UTF-8 decode inserts and the second marks binary content.
 *
 * Adjacent adds resolve only for single-line import or re-export statements in a TypeScript or
 * JavaScript module, because only there can order not change meaning. They also resolve only where
 * the two sides add no import of the same module and neither side's added lines bind a name the
 * other side's bind, since a union would declare that name twice.
 *
 * A file {@link Regeneration} declares generated is handed the base side, or a deletion where the
 * base holds none, so the continued rebase commits nothing invalid before regeneration. The
 * replayed side is never handed over: `yarn install` keeps the resolutions a lockfile already
 * holds, so the replayed side would undo a lockfile-only bump the base made, and regeneration adds
 * the replayed changes on top.
 *
 * Text that is the base side byte for byte is never taken as a recorded resolution. Git leaves the
 * base side, with no markers, in the working tree of a text file marked `-merge` or
 * `merge=binary`, and rerere does not list that file.
 *
 * Whitespace-only means trailing whitespace and line endings alone. A change to a line's leading
 * indentation is never whitespace-only, because indentation carries meaning in YAML, Python,
 * Markdown and Makefiles.
 */
export class RebaseConflicts {
  readonly #git: IRebaseGit;
  readonly #rerereActive = new Lazy(() => this.#git.isRerereActive());
  readonly #rerereRemaining = new Lazy(() => new Set(this.#git.getRerereRemaining()));
  readonly #root = new Lazy(() => this.#git.getTopLevel());

  private constructor(git: IRebaseGit) {
    this.#git = git;
  }

  private static bindingsOf(statements: readonly ModuleStatement[]): string[] {
    return statements.flatMap(({ clause }) =>
      clause
        .split(ModuleBindingSeparatorPattern)
        .flatMap(binding => ModuleBindingNamePattern.exec(binding.trim())?.slice(0, 1) ?? []),
    );
  }

  private static isUndecodable(text: string): boolean {
    return UndecodableCharacters.some(character => text.includes(character));
  }

  private static significantText(text: string): string {
    const lines = text.split('\n').map(line => line.trimEnd());
    return (lines.at(-1) === '' ? lines.slice(0, -1) : lines).join('\n');
  }

  private static statementsOf(lines: readonly string[]): ModuleStatement[] | null {
    const statements = lines.flatMap(line => {
      const match = ModuleStatementPattern.exec(line.trim());
      const clause = match?.at(ModuleStatementGroup.Clause);
      const specifier = match?.at(ModuleStatementGroup.Specifier);
      return clause === undefined || specifier === undefined ? [] : [{ clause, specifier }];
    });
    return statements.length === lines.length ? statements : null;
  }

  private static unreadLockfileAt(source: string): DroppedResolutionsError {
    return new DroppedResolutionsError({
      detail: `${LockfilePath} could not be read at ${source}`,
    });
  }

  #addsApart(stages: MergeFileBlobs): boolean {
    const baseAdditions = this.#git.getLinesAddedBetween({
      from: stages.ancestor,
      to: stages.base,
    });
    const replayedAdditions = this.#git.getLinesAddedBetween({
      from: stages.ancestor,
      to: stages.replayed,
    });
    if (
      baseAdditions === null ||
      replayedAdditions === null ||
      baseAdditions.length === 0 ||
      replayedAdditions.length === 0
    ) {
      return false;
    }
    const baseStatements = RebaseConflicts.statementsOf(baseAdditions);
    const replayedStatements = RebaseConflicts.statementsOf(replayedAdditions);
    if (baseStatements === null || replayedStatements === null) {
      return false;
    }
    const replayedSpecifiers = new Set(replayedStatements.map(({ specifier }) => specifier));
    const replayedBindings = new Set(RebaseConflicts.bindingsOf(replayedStatements));
    return (
      !baseStatements.some(({ specifier }) => replayedSpecifiers.has(specifier)) &&
      !RebaseConflicts.bindingsOf(baseStatements).some(name => replayedBindings.has(name))
    );
  }

  #analysisOf(path: string): ConflictAnalysis {
    const stages = this.#git.getUnmergedStageIds(path);
    if (this.#holdsUndecodableText(stages)) {
      return { kind: ConflictClass.Residue, stages };
    }
    const command = Regeneration.declared.commandOf(path);
    if (command !== null) {
      return { command, kind: ConflictClass.Generated };
    }
    const recorded = this.#recordedResolutionOf(path, stages);
    if (recorded !== null) {
      return { kind: ConflictClass.RerereKnown, text: recorded };
    }
    if (stages.base === null || stages.replayed === null) {
      return { kind: ConflictClass.Residue, stages };
    }
    const baseText = this.#git.getBlobText(stages.base);
    if (
      RebaseConflicts.significantText(baseText) ===
      RebaseConflicts.significantText(this.#git.getBlobText(stages.replayed))
    ) {
      return { kind: ConflictClass.WhitespaceOnly, text: baseText };
    }
    if (stages.ancestor === null || !isScriptPath(path)) {
      return { kind: ConflictClass.Residue, stages };
    }
    const complete = { ancestor: stages.ancestor, base: stages.base, replayed: stages.replayed };
    return this.#addsApart(complete)
      ? { kind: ConflictClass.AdjacentAdds, stages: complete }
      : { kind: ConflictClass.Residue, stages };
  }

  #entryOf(path: string): ConflictReportEntry {
    const analysis = this.#analysisOf(path);
    if (analysis.kind !== ConflictClass.Residue) {
      return { kind: analysis.kind, path };
    }
    return {
      base: this.#sideOf(path, { blob: analysis.stages.base, ref: CheckedOutRef }),
      hunks: this.#hunksOf(path),
      kind: ConflictClass.Residue,
      path,
      replayed: this.#sideOf(path, { blob: analysis.stages.replayed, ref: ReplayedCommitRef }),
    };
  }

  #holdsUndecodableText({ base, replayed }: UnmergedStageIds): boolean {
    return [base, replayed].some(
      blob => blob !== null && RebaseConflicts.isUndecodable(this.#git.getBlobText(blob)),
    );
  }

  #hunksOf(path: string): readonly ConflictHunk[] {
    const file = join(this.#root.value, path);
    return existsSync(file) ? ConflictedText.of(readFileSync(file, 'utf8')).hunks : [];
  }

  #lockfileAt(ref: string): null | YarnLockfile {
    const text = this.#git.getFileTextAt({ path: LockfilePath, ref });
    return text === null ? null : YarnLockfile.of(text);
  }

  #recordedResolutionOf(path: string, { base }: UnmergedStageIds): null | string {
    if (!this.#rerereActive.value || this.#rerereRemaining.value.has(path)) {
      return null;
    }
    const file = join(this.#root.value, path);
    if (!existsSync(file)) {
      return null;
    }
    const text = readFileSync(file, 'utf8');
    if (ConflictMarkerPattern.test(text)) {
      return null;
    }
    return base !== null && text === this.#git.getBlobText(base) ? null : text;
  }

  #regenerationOf({ command, path }: RegenerationOptions): RegenerateResolution {
    const { base } = this.#git.getUnmergedStageIds(path);
    return base === null
      ? { command, deleted: true, kind: ConflictResolutionKind.Regenerate }
      : { command, kind: ConflictResolutionKind.Regenerate, text: this.#git.getBlobText(base) };
  }

  #sideOf(path: string, { blob, ref }: ConflictSideOptions): ConflictSide {
    return {
      subject: this.#git.getLastCommitSubject({ path, ref }),
      text: blob === null ? null : this.#git.getBlobText(blob),
    };
  }

  public static at({ git }: RebaseConflictsOptions): RebaseConflicts {
    return new RebaseConflicts(git);
  }

  public classify(path: string): ConflictClass {
    return this.#analysisOf(path).kind;
  }

  public droppedResolutions({
    newBase,
    oldHead,
  }: DroppedResolutionsQuery): Result<readonly LockfileResolution[], DroppedResolutionsError> {
    const mergeBase = this.#git.getMergeBase({ base: newBase, head: oldHead });
    if (mergeBase.error !== undefined) {
      return {
        error: new DroppedResolutionsError({
          cause: mergeBase.error,
          detail: `${oldHead} shares no merge base with ${newBase}`,
        }),
      };
    }
    const forkPoint = mergeBase.data.trim();
    const branch = this.#lockfileAt(oldHead);
    if (branch === null) {
      return { error: RebaseConflicts.unreadLockfileAt(oldHead) };
    }
    const forkPointLockfile = this.#lockfileAt(forkPoint);
    if (forkPointLockfile === null) {
      return { error: RebaseConflicts.unreadLockfileAt(forkPoint) };
    }
    const regenerated = join(this.#root.value, LockfilePath);
    if (!existsSync(regenerated)) {
      return { error: RebaseConflicts.unreadLockfileAt(regenerated) };
    }
    return {
      data: branch.droppedFrom({
        forkPoint: forkPointLockfile,
        regenerated: YarnLockfile.of(readFileSync(regenerated, 'utf8')),
      }),
    };
  }

  public report(): readonly ConflictReportEntry[] {
    return this.#git.getConflictedPaths().map(path => this.#entryOf(path));
  }

  public residue(): readonly ResidueConflictReportEntry[] {
    return this.report().filter(entry => entry.kind === ConflictClass.Residue);
  }

  public resolve(path: string): Result<ConflictResolution, ResidueConflictError> {
    const analysis = this.#analysisOf(path);
    switch (analysis.kind) {
      case ConflictClass.AdjacentAdds:
        return {
          data: {
            kind: ConflictResolutionKind.Text,
            text: this.#git.mergeFileUnion(analysis.stages),
          },
        };
      case ConflictClass.Generated:
        return { data: this.#regenerationOf({ command: analysis.command, path }) };
      case ConflictClass.RerereKnown:
      case ConflictClass.WhitespaceOnly:
        return { data: { kind: ConflictResolutionKind.Text, text: analysis.text } };
      case ConflictClass.Residue:
        return { error: new ResidueConflictError({ path }) };
    }
  }
}
