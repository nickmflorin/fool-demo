import { isBuiltin } from 'node:module';
import { posix } from 'node:path';

import type { Result } from '@tooling/lib/errors';

import type {
  IRebaseGit,
  RebaseScopeDependencies,
  RebaseScopeQuery,
  RebaseScopeVerdict,
  RebaseScopeVerdictInputs,
} from './types.mts';
import type { IImportGraph } from '../imports/index.mts';

import { isScriptPath } from '../../config/extensions.mts';

import {
  isDependencyManifest,
  isRootInput,
  RebaseScopeReason,
  RebaseScopeReasons,
  RelativeSpecifierPrefix,
  RepositoryRootDirectory,
  SpecifierQueryMarker,
} from './constants.mts';
import { RebaseScopeError } from './errors.mts';

/**
 * Decides whether rebasing a pull request onto a new base calls for verification.
 */
export class RebaseScope {
  private readonly git: IRebaseGit;
  private readonly imports: IImportGraph;

  private constructor({ git, imports }: RebaseScopeDependencies) {
    this.git = git;
    this.imports = imports;
  }

  private static isScriptSpecifier(entry: string): boolean {
    const specifier = entry.slice(entry.indexOf(':') + 1);
    if (isBuiltin(specifier) || specifier.includes(SpecifierQueryMarker)) {
      return false;
    }
    if (!specifier.startsWith(RelativeSpecifierPrefix) && !posix.isAbsolute(specifier)) {
      return true;
    }
    return posix.extname(specifier) === '' || isScriptPath(specifier);
  }

  private static reachesDependencies(path: string, reached: ReadonlySet<string>): boolean {
    if (!isDependencyManifest(posix.basename(path))) {
      return false;
    }
    const directory = posix.dirname(path);
    return (
      directory === RepositoryRootDirectory ||
      [...reached].some(file => file.startsWith(`${directory}/`))
    );
  }

  private static verdictOf({
    conflictsResolved,
    rootInputs,
    ...facts
  }: RebaseScopeVerdictInputs): RebaseScopeVerdict {
    if (conflictsResolved) {
      return {
        ...facts,
        reason: RebaseScopeReason.ConflictsResolved,
        verify: RebaseScopeReasons[RebaseScopeReason.ConflictsResolved].verify,
      };
    }
    if (facts.baseDiffCount === 0) {
      return {
        ...facts,
        reason: RebaseScopeReason.NoBaseChange,
        verify: RebaseScopeReasons[RebaseScopeReason.NoBaseChange].verify,
      };
    }
    if (facts.intersection.length > 0) {
      return {
        ...facts,
        reason: RebaseScopeReason.Overlap,
        verify: RebaseScopeReasons[RebaseScopeReason.Overlap].verify,
      };
    }
    if (rootInputs.length > 0) {
      return {
        ...facts,
        intersection: rootInputs,
        reason: RebaseScopeReason.RootInput,
        verify: RebaseScopeReasons[RebaseScopeReason.RootInput].verify,
      };
    }
    return facts.unresolved.length === 0
      ? {
          ...facts,
          reason: RebaseScopeReason.NoOverlap,
          verify: RebaseScopeReasons[RebaseScopeReason.NoOverlap].verify,
        }
      : {
          ...facts,
          reason: RebaseScopeReason.UnresolvedImport,
          verify: RebaseScopeReasons[RebaseScopeReason.UnresolvedImport].verify,
        };
  }

  private reachesAny(path: string, targets: readonly string[]): boolean {
    const { files } = this.imports.closureOf([path]);
    return targets.some(target => files.has(target));
  }

  public static at(dependencies: RebaseScopeDependencies): RebaseScope {
    return new RebaseScope(dependencies);
  }

  public of({
    conflictsResolved,
    head,
    newBase,
    oldBase,
    pullRequestBase,
  }: RebaseScopeQuery): Result<RebaseScopeVerdict, RebaseScopeError> {
    const baseDiff = this.git.getChangedPaths({ from: oldBase, to: newBase });
    if (baseDiff.error !== undefined) {
      return {
        error: new RebaseScopeError({
          cause: baseDiff.error,
          detail: `git could not compare ${oldBase} with ${newBase}`,
        }),
      };
    }
    const mergeBase = this.git.getMergeBase({ base: pullRequestBase, head });
    if (mergeBase.error !== undefined) {
      return {
        error: new RebaseScopeError({
          cause: mergeBase.error,
          detail: `${head} shares no merge base with ${pullRequestBase}`,
        }),
      };
    }
    const forkPoint = mergeBase.data.trim();
    const own = this.git.getChangedPaths({ from: forkPoint, to: head });
    if (own.error !== undefined) {
      return {
        error: new RebaseScopeError({
          cause: own.error,
          detail: `git could not compare ${forkPoint} with ${head}`,
        }),
      };
    }
    const { files, unresolved } = this.imports.closureOf(own.data);
    const intersection = baseDiff.data
      .filter(
        path =>
          files.has(path) ||
          RebaseScope.reachesDependencies(path, files) ||
          this.reachesAny(path, own.data),
      )
      .toSorted();
    return {
      data: RebaseScope.verdictOf({
        baseDiffCount: baseDiff.data.length,
        conflictsResolved,
        intersection,
        rootInputs: baseDiff.data.filter(path => isRootInput(path)).toSorted(),
        unresolved: unresolved.filter(entry => RebaseScope.isScriptSpecifier(entry)),
      }),
    };
  }
}
