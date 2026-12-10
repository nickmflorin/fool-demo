export { aheadBehind } from './branches.mts';
export type {
  BranchChangedFilesOptions,
  BranchOwnPathsOptions,
  ChangedLinesAgainstEveryOptions,
  DiffHunk,
  LineChanges,
  RawChange,
} from './changes.mts';
export {
  altersWhatExists,
  baseOf,
  branchChangedFiles,
  branchOwnPathsSince,
  changedFiles,
  changedLines,
  changedLinesAgainstEvery,
  DefaultBaseRef,
  rawChangesOf,
  workingTreeParentsOf,
} from './changes.mts';
export type {
  CommitInvocationScope,
  GitInvocationsOptions,
  GitPushForce,
  HomedGitInvocation,
  RepositoryGitInvocation,
  RepositoryGitInvocationsOptions,
} from './commands.mts';
export { BuiltinGitSubcommands, GitInvocation, ReadGitSubcommands } from './commands.mts';
export {
  entriesOf,
  hashObject,
  ignoredAmong,
  isIgnored,
  isLocalPath,
  linesPresentIn,
  localFiles,
  trackedFiles,
  trackedFilesOrNull,
  trackedRegularFiles,
  unignoredExtensionsIn,
  unignoredFilesOrNull,
} from './files.mts';
export type { BlobReader, RevisionPath } from './revisions.mts';
export {
  blobHashAt,
  createBlobReader,
  existsAt,
  fileAtRevision,
  filesAtRevisions,
  pathsAtRevision,
  resolveCommit,
} from './revisions.mts';
export type { ByteCommandOptions, CommandOptions } from './runner.mts';
export { CommandError, gh, ghOrNull, git, gitOrNull, linesOf } from './runner.mts';
export type { SnapshotTreeOptions, TreeSource } from './trees.mts';
export { entriesAt, snapshotTree, treeOf } from './trees.mts';
