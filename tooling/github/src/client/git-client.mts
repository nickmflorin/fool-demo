import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { z } from 'zod';
import type { Result } from '@tooling/lib/errors';
import type {
  ChangedFileStatusEntry,
  ChangeSpan,
  CommitAncestryOptions,
  DetachedWorktreeOptions,
  GitHubRepository,
  IBranchWorktreeSyncGit,
  IGeneratedMarksGit,
  InterdiffOptions,
  InterdiffRead,
  IPlanGit,
  IReviewBaseChangeGit,
  IReviewChangedFilesGit,
  IReviewCorpusGit,
  IReviewFileClassificationsGit,
  IReviewPreparationGit,
  IScratchWorktreeGit,
  IWorktreeRescueGit,
  IWriterWorktreeGit,
  LastCommitSubjectOptions,
  LeadingLinesContainingOptions,
  LeadingLinesOptions,
  LeasedPushOptions,
  LinguistGeneratedOptions,
  ListRemoteRefsOptions,
  MergeBaseOptions,
  MergeFileBlobs,
  PlanCommit,
  PlanCommitsOptions,
  PlanNamingCommitsOptions,
  PushRefOptions,
  RemoteDivergence,
  RemoteRef,
  ReplayOntoOptions,
  ReviewPathsExportOptions,
  RevisionFileOptions,
  RevisionRange,
  ScratchCommitOptions,
  UnmergedStageIds,
  WorktreeResetOptions,
} from '@tooling/monorepo/model';
import {
  PushRefOutcome,
  RejectedPushOutput,
  RescueCommitIdentity,
  RescueCommitMessage,
} from '@tooling/monorepo/model';
import type { PatchIdsRead } from '@tooling/monorepo/model/github/client';

import type {
  CommitPushOptions,
  CommitsBehindOptions,
  GitClientAtOptions,
  IGitClient,
  PatchCommitOptions,
  RunGit,
  RunGitBytes,
  RunGitChecked,
  TrialMerge,
  TrialMergeOptions,
  WorkingTreeChange,
} from './types.mts';

import { CommandError, entriesOf, git, gitOrNull, linesOf } from '../git/index.mts';
import { filesAtRevisions } from '../git/revisions.mts';
import { gitBytes } from '../git/runner.mts';
import { gitHubRepositoryOf } from '../pull-requests/references.mts';
import { parseWorktrees } from '../worktrees/index.mts';

import {
  changedFileStatusEntriesOf,
  leadingLineMatchesOf,
  leadingLinesOf,
  linguistGeneratedPathsOf,
} from './changed-file-output.mts';
import { commandResultOf } from './command-result-of.mts';
import {
  BranchRefPrefix,
  ChangeCommitMessage,
  ConflictStage,
  HookRepositoryEnv,
  IgnoredEntryArgs,
  IntegrationRefs,
  LeftRightCount,
  LinguistGeneratedAttribute,
  MergeTreeConflictStatus,
  NotAncestorStatus,
  ObjectId,
  OriginPrefix,
  PlanCommitFieldSeparator,
  PlanCommitFormat,
  PorcelainStatusWidth,
  PorcelainTwoPathStatus,
  RangeDiffCreationFactor,
  RebaseHeadFiles,
  ReflogEntry,
  ReflogScanLimit,
  RerereCache,
  ScratchCommitIdentity,
  ScratchCommitMessage,
  UnmergedEntry,
} from './constants.mts';
import { TrialMergeError } from './errors.mts';
import { interdiffOf } from './range-diff-output.mts';
import { PlanCommitFieldsSchema } from './schemas.mts';

/**
 * Defines the diff flags a patch id is read with.
 *
 * Git's user configuration can turn on color, an external diff, a text conversion, rename detection
 * or other path prefixes, each of which changes the diff and so its patch id. Without `--binary`,
 * git prints only that a binary file differs, so a change to its content leaves the id unchanged.
 */
const PatchDiffFlags = Object.freeze([
  '--binary',
  '--no-color',
  '--no-ext-diff',
  '--no-renames',
  '--no-textconv',
  '--src-prefix=a/',
  '--dst-prefix=b/',
] as const);

const PatchIdArgs = Object.freeze(['patch-id', '--stable'] as const);

const RemoteRefLine = /^(?<sha>[0-9a-f]+)\t(?<ref>\S+)$/;

const RescueIndexDirectoryPrefix = 'rescue-index-';

const RescueIndexFileName = 'index';

const PatchIndexDirectoryPrefix = 'patch-index-';

const basicCredentialOf = (token: string): string =>
  Buffer.from(`x-access-token:${token}`).toString('base64');

const tokenPushEnvOf = (token: string) => ({
  GIT_CONFIG_COUNT: '1',
  GIT_CONFIG_KEY_0: 'http.extraHeader',
  GIT_CONFIG_VALUE_0: `Authorization: Basic ${basicCredentialOf(token)}`,
  GIT_TERMINAL_PROMPT: '0',
});

/**
 * Defines the diff flags a unified diff is read with, so that the diff matches the one GitHub shows
 * for a pull request.
 *
 * Git's user configuration can turn on color, an external diff, a text conversion or other path
 * prefixes, and can change the context and rename detection, each of which would move the diff's
 * lines away from the ones GitHub accepts a review comment on.
 */
const UnifiedDiffFlags = Object.freeze([
  '--find-renames',
  '--no-color',
  '--no-ext-diff',
  '--no-textconv',
  '--unified=3',
  '--src-prefix=a/',
  '--dst-prefix=b/',
] as const);

const WorkingTreeDiffArgs = Object.freeze([
  'diff',
  '--name-status',
  '-z',
  '--find-renames',
  'HEAD',
  '--',
] as const);

const UntrackedFileArgs = Object.freeze([
  'ls-files',
  '-z',
  '--others',
  '--exclude-standard',
] as const);

const TwoPathStatus = /^[CR]/;

const DeletedStatus = 'D';

const FileBoundary = Buffer.from('\ndiff --git ');

const TreeBlobPattern = /^(?!120000 )\d+ blob (?<id>[\da-f]+)\t(?<path>.+)$/s;

const BatchLineEnd = 0x0a;

const PatchIdLineSchema = z
  .string()
  .regex(/^[\da-f]+ [\da-f]+$/)
  .transform(line => line.split(' '))
  .pipe(z.tuple([z.string(), z.string()]))
  .transform(([patchId, commit]) => ({ commit, patchId }));

const sectionStartsOf = (diff: Buffer, from: number): number[] => {
  const boundary = diff.indexOf(FileBoundary, from);
  return boundary === -1 ? [] : [boundary + 1, ...sectionStartsOf(diff, boundary + 1)];
};

const fileSectionsOf = (diff: Buffer): Buffer[] => {
  const framed = Buffer.concat([Buffer.from('\n'), diff]);
  const starts = sectionStartsOf(framed, 0);
  return starts.map((start, index) =>
    framed.subarray(start, starts.at(index + 1) ?? framed.length),
  );
};

const labelledStreamOf = (sections: readonly Buffer[]): Buffer =>
  Buffer.concat(
    sections.flatMap((section, index) => [
      Buffer.from(`commit ${(index + 1).toString(16).padStart(40, '0')}\n`),
      section,
    ]),
  );

const patchIdLinesOf = (output: Buffer) =>
  linesOf(output.toString()).map(line => PatchIdLineSchema.parse(line));

const workingTreeChangesOf = (entries: readonly string[]): WorkingTreeChange[] => {
  const changes: WorkingTreeChange[] = [];
  const remaining = [...entries];
  let status = remaining.shift();
  while (status !== undefined) {
    const path = remaining.shift() ?? '';
    if (TwoPathStatus.test(status)) {
      changes.push({ path: remaining.shift() ?? path, previousPath: path });
    } else if (status !== DeletedStatus && path !== '') {
      changes.push({ path });
    }
    status = remaining.shift();
  }
  return changes;
};

const porcelainPathsOf = (entries: readonly string[]): string[] => {
  const paths: string[] = [];
  let skipsNext = false;
  for (const entry of entries) {
    if (skipsNext) {
      skipsNext = false;
    } else {
      paths.push(entry.slice(PorcelainStatusWidth));
      skipsNext = PorcelainTwoPathStatus.test(entry);
    }
  }
  return paths;
};

/**
 * Runs the git commands the tooling models ask of a checkout through the git CLI, and returns each
 * answer as a value or a failure the caller reads.
 */
export class GitClient
  implements
    IBranchWorktreeSyncGit,
    IGeneratedMarksGit,
    IGitClient,
    IPlanGit,
    IReviewBaseChangeGit<CommandError>,
    IReviewChangedFilesGit,
    IReviewCorpusGit,
    IReviewFileClassificationsGit,
    IReviewPreparationGit,
    IScratchWorktreeGit,
    IWorktreeRescueGit,
    IWriterWorktreeGit
{
  readonly #cwd: string;
  readonly #run: RunGit;
  readonly #runBytes: RunGitBytes;
  readonly #runChecked: RunGitChecked;

  private constructor({ cwd, run, runBytes, runChecked }: Required<GitClientAtOptions>) {
    this.#cwd = cwd;
    this.#run = run;
    this.#runBytes = runBytes;
    this.#runChecked = runChecked;
  }

  public static at({ cwd, run, runBytes, runChecked }: GitClientAtOptions): GitClient {
    return new GitClient({
      cwd,
      run: run ?? (args => gitOrNull(args, { cwd })),
      runBytes:
        runBytes ?? ((args, options) => commandResultOf(() => gitBytes(args, { ...options, cwd }))),
      runChecked:
        runChecked ?? ((args, options) => commandResultOf(() => git(args, { ...options, cwd }))),
    });
  }

  private static conflictsOrFailure(
    error: CommandError,
    { base, head }: TrialMergeOptions,
  ): Result<TrialMerge, TrialMergeError> {
    const entries = entriesOf(error.stdout);
    const tree = entries.at(0);
    if (error.status === MergeTreeConflictStatus && tree !== undefined && ObjectId.test(tree)) {
      return { data: { clean: false, paths: [...new Set(entries.slice(1))] } };
    }
    return { error: new TrialMergeError({ base, cause: error, head }) };
  }

  private static topLiteral(path: string): string {
    return `:(top,literal)${path}`;
  }

  public addDetachedWorktree({
    commit,
    path,
  }: DetachedWorktreeOptions): Result<true, CommandError> {
    const added = this.#runChecked(
      ['-c', 'core.hooksPath=/dev/null', 'worktree', 'add', '--detach', '--quiet', path, commit],
      { env: HookRepositoryEnv },
    );
    if (added.error !== undefined) {
      return added;
    }
    return { data: true };
  }

  public commitPatch({
    author,
    message,
    parent,
    patchPath,
  }: PatchCommitOptions): Result<string, CommandError> {
    const indexDirectory = mkdtempSync(join(tmpdir(), PatchIndexDirectoryPrefix));
    const env = { ...HookRepositoryEnv, GIT_INDEX_FILE: join(indexDirectory, RescueIndexFileName) };
    try {
      const seeded = this.#runChecked(['read-tree', parent], { env });
      if (seeded.error !== undefined) {
        return seeded;
      }
      const applied = this.#runChecked(['apply', '--cached', '--whitespace=nowarn', patchPath], {
        env,
      });
      if (applied.error !== undefined) {
        return applied;
      }
      const tree = this.#runChecked(['write-tree'], { env });
      if (tree.error !== undefined) {
        return tree;
      }
      const committed = this.#runChecked(
        ['commit-tree', tree.data.trim(), '-p', parent, '-m', message],
        {
          env: {
            GIT_AUTHOR_EMAIL: author.email,
            GIT_AUTHOR_NAME: author.name,
            GIT_COMMITTER_EMAIL: author.email,
            GIT_COMMITTER_NAME: author.name,
          },
        },
      );
      if (committed.error !== undefined) {
        return committed;
      }
      return { data: committed.data.trim() };
    } finally {
      rmSync(indexDirectory, { force: true, recursive: true });
    }
  }

  public commitTree({ parent, tree }: ScratchCommitOptions): Result<string, CommandError> {
    const committed = this.#runChecked([
      '-c',
      `user.name=${ScratchCommitIdentity.name}`,
      '-c',
      `user.email=${ScratchCommitIdentity.email}`,
      'commit-tree',
      tree,
      '-p',
      parent,
      '-m',
      ScratchCommitMessage,
    ]);
    if (committed.error !== undefined) {
      return committed;
    }
    return { data: committed.data.trim() };
  }

  public deleteBranch(name: string): Result<true, CommandError> {
    const deleted = this.#runChecked(['branch', '-d', name]);
    if (deleted.error !== undefined) {
      return deleted;
    }
    return { data: true };
  }

  public exportPaths({
    commit,
    directory,
    paths,
  }: ReviewPathsExportOptions): Result<null, CommandError> {
    const listed = this.#runChecked(['ls-tree', '-r', '-z', '--full-tree', commit, '--', ...paths]);
    if (listed.error !== undefined) {
      return listed;
    }
    const blobs = entriesOf(listed.data).flatMap(entry => {
      const blob = TreeBlobPattern.exec(entry);
      return blob?.groups === undefined ? [] : [{ id: blob.groups.id, path: blob.groups.path }];
    });
    const contents = this.#runBytes(['cat-file', '--batch'], {
      input: Buffer.from(blobs.map(({ id }) => `${id}\n`).join('')),
    });
    if (contents.error !== undefined) {
      return contents;
    }
    let offset = 0;
    for (const { path } of blobs) {
      const headerEnd = contents.data.indexOf(BatchLineEnd, offset);
      const size = Number(contents.data.subarray(offset, headerEnd).toString().split(' ').at(-1));
      const target = join(directory, path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, contents.data.subarray(headerEnd + 1, headerEnd + 1 + size));
      offset = headerEnd + 1 + size + 1;
    }
    return { data: null };
  }

  public fetchOrigin(): boolean {
    return this.#run(['fetch', 'origin', '--prune']) !== null;
  }

  public fetchOriginRefs(refspecs: readonly string[]): Result<null, CommandError> {
    const fetched = this.#runChecked(['fetch', 'origin', ...refspecs]);
    if (fetched.error !== undefined) {
      return fetched;
    }
    return { data: null };
  }

  public findBlobText(id: string): null | string {
    return this.#run(['cat-file', 'blob', id]);
  }

  public getBaseUpdateTime(base: string): Result<string | undefined, CommandError> {
    const newest = this.getMergeBase({ base, head: 'HEAD' });
    if (newest.error !== undefined) {
      return newest;
    }
    return this.#firstHeadContaining(newest.data);
  }

  public getBehindCount({ base, head }: ChangeSpan): Result<number, CommandError> {
    const args = ['rev-list', '--count', `${head}..${base}`];
    const output = this.#runChecked(args);
    if (output.error !== undefined) {
      return output;
    }
    const count = Number.parseInt(output.data.trim(), 10);
    if (Number.isNaN(count)) {
      return {
        error: new CommandError({
          args,
          command: 'git',
          detail: 'the commit count could not be read',
          status: 0,
          stdout: output.data,
        }),
      };
    }
    return { data: count };
  }

  public getBlobText(id: string): string {
    return this.#output(['cat-file', 'blob', id]);
  }

  public getBranchByWorktree(): Map<string, null | string> {
    return new Map(
      parseWorktrees(this.#run(['worktree', 'list', '--porcelain']) ?? '').map(
        ({ branch, path }) =>
          [path, existsSync(path) ? (branch ?? this.#rebasingBranchAt(path)) : null] as const,
      ),
    );
  }

  public getChangedPaths({ from, to }: RevisionRange): Result<readonly string[], CommandError> {
    const output = this.#runChecked(['diff', '--name-only', '-z', '--no-renames', from, to]);
    if (output.error !== undefined) {
      return output;
    }
    return { data: entriesOf(output.data) };
  }

  public getCommitId(ref: string): Result<string, CommandError> {
    const output = this.#runChecked(['rev-parse', '--verify', `${ref}^{commit}`]);
    if (output.error !== undefined) {
      return output;
    }
    return { data: output.data.trim() };
  }

  public getCommitsBehind({ base, head }: CommitsBehindOptions): null | number {
    const output = this.#run([
      'rev-list',
      '--count',
      `${OriginPrefix}${head}..${OriginPrefix}${base}`,
    ]);
    return output === null ? null : Number(output.trim());
  }

  public getCommitsNaming({
    pullRequests,
    ref,
  }: PlanNamingCommitsOptions): Result<readonly PlanCommit[], CommandError> {
    if (pullRequests.length === 0) {
      return { data: [] };
    }
    return this.#planCommitsOf([
      'log',
      '-z',
      '--fixed-strings',
      PlanCommitFormat,
      ...pullRequests.map(number => `--grep=#${number}`),
      ref,
      '--',
    ]);
  }

  public getCommitsTouching({
    limit,
    path,
    ref,
  }: PlanCommitsOptions): Result<readonly PlanCommit[], CommandError> {
    return this.#planCommitsOf([
      'log',
      `--max-count=${limit}`,
      '-z',
      PlanCommitFormat,
      ref,
      '--',
      GitClient.topLiteral(path),
    ]);
  }

  public getConflictedPaths(): string[] {
    return entriesOf(this.#output(['diff', '--name-only', '-z', '--diff-filter=U']));
  }

  public getDiffStatuses({
    from,
    to,
  }: RevisionRange): Result<readonly ChangedFileStatusEntry[], CommandError> {
    const output = this.#runChecked([
      'diff',
      '--name-status',
      '-z',
      '--find-renames',
      '--no-color',
      from,
      to,
      '--',
    ]);
    if (output.error !== undefined) {
      return output;
    }
    return { data: changedFileStatusEntriesOf(entriesOf(output.data)) };
  }

  public getFileTextAt({ path, ref }: RevisionFileOptions): null | string {
    return this.#run(['cat-file', 'blob', `${ref}:${path}`]);
  }

  public getGitPath(name: string): Result<string, CommandError> {
    return commandResultOf(() => this.#gitPathOf(name));
  }

  public getHeadAt(path: string): Result<string, CommandError> {
    const output = this.#runChecked(['-C', path, 'rev-parse', '--verify', 'HEAD^{commit}']);
    if (output.error !== undefined) {
      return output;
    }
    return { data: output.data.trim() };
  }

  public getIgnoredEntries(): Result<readonly string[], CommandError> {
    const listed = this.#runChecked([...IgnoredEntryArgs]);
    if (listed.error !== undefined) {
      return listed;
    }
    return { data: entriesOf(listed.data) };
  }

  public getIndexedPaths(): Result<readonly string[], CommandError> {
    const output = this.#runChecked(['ls-files', '-z', '--cached', '--full-name']);
    if (output.error !== undefined) {
      return output;
    }
    return { data: entriesOf(output.data) };
  }

  public getIntegrationBranches(): string[] {
    return linesOf(this.#run(['for-each-ref', '--format=%(refname:short)', IntegrationRefs])).map(
      name => name.slice(OriginPrefix.length),
    );
  }

  public getInterdiff({ after, before }: InterdiffOptions): Result<InterdiffRead, CommandError> {
    const beforeChange = this.#changeCommitOf(before);
    if (beforeChange.error !== undefined) {
      return beforeChange;
    }
    const afterChange = this.#changeCommitOf(after);
    if (afterChange.error !== undefined) {
      return afterChange;
    }
    const output = this.#runChecked([
      'range-diff',
      '--no-color',
      `--creation-factor=${RangeDiffCreationFactor}`,
      `${before.base}..${beforeChange.data}`,
      `${after.base}..${afterChange.data}`,
    ]);
    if (output.error !== undefined) {
      return output;
    }
    return { data: interdiffOf(output.data) };
  }

  public getLastCommitSubject({ path, ref }: LastCommitSubjectOptions): null | string {
    const subjects = linesOf(
      this.#run(['log', '-1', '--format=%s', ref, '--', GitClient.topLiteral(path)]),
    );
    return subjects.at(0) ?? null;
  }

  public getLeadingLines({
    count,
    paths,
    ref,
  }: LeadingLinesOptions): Result<ReadonlyMap<string, readonly string[]>, CommandError> {
    return commandResultOf(
      () =>
        new Map(
          filesAtRevisions(
            this.#cwd,
            paths.map(path => ({ path, revision: ref })),
          ).flatMap(({ content, path }) =>
            content === null ? [] : [[path, leadingLinesOf(content, count)] as const],
          ),
        ),
    );
  }

  public getLeadingLinesContaining({
    count,
    text,
  }: LeadingLinesContainingOptions): Result<ReadonlyMap<string, readonly string[]>, CommandError> {
    const output = this.#runChecked([
      'grep',
      '-z',
      '-n',
      '-i',
      '-I',
      '-F',
      '--full-name',
      '--no-color',
      '-e',
      text,
    ]);
    if (output.error === undefined) {
      return { data: leadingLineMatchesOf(output.data, count) };
    }
    return output.error.status === 1 && output.error.stdout === '' ? { data: new Map() } : output;
  }

  public getLinesAddedBetween({ from, to }: RevisionRange): null | string[] {
    const diff = this.#run(['diff', '-U0', '--no-color', '--no-ext-diff', from, to]);
    if (diff === null) {
      return null;
    }
    const lines = linesOf(diff);
    const firstHunk = lines.findIndex(line => line.startsWith('@@'));
    const hunkLines = firstHunk === -1 ? [] : lines.slice(firstHunk);
    if (hunkLines.some(line => line.startsWith('-'))) {
      return null;
    }
    return hunkLines.flatMap(line => (line.startsWith('+') ? [line.slice(1)] : []));
  }

  public getLinguistGeneratedPaths({
    paths,
    ref,
  }: LinguistGeneratedOptions): Result<ReadonlySet<string>, CommandError> {
    if (paths.length === 0) {
      return { data: new Set() };
    }
    const output = this.#runBytes(
      [
        'check-attr',
        '-z',
        '--stdin',
        ...(ref === undefined ? [] : [`--source=${ref}`]),
        LinguistGeneratedAttribute,
      ],
      { input: Buffer.from(paths.map(path => `${path}\0`).join('')) },
    );
    if (output.error !== undefined) {
      return output;
    }
    return { data: linguistGeneratedPathsOf(entriesOf(output.data.toString())) };
  }

  public getMergeBase({ base, head }: MergeBaseOptions): Result<string, CommandError> {
    const mergeBase = this.#runChecked(['merge-base', base, head]);
    if (mergeBase.error !== undefined) {
      return mergeBase;
    }
    return { data: mergeBase.data.trim() };
  }

  public getOriginGitHubRepository(): GitHubRepository | null {
    const url = this.getOriginUrl();
    return url === null ? null : gitHubRepositoryOf(url);
  }

  public getOriginRepositoryAt(directory: string): null | string {
    const url = this.#run(['-C', directory, 'remote', 'get-url', 'origin'])?.trim();
    if (url === undefined) {
      return null;
    }
    const named = gitHubRepositoryOf(url);
    return named === null ? url : `${named.owner}/${named.repository}`.toLowerCase();
  }

  public getOriginUrl(): null | string {
    return this.#run(['remote', 'get-url', 'origin'])?.trim() ?? null;
  }

  public getPatchIds({ from, to }: RevisionRange): Result<PatchIdsRead, CommandError> {
    const diff = this.#runBytes(['diff', ...PatchDiffFlags, from, to, '--']);
    if (diff.error !== undefined) {
      return diff;
    }
    const whole = this.#runBytes(PatchIdArgs, { input: diff.data });
    if (whole.error !== undefined) {
      return whole;
    }
    const sections = fileSectionsOf(diff.data);
    const files = this.#runBytes(PatchIdArgs, { input: labelledStreamOf(sections) });
    if (files.error !== undefined) {
      return files;
    }
    const idsBySection = new Map(
      patchIdLinesOf(files.data).map(
        ({ commit, patchId }) => [Number.parseInt(commit, 16) - 1, patchId] as const,
      ),
    );
    const wholeLine = patchIdLinesOf(whole.data).at(0);
    return {
      data: {
        files: sections.map((_section, index) => idsBySection.get(index) ?? null),
        whole: wholeLine === undefined ? null : wholeLine.patchId,
      },
    };
  }

  public getRemoteDivergence(branch: string): Result<RemoteDivergence, CommandError> {
    const args = ['rev-list', '--left-right', '--count', `${branch}...${OriginPrefix}${branch}`];
    const output = this.#runChecked(args);
    if (output.error !== undefined) {
      return output;
    }
    const counts = LeftRightCount.exec(output.data.trim());
    const ahead = counts?.at(1);
    const behind = counts?.at(2);
    if (ahead === undefined || behind === undefined) {
      const detail = 'the left-right commit counts could not be read';
      return {
        error: new CommandError({ args, command: 'git', detail, status: 0, stdout: output.data }),
      };
    }
    return { data: { ahead: Number(ahead), behind: Number(behind) } };
  }

  public getRerereRemaining(): string[] {
    return linesOf(this.#output(['rerere', 'remaining']));
  }

  public getTopLevel(): string {
    return this.#output(['rev-parse', '--show-toplevel']).trim();
  }

  public getTrackedPaths(ref: string): Result<readonly string[], CommandError> {
    const output = this.#runChecked(['ls-tree', '-r', '-z', '--name-only', '--full-tree', ref]);
    if (output.error !== undefined) {
      return output;
    }
    return { data: entriesOf(output.data) };
  }

  public getUncommittedPathsAt(directory: string): Result<string[], CommandError> {
    const output = this.#runChecked(['-C', directory, 'status', '--porcelain', '-z']);
    if (output.error !== undefined) {
      return output;
    }
    return { data: porcelainPathsOf(entriesOf(output.data)) };
  }

  public getUnifiedDiff({ from, to }: RevisionRange): Result<string, CommandError> {
    return this.#runChecked(['diff', ...UnifiedDiffFlags, from, to, '--']);
  }

  public getUnmergedStageIds(path: string): UnmergedStageIds {
    const ids = new Map(
      entriesOf(this.#output(['ls-files', '-u', '-z', '--', GitClient.topLiteral(path)]))
        .flatMap(entry => [...entry.matchAll(UnmergedEntry)])
        .map(([, id, stage]) => [stage, id] as const),
    );
    return {
      ancestor: ids.get(ConflictStage.Ancestor) ?? null,
      base: ids.get(ConflictStage.Base) ?? null,
      replayed: ids.get(ConflictStage.Replayed) ?? null,
    };
  }

  /**
   * Lists the files the working tree changes against `HEAD`, untracked files included and deleted
   * files left out, each renamed or copied file under its new path.
   *
   * Rename detection is asked for by flag, and a copy is read as carrying two paths, because a
   * user's `diff.renames` setting otherwise decides both: turned off it reports a rename as a
   * deletion and an addition, and set to `copies` it reports copies.
   */
  public getWorkingTreeChanges(): Result<readonly WorkingTreeChange[], CommandError> {
    const tracked = this.#runChecked([...WorkingTreeDiffArgs]);
    if (tracked.error !== undefined) {
      return tracked;
    }
    const untracked = this.#runChecked([...UntrackedFileArgs]);
    if (untracked.error !== undefined) {
      return untracked;
    }
    return {
      data: [
        ...workingTreeChangesOf(entriesOf(tracked.data)),
        ...entriesOf(untracked.data).map(path => ({ path })),
      ],
    };
  }

  public getWorktreesByBranch(): Map<string, string> {
    return new Map(
      parseWorktrees(this.#run(['worktree', 'list', '--porcelain']) ?? '').flatMap(worktree =>
        worktree.branch === null ? [] : [[worktree.branch, worktree.path] as const],
      ),
    );
  }

  public isAncestor({
    ancestor,
    descendant,
  }: CommitAncestryOptions): Result<boolean, CommandError> {
    const checked = this.#runChecked(['merge-base', '--is-ancestor', ancestor, descendant]);
    if (checked.error === undefined) {
      return { data: true };
    }
    if (checked.error.status === NotAncestorStatus) {
      return { data: false };
    }
    return checked;
  }

  public isRerereActive(): boolean {
    const setting = this.#run(['config', '--type=bool', '--get', 'rerere.enabled']);
    return setting === null ? existsSync(this.#gitPathOf(RerereCache)) : setting.trim() === 'true';
  }

  public listRemoteRefs({
    prefix,
    remote,
  }: ListRemoteRefsOptions): Result<readonly RemoteRef[], CommandError> {
    const listed = this.#runChecked(['ls-remote', remote, `${prefix}*`]);
    if (listed.error !== undefined) {
      return listed;
    }
    return {
      data: linesOf(listed.data).flatMap(line => {
        const groups = RemoteRefLine.exec(line)?.groups;
        return groups?.ref.startsWith(prefix) ? [{ ref: groups.ref, sha: groups.sha }] : [];
      }),
    };
  }

  public mergeFileUnion({ ancestor, base, replayed }: MergeFileBlobs): string {
    return this.#output(['merge-file', '--union', '-p', '--object-id', base, ancestor, replayed]);
  }

  public pushCommitTo({
    branch,
    commit,
    force,
    remote,
    token,
  }: CommitPushOptions): Result<true, CommandError> {
    const pushed = this.#runChecked(
      [
        '-c',
        'core.hooksPath=/dev/null',
        '-c',
        'credential.helper=',
        'push',
        ...(force === true ? ['--force'] : []),
        remote,
        `${commit}:refs/heads/${branch}`,
      ],
      { env: token === undefined ? {} : tokenPushEnvOf(token) },
    );
    if (pushed.error !== undefined) {
      return pushed;
    }
    return { data: true };
  }

  public pushRef({
    destination,
    expected,
    remote,
    source,
  }: PushRefOptions): Result<PushRefOutcome, CommandError> {
    const pushed = this.#runChecked([
      'push',
      ...(expected === undefined ? [] : [`--force-with-lease=${destination}:${expected}`]),
      remote,
      `${source}:${destination}`,
    ]);
    if (pushed.error === undefined) {
      return { data: PushRefOutcome.Pushed };
    }
    if (RejectedPushOutput.test(pushed.error.detail)) {
      return { data: PushRefOutcome.Rejected };
    }
    return pushed;
  }

  public pushWithLease({
    branch,
    commit,
    expected,
  }: LeasedPushOptions): Result<true, CommandError> {
    const pushed = this.#runChecked([
      'push',
      `--force-with-lease=refs/heads/${branch}:${expected}`,
      'origin',
      `${commit}:refs/heads/${branch}`,
    ]);
    if (pushed.error !== undefined) {
      return pushed;
    }
    return { data: true };
  }

  public readConflictedPaths(): Result<string[], CommandError> {
    return commandResultOf(() => this.getConflictedPaths());
  }

  public removeWorktree(path: string): Result<true, CommandError> {
    const removed = this.#runChecked(['worktree', 'remove', path]);
    if (removed.error !== undefined) {
      return removed;
    }
    return { data: true };
  }

  public removeWorktreeForcibly(path: string): Result<true, CommandError> {
    const removed = this.#runChecked(['worktree', 'remove', '--force', path], {
      env: HookRepositoryEnv,
    });
    if (removed.error !== undefined) {
      return removed;
    }
    return { data: true };
  }

  public replayOnto({ onto, range, ref }: ReplayOntoOptions): Result<string, CommandError> {
    const args = [
      'replay',
      '--ref-action=print',
      '--onto',
      onto,
      `--ref=${ref}`,
      `${range.from}..${range.to}`,
    ];
    const printed = this.#runChecked(args);
    if (printed.error !== undefined) {
      return printed;
    }
    const commit = linesOf(printed.data)
      .map(line => line.split(' '))
      .find(([verb, name]) => verb === 'update' && name === ref)
      ?.at(2);
    return commit === undefined
      ? {
          error: new CommandError({
            args,
            command: 'git',
            detail: `no update line names ${ref}`,
            status: 0,
            stdout: printed.data,
          }),
        }
      : { data: commit };
  }

  public resetWorktreeTo({ directory, ref }: WorktreeResetOptions): Result<true, CommandError> {
    const reset = this.#runChecked(['-C', directory, 'reset', '--keep', ref]);
    if (reset.error !== undefined) {
      return reset;
    }
    return { data: true };
  }

  public snapshotTreeAt(directory: string): Result<null | string, CommandError> {
    const indexDirectory = mkdtempSync(join(tmpdir(), RescueIndexDirectoryPrefix));
    try {
      return this.#snapshotTreeWith(directory, {
        ...HookRepositoryEnv,
        GIT_INDEX_FILE: join(indexDirectory, RescueIndexFileName),
      });
    } finally {
      rmSync(indexDirectory, { force: true, recursive: true });
    }
  }

  public trialMerge(options: TrialMergeOptions): Result<TrialMerge, TrialMergeError> {
    const merged = commandResultOf(() =>
      this.#output([
        'merge-tree',
        '--write-tree',
        '--name-only',
        '--no-messages',
        '-z',
        ...(options.mergeBase === undefined ? [] : [`--merge-base=${options.mergeBase}`]),
        options.base,
        options.head,
      ]),
    );
    if (merged.error !== undefined) {
      return GitClient.conflictsOrFailure(merged.error, options);
    }
    return { data: { clean: true, paths: [] } };
  }

  public writeIndexTree(): Result<string, CommandError> {
    const written = this.#runChecked(['write-tree']);
    if (written.error !== undefined) {
      return written;
    }
    return { data: written.data.trim() };
  }

  #changeCommitOf({ base, head }: ChangeSpan): Result<string, CommandError> {
    const commit = this.#runChecked([
      'commit-tree',
      '-p',
      base,
      '-m',
      ChangeCommitMessage,
      `${head}^{tree}`,
    ]);
    if (commit.error !== undefined) {
      return commit;
    }
    return { data: commit.data.trim() };
  }

  /**
   * Lists the commits among `heads` that descend from `commit`.
   *
   * An amend or a squash leaves commits HEAD no longer reaches that still held `commit`, so every
   * commit HEAD has pointed at is asked about rather than HEAD alone.
   */
  #descendantsAmong(commit: string, heads: ReadonlySet<string>): Result<string, CommandError> {
    return this.#runChecked(['rev-list', '--ancestry-path', `^${commit}`, ...heads]);
  }

  /**
   * Reads the ISO instant since which HEAD has held `commit` without a break, or undefined where
   * the newest reflog entry does not hold it, or where every one of a full scan's entries does.
   */
  #firstHeadContaining(commit: string): Result<string | undefined, CommandError> {
    const args = [
      'log',
      '-g',
      `--max-count=${ReflogScanLimit}`,
      '--date=unix',
      '--format=%H %gd',
      'HEAD',
    ];
    const reflog = this.#runChecked(args);
    if (reflog.error !== undefined) {
      return reflog;
    }
    const lines = linesOf(reflog.data);
    const entries = lines.flatMap(line => {
      const groups = ReflogEntry.exec(line)?.groups;
      return groups === undefined ? [] : [groups];
    });
    if (entries.length < lines.length) {
      const detail = 'a HEAD reflog line could not be read';
      return {
        error: new CommandError({ args, command: 'git', detail, status: 0, stdout: reflog.data }),
      };
    }
    if (entries.length === 0) {
      return { data: undefined };
    }
    const heads = new Set(entries.map(entry => entry.commit));
    const descendants = this.#descendantsAmong(commit, heads);
    if (descendants.error !== undefined) {
      return descendants;
    }
    const containing = new Set([commit, ...linesOf(descendants.data)]);
    const end = entries.findIndex(entry => !containing.has(entry.commit));
    if (end === -1 && entries.length >= ReflogScanLimit) {
      return { data: undefined };
    }
    const seconds = entries.slice(0, end === -1 ? entries.length : end).at(-1)?.seconds;
    return {
      data: seconds === undefined ? undefined : new Date(Number(seconds) * 1000).toISOString(),
    };
  }

  #gitPathOf(name: string): string {
    return resolve(this.#cwd, this.#output(['rev-parse', '--git-path', name]).trim());
  }

  #output(args: readonly string[]): string {
    return git(args, { cwd: this.#cwd });
  }

  #planCommitsOf(args: readonly string[]): Result<readonly PlanCommit[], CommandError> {
    const output = this.#runChecked(args);
    if (output.error !== undefined) {
      return output;
    }
    return {
      data: entriesOf(output.data).map(entry =>
        PlanCommitFieldsSchema.parse(entry.split(PlanCommitFieldSeparator)),
      ),
    };
  }

  /**
   * Resolves the branch a worktree is rebasing, or null where no rebase is in progress or the
   * rebase started from a detached HEAD.
   */
  #rebasingBranchAt(path: string): null | string {
    const headFile = RebaseHeadFiles.flatMap(name => {
      const gitPath = this.#run(['-C', path, 'rev-parse', '--git-path', name]);
      return gitPath === null ? [] : [resolve(path, gitPath.trim())];
    }).find(file => existsSync(file));
    if (headFile === undefined) {
      return null;
    }
    const headRef = readFileSync(headFile, 'utf8').trim();
    return headRef.startsWith(BranchRefPrefix) ? headRef.slice(BranchRefPrefix.length) : null;
  }

  #snapshotTreeWith(
    directory: string,
    env: Readonly<Partial<Record<string, string>>>,
  ): Result<null | string, CommandError> {
    const head = this.getHeadAt(directory);
    if (head.error !== undefined) {
      return head;
    }
    const seeded = this.#runChecked(['-C', directory, 'read-tree', head.data], { env });
    if (seeded.error !== undefined) {
      return seeded;
    }
    const added = this.#runChecked(['-C', directory, 'add', '-A'], { env });
    if (added.error !== undefined) {
      return added;
    }
    const tree = this.#runChecked(['-C', directory, 'write-tree'], { env });
    if (tree.error !== undefined) {
      return tree;
    }
    const headTree = this.#runChecked(['-C', directory, 'rev-parse', `${head.data}^{tree}`]);
    if (headTree.error !== undefined) {
      return headTree;
    }
    if (tree.data.trim() === headTree.data.trim()) {
      return { data: null };
    }
    const committed = this.#runChecked([
      '-C',
      directory,
      '-c',
      `user.name=${RescueCommitIdentity.name}`,
      '-c',
      `user.email=${RescueCommitIdentity.email}`,
      'commit-tree',
      tree.data.trim(),
      '-p',
      head.data,
      '-m',
      RescueCommitMessage,
    ]);
    if (committed.error !== undefined) {
      return committed;
    }
    return { data: committed.data.trim() };
  }
}
