import { resolve } from 'node:path';

import { GitClient } from '@tooling/github/client';
import type { Hook } from '@tooling/lib/claude-hooks';
import { denial, field, stringField } from '@tooling/lib/claude-hooks';
import {
  ConflictResolverManifest,
  ConflictResolverManifestName,
  Repository,
} from '@tooling/monorepo/model';

const Route =
  'The conflict resolver edits only the conflicted file it was handed, one of the paths the ' +
  'rebase listed in its manifest. A change any other file needs is returned in the report for ' +
  'the session running the rebase. The agent file is .claude/agents/conflict-resolver.md.';

const Unlocated = `git could not locate ${ConflictResolverManifestName}.`;

const Unlisted = 'git could not list the unmerged paths.';

const refusalOf = (target: string, reason: string): string =>
  `conflict-paths: refused a write to ${target}: ${reason} ${Route}`;

/**
 * Refuses the conflict-resolver agent's write to any path its rebase's manifest does not list or
 * that git no longer reports unmerged.
 *
 * The harness lets a call through when a hook gives no answer, so a payload the hook cannot read,
 * a manifest it cannot locate or load, or an unmerged list git cannot produce is refused rather
 * than left unanswered.
 */
export const hook: Hook = (payload, context) => {
  if (payload === null) {
    return denial('conflict-paths: refused a call whose payload could not be read.');
  }
  const input = field(payload, 'tool_input');
  const target = stringField(input, 'file_path') ?? stringField(input, 'notebook_path');
  if (target === undefined) {
    return denial('conflict-paths: refused a write that names no file.');
  }
  const repository = Repository.at(context.checkoutRoot, { cwd: context.cwd });
  const path = repository.relativeOf(resolve(context.cwd, target));
  const git = GitClient.at({ cwd: context.cwd });
  const located = ConflictResolverManifest.locate(git);
  if (located.error !== undefined) {
    return denial(refusalOf(path, Unlocated));
  }
  const manifest = repository.readConflictResolverManifest(located.data);
  if (manifest.error !== undefined) {
    return denial(refusalOf(path, manifest.error.message));
  }
  if (!manifest.data.admits(path)) {
    return denial(refusalOf(path, 'it is not a conflicted path.'));
  }
  const conflicted = git.readConflictedPaths();
  if (conflicted.error !== undefined) {
    return denial(refusalOf(path, Unlisted));
  }
  return conflicted.data.includes(path)
    ? null
    : denial(refusalOf(path, 'git no longer reports it unmerged, so the manifest is stale.'));
};
