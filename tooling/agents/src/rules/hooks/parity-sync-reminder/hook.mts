import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import { Checkout } from '@tooling/github/checkouts';
import type { Hook } from '@tooling/lib/claude-hooks';
import { field, hookStateDir, stringField } from '@tooling/lib/claude-hooks';
import { Paths } from '@tooling/monorepo/config/paths';
import type { RuleTreeKey, RuleTreeSpec } from '@tooling/monorepo/model';
import { RuleStem, RuleTreeKeys, RuleTrees } from '@tooling/monorepo/model';

import { ruleSentinelSegmentOf } from '../../reads/read-sentinels.mts';

/**
 * Defines where a changed path sits in the rule trees: the tree, and the rule's stem within it.
 */
export interface RuleMembership {
  readonly stem: string;
  readonly tree: RuleTreeKey;
}

/**
 * Defines the trees an edit is classified against: the three of the parity contract, plus the
 * index, which is the library reached through a symlink.
 *
 * An edit made at the index path lands on the library file, so it is classified as the library
 * member it really is.
 */
const ClassifiedTrees: readonly { readonly spec: RuleTreeSpec; readonly tree: RuleTreeKey }[] = [
  ...RuleTreeKeys.map(tree => ({ spec: RuleTrees[tree], tree })),
  { spec: { dir: Paths.rules.path, suffix: '.md' }, tree: 'rules' },
];

/**
 * Resolves the tree a repository-relative path belongs to and the stem inside it.
 *
 * A per-developer `.local.` file sits outside the parity contract, so it is never a member.
 *
 * @param {string} repoPath The path, relative to its checkout.
 *
 * @returns {RuleMembership | null}
 *   The membership, or `null` where the path is not a mirrored rule page: outside every tree, an
 *   `index.md` or a `README.md`, a `.local.` file, or a file without the tree's suffix.
 */
export const classify = (repoPath: string): null | RuleMembership => {
  for (const { spec, tree } of ClassifiedTrees) {
    const prefix = `${spec.dir}/`;
    if (!repoPath.startsWith(prefix)) {
      continue;
    }
    const inside = repoPath.slice(prefix.length);
    const name = posix.basename(inside);
    if (name === 'index.md' || name === 'README.md' || name.includes('.local.')) {
      return null;
    }
    if (!inside.endsWith(spec.suffix)) {
      return null;
    }
    return { stem: inside.slice(0, -spec.suffix.length), tree };
  }
  return null;
};

/**
 * Resolves the edited file to a path relative to its own checkout's root.
 *
 * The tree prefixes {@link classify} matches are checkout-relative, and the harness pins
 * `$CLAUDE_PROJECT_DIR` to the launch checkout, so a rule edited in a linked worktree under
 * `.claude/worktrees/` would otherwise arrive as `.claude/worktrees/<name>/...` and silently match
 * no tree. A relative `file_path` resolves against the payload's `cwd` first (the field the harness
 * documents as following the worktree) before the pinned variable is trusted.
 *
 * @param {string} filePath The edited path, as the payload carries it.
 * @param {string} base
 *   The directory a relative path resolves against, which the runner takes from the payload's `cwd`
 *   before it trusts the pinned variable.
 *
 * @returns {string} The checkout-relative path, `/`-separated; `..`-prefixed outside any checkout.
 */
export const checkoutRelativePath = (filePath: string, base: string): string => {
  const absolute = resolve(base, filePath);
  return (Checkout.containing(absolute) ?? Checkout.at(base)).relativePathOf(absolute);
};

/**
 * Composes the reminder for one sync group, naming the counterparts of the edited member and what
 * each one owes.
 *
 * The three faces are not symmetric, so the text is written per tree: the library is the source,
 * the mirror is generated from it, and the wiki page is reconciled against it by digest.
 */
export const reminderFor = ({ stem, tree }: RuleMembership): string => {
  const {
    paths: { library, mirror, wiki },
  } = RuleStem.of(stem);
  const generated =
    `${mirror} is generated from the library by \`yarn rules:build\` and is never edited by ` +
    `hand; an \`<!-- only: claude -->\` region stays in the library and is stripped from the ` +
    `mirror.`;
  const reconciled =
    `${wiki} carries the same substance in argued voice and pins the library body by digest, so ` +
    `a change in meaning is applied to the page in this same change and its Rule-sync marker ` +
    `updated; a purely cosmetic edit still moves the digest.`;
  switch (tree) {
    case 'instructions':
      return (
        `PARITY: ${generated} Make this change in ${library} instead, then run \`yarn ` +
        `rules:build\`. ${reconciled} \`yarn rules:check\` verifies the set.`
      );
    case 'rules':
      return (
        `PARITY: ${library} is the source of a mirrored rule. ${generated} Run it after this ` +
        `edit. ${reconciled} \`yarn rules:check\` verifies the set.`
      );
    case 'wiki':
      return (
        `PARITY: ${wiki} is the argued page of ${library}. A change to the requirement rather ` +
        `than the argument is made in the library file first, then \`yarn rules:build\` ` +
        `regenerates ${mirror}; ${generated} \`yarn rules:check\` verifies the set.`
      );
  }
};

/**
 * Reminds an edit to a mirrored rule page what the rest of its sync group owes, and answers nothing
 * for every edit that is not the session's first to that group.
 *
 * The divergence is fixed at the moment it is created, the only cheap moment; the guarantee comes
 * from `yarn rules:check` and `yarn rules:build:check`, so the hook reminds and never blocks.
 */
export const hook: Hook = (payload, context) => {
  const filePath =
    stringField(field(payload, 'tool_response'), 'filePath') ??
    stringField(field(payload, 'tool_input'), 'file_path');
  if (filePath === undefined) {
    return null;
  }
  const repoPath = checkoutRelativePath(filePath, context.cwd);
  if (repoPath.startsWith('..')) {
    return null;
  }
  const membership = classify(repoPath);
  if (membership === null) {
    return null;
  }

  const stateDir = hookStateDir('claude-parity-reminders', process.env.PARITY_REMINDER_STATE_DIR);
  const sentinel = join(stateDir, `${context.session}-${ruleSentinelSegmentOf(membership.stem)}`);
  if (existsSync(sentinel)) {
    return null;
  }
  try {
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(sentinel, '');
  } catch (error) {
    stdout.warn(
      `The parity-sync-reminder hook could not record ${membership.stem}: ${messageOf(error)}`,
    );
  }
  return { additionalContext: reminderFor(membership), hookEventName: 'PostToolUse' };
};
