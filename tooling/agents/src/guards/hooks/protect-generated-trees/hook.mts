import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { Checkout } from '@tooling/github/checkouts';
import { existsAt, resolveCommit } from '@tooling/github/git';
import type { Hook, PreToolUseOutput } from '@tooling/lib/claude-hooks';
import {
  advice,
  approvalPrompt,
  denial,
  field,
  settingOr,
  stringField,
  withoutTrailingNewlines,
} from '@tooling/lib/claude-hooks';
import { statementsOf } from '@tooling/lib/shell';
import { Paths } from '@tooling/monorepo/config/paths';
import { WorkspaceId } from '@tooling/monorepo/config/workspaces';

/**
 * Defines what may follow the tree's path for a command to reference the tree, so a bare directory
 * reference such as `rm -rf …/migrations` is caught as well as a file inside it.
 */
const TreeReferenceEnd = /^(?:\/|\s|$)/;

const referencesTree = (probe: string): boolean =>
  probe
    .split(Paths.workspaces[WorkspaceId.Api].migrations.path)
    .slice(1)
    .some(after => TreeReferenceEnd.test(after));

const Generator = "'yarn workspace api migration:generate src/migrations/<Name>'";

/**
 * Defines the default branches consulted for whether a migration has landed, in order: the ref a
 * clone sets, then the one a checkout that never set it still carries.
 *
 * A local branch is never consulted, since a stale `main` omits migrations that have landed and
 * would wave an edit through.
 */
const DefaultBranchRefs = ['origin/HEAD', 'origin/main'] as const;

/**
 * Defines the separators that make a command compound, which a denial has to explain: a permission
 * decision applies to the whole Bash call, so one flagged segment stops every other one.
 */
const CompoundSeparator = /(&&|;|\||\$\()/;

/**
 * Defines the sentence a denial of a compound command opens with.
 *
 * Left unsaid, a blocked chain has been read as the separator having failed, and the surviving
 * parts re-run as separate calls, which hit this hook again and cost a turn.
 */
const CompoundNote =
  'Blocked the WHOLE Bash call: a compound command is decided as one unit, so one flagged ' +
  'segment stops every segment and NOTHING ran. The separator and the shell are fine — do not ' +
  're-run the surviving parts as separate Bash calls, they hit this same hook. Reissue only the ' +
  'flagged mutation — through the generator or the Edit tool — and leave the rest of the chain ' +
  'as it was. ';

/**
 * Defines the token that downgrades a flagged Bash mutation to a human approval.
 *
 * The token is honored only on a command that mutates the tree, so it can never turn an allowed
 * command into a prompt.
 */
const ExemptToken = /# generated-tree-ok\s*$/;

/**
 * Defines the generator commands, which pass untouched although they write the tree.
 */
const GeneratorCommand =
  /^yarn(\s+workspace\s+\S+)?\s+(typeorm|migration:(generate|run|revert))(\s|$)/;

/**
 * Defines an output redirection operator and the space after it, which the redirected path follows.
 *
 * A redirection into the tree writes a file whatever the pipeline head does.
 */
const RedirectOperator = />>?\s*/;

const Whitespace = /\s/;

const redirectsIntoTree = (probe: string): boolean =>
  probe
    .split(RedirectOperator)
    .slice(1)
    .some(after =>
      after
        .split(Whitespace, 1)
        .some(token =>
          token.includes(Paths.workspaces[WorkspaceId.Api].migrations.withTrailingSlash),
        ),
    );

const TargetDirectoryFlag = /^(-[a-zA-Z]*t|--target-directory)$/;

const AttachedTargetDirectory = /^(-[a-zA-Z]*t|--target-directory=)/;

const EditReason =
  'services/api/src/migrations/ is the machine-written migration ledger: a migration already on ' +
  'the default branch is never edited, because boot applies the ledger transactionally and ' +
  'rewriting a landed file diverges every environment that already ran it. For a schema change, ' +
  `edit the entities and run ${Generator}. A migration that has not landed yet is editable, as ` +
  "are '*.spec.ts', 'index.ts' and 'registry.ts' (the registration files). " +
  'PROTECT_GENERATED_TREES_MODE=warn is the hatch when rewriting a landed migration is genuinely ' +
  'sanctioned.';

const BashReason =
  'This command mutates services/api/src/migrations/, the machine-written migration ledger — ' +
  `files there are produced by ${Generator} and never edited once applied. Reading the tree (ls, ` +
  'git log, git diff, the Read tool) is fine; change it only through the generator, or the Edit ' +
  "tool for the hand-written '*.spec.ts'/'index.ts'/'registry.ts'. Append '# generated-tree-ok' " +
  'if this mutation was genuinely asked for (downgrades this deny to a human approval prompt).';

const ExemptReason =
  "Explicit '# generated-tree-ok' on a command that mutates services/api/src/migrations/. " +
  'Approve only if rewriting the migration ledger is genuinely what was asked for.';

/**
 * Defines the settings one decision is made under.
 */
export interface ProtectionSettings {
  /**
   * The configured mode: `deny` blocks a mutation, and every other value lets it through with the
   * advice attached.
   */
  readonly mode: string;
  /**
   * The checkout a relative path resolves against.
   */
  readonly root: string;
}

/**
 * Reports whether a migration is missing from the default branch, which means it has been deployed
 * nowhere and carries none of the divergence the hook exists to prevent.
 *
 * A checkout where no default branch resolves cannot answer, and answers false: the hook is a
 * protection guard, and the mode variable is what covers the checkout that cannot answer.
 *
 * @param {string} root The checkout.
 * @param {string} repoPath The migration's path from the checkout root.
 */
const isUnlanded = (root: string, repoPath: string): boolean => {
  for (const ref of DefaultBranchRefs) {
    if (resolveCommit(ref, { cwd: root }) !== null) {
      return !existsAt(repoPath, { cwd: root, revision: ref });
    }
  }
  return false;
};

/**
 * Reports whether an Edit, Write or MultiEdit of a file rewrites a landed migration.
 *
 * Three carve-outs pass:
 *
 * 1. Each migration's spec and the registration barrel and registry, which are hand-written source
 *    the workspace's ESLint config lints.
 * 2. A path with no file, which has been applied nowhere.
 * 3. A migration that has not landed on the default branch, where a review's correction is the
 *    ordinary thing to ask for.
 *
 * Whether it has landed is asked of the checkout holding the file, because a session that enters a
 * worktree keeps `CLAUDE_PROJECT_DIR` naming the checkout it launched in.
 *
 * @param {string} file The payload's `file_path`.
 * @param {string} root The checkout a relative path resolves against.
 */
const isLandedMigrationEdit = (file: string, root: string): boolean => {
  if (
    !file.startsWith(Paths.workspaces[WorkspaceId.Api].migrations.withTrailingSlash) &&
    !file.includes(`/${Paths.workspaces[WorkspaceId.Api].migrations.withTrailingSlash}`)
  ) {
    return false;
  }
  if (file.endsWith('.spec.ts') || file.endsWith('/index.ts') || file.endsWith('/registry.ts')) {
    return false;
  }
  if (!existsSync(file) && !existsSync(`${root}/${file}`)) {
    return false;
  }
  const absolute = resolve(root, file);
  const checkout = Checkout.containing(absolute) ?? Checkout.at(root);
  return !isUnlanded(checkout.root, checkout.relativePathOf(absolute));
};

/**
 * Returns the destination a `cp` statement writes to.
 *
 * The destination is the last argument in the ordinary form and the target-directory value in the
 * GNU form, which comes first, so a last-argument check would read a source as the target, missing
 * a write and flagging a copy out of the tree as one. A lowercase `t` anywhere in a short flag
 * cluster is always that option, bundled (`-rt DIR`) or with the value attached (`-tDIR`); `-T` is
 * another.
 */
export const copyDestinationOf = (statement: string): string => {
  const trimmed = statement.trim();
  const words = trimmed.split(/\s+/);
  for (const [index, word] of words.entries()) {
    const next = words.at(index + 1);
    if (TargetDirectoryFlag.test(word) && next !== undefined) {
      return next;
    }
    if (AttachedTargetDirectory.test(word)) {
      return word.replace(AttachedTargetDirectory, '');
    }
  }
  return trimmed.replace(/^[\s\S]*\s/, '');
};

/**
 * Reports whether one statement, stripped of any trailing comment, mutates the tree.
 *
 * @param {string} probe The statement, with no trailing `# …` comment.
 */
export const isTreeMutation = (probe: string): boolean => {
  if (!referencesTree(probe)) {
    return false;
  }
  if (redirectsIntoTree(probe) || /^(rm|mv|touch|chmod|tee) /.test(probe)) {
    return true;
  }
  if (probe.startsWith('cp ')) {
    return copyDestinationOf(probe).includes(Paths.workspaces[WorkspaceId.Api].migrations.path);
  }
  return [
    /^git \s*(checkout|restore)(\s|$)/,
    /^sed \s*(\S+\s+)*(-i\S*|--in-place(=\S*)?)(\s|$)/,
    /^perl \s*(\S+\s+)*-[A-Za-z0-9]*i/,
  ].some(shape => shape.test(probe));
};

/**
 * Decides what the hook answers for one call, or returns null where it passes silently.
 */
export const answerForCall = (
  payload: unknown,
  { mode, root }: ProtectionSettings,
): null | PreToolUseOutput => {
  const toolInput = field(payload, 'tool_input');
  if (field(payload, 'tool_name') !== 'Bash') {
    const file = withoutTrailingNewlines(stringField(toolInput, 'file_path') ?? '');
    if (file === '' || !isLandedMigrationEdit(file, root)) {
      return null;
    }
    return mode === 'deny' ? denial(EditReason) : advice(EditReason);
  }
  const command = withoutTrailingNewlines(stringField(toolInput, 'command') ?? '');
  const isMutation = statementsOf(command)
    .map(statement => statement.trimStart())
    .some(
      statement =>
        !GeneratorCommand.test(statement) && isTreeMutation(statement.replace(/\s#.*$/, '')),
    );
  if (!isMutation) {
    return null;
  }
  if (command.split('\n').some(line => ExemptToken.test(line))) {
    return approvalPrompt(ExemptReason);
  }
  if (mode !== 'deny') {
    return advice(BashReason);
  }
  return denial(CompoundSeparator.test(command) ? `${CompoundNote}${BashReason}` : BashReason);
};

/**
 * Answers a call that would rewrite a landed migration, and lets any other call, or any call under
 * the `off` mode, through silently.
 *
 * The TypeORM migration ledger is the one protected tree, because boot applies it under
 * `migrationsTransactionMode: all` and a rewritten landed migration diverges every environment that
 * already ran it. The generated trees left alone each have a reason of their own:
 *
 * 1. The `.react-router/` and `.intlayer/` typegen, which is gitignored and regenerated on every
 *    run.
 * 2. `context-budget.ledger.yaml`, whose own check rewrites and compares it on every run, so a hand
 *    edit there is reported and reverted rather than surviving as a silent divergence.
 */
export const hook: Hook = (payload, context) => {
  const mode = settingOr(context.mode, 'deny');
  return mode === 'off' ? null : answerForCall(payload, { mode, root: context.cwd });
};
