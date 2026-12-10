import { existsSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';

import type { ShellRun } from '@tooling/lib/shell';
import {
  commandNameOf,
  roughTokensOf,
  ShellCommand,
  shellTokensOf,
  TokenKind,
} from '@tooling/lib/shell';
import { Lazy } from '@tooling/monorepo/model/base';

import { Checkout } from '../checkouts/checkout.mts';

import { gitOrNull } from './runner.mts';

const ValuedGitOptions = new Set([
  '--config-env',
  '--git-dir',
  '--namespace',
  '--work-tree',
  '-C',
  '-c',
]);

const DirectoryOption = '-C';

const WorkTreeOption = '--work-tree';

const GitDirectoryOption = '--git-dir';

const GitDirectoryName = '.git';

const GitCommandName = 'git';

const CheckoutOptions = [GitDirectoryOption, WorkTreeOption] as const;

const CheckoutVariables = ['GIT_DIR', 'GIT_WORK_TREE'] as const;

export const ReadGitSubcommands: ReadonlySet<string> = new Set([
  'blame',
  'cat-file',
  'describe',
  'diff',
  'diff-tree',
  'grep',
  'log',
  'ls-files',
  'ls-tree',
  'merge-base',
  'name-rev',
  'rev-list',
  'rev-parse',
  'shortlog',
  'show',
  'show-ref',
  'status',
]);

/**
 * Defines the subcommands git provides itself, as opposed to an alias a configuration defines.
 */
export const BuiltinGitSubcommands: ReadonlySet<string> = new Set([
  ...ReadGitSubcommands,
  'add',
  'am',
  'apply',
  'bisect',
  'branch',
  'checkout',
  'cherry-pick',
  'clean',
  'clone',
  'commit',
  'config',
  'fetch',
  'gc',
  'init',
  'merge',
  'mv',
  'notes',
  'pull',
  'push',
  'rebase',
  'reflog',
  'remote',
  'reset',
  'restore',
  'revert',
  'rm',
  'stash',
  'submodule',
  'switch',
  'tag',
  'worktree',
]);

const PathspecFromFileFlag = '--pathspec-from-file';

const PathRestoreFlags = new Set([
  '--',
  '-p',
  '--patch',
  '--ours',
  '--theirs',
  PathspecFromFileFlag,
]);

const PreviousBranchPattern = /^@\{-\d+\}$/;

const PreviousBranchShorthand = '-';

const PreviousBranchRef = '@{-1}';

const CreationShortFlags = new Set(['B', 'C', 'b', 'c']);

/**
 * Defines the short options of `switch` and `checkout` that take an optional, attached value.
 *
 * Git's `-t` is `--track[=(direct|inherit)]`, and git reads any text attached to a short option
 * that takes an optional value as that value, so a cluster such as `-t` with `direct` attached
 * holds no creation flag after its `t`.
 */
const AttachedValueShortFlags = new Set(['t']);

const ForceCreationShortFlags = new Set(['B', 'C']);

const CreationLongFlags = new Set(['--create', '--force-create', '--orphan']);

const ForceCreationLongFlag = '--force-create';

const ShortOptionPattern = /^-[^-]/;

const LandingSubcommands = new Set(['am', 'cherry-pick', 'commit', 'merge', 'revert']);

const NonLandingFlags = new Set(['--abort', '--quit']);

const RebaseNonLandingFlags = new Set([
  '--abort',
  '--continue',
  '--edit-todo',
  '--keep-base',
  '--quit',
  '--show-current-patch',
  '--skip',
]);

const PullOptionsTakingValue = new Set([
  '-X',
  '-j',
  '-o',
  '-s',
  '--deepen',
  '--depth',
  '--jobs',
  '--negotiation-tip',
  '--server-option',
  '--shallow-exclude',
  '--shallow-since',
  '--strategy',
  '--strategy-option',
  '--upload-pack',
]);

const RebaseOntoOption = '--onto';

const RebaseOptionsTakingValue = new Set([
  '-X',
  '-s',
  '-x',
  RebaseOntoOption,
  '--exec',
  '--strategy',
  '--strategy-option',
]);

const ResetModeFlags = new Set(['--hard', '--keep', '--merge', '--soft']);

const ResetOptionsTakingValue = new Set([PathspecFromFileFlag]);

const CurrentLineRefs = new Set(['@', '@{u}', '@{upstream}', 'HEAD']);

const UpstreamSuffixes = ['@{u}', '@{upstream}'] as const;

const RemoteTrackingRefPattern = /^refs\/remotes\//;

const RefGlob = '*';

const WholeRemoteFlags = new Set(['--all', '--mirror']);

/**
 * Defines the flags under which a push naming no refspec updates no branch.
 *
 * Git's `--tags` pushes the tags in place of the branch a bare push sends. The `--follow-tags` flag
 * is left out, because git sends its tags beside the branch.
 */
const BranchlessPushFlags = new Set(['--tags']);

/**
 * Defines the push flags under which the push updates nothing on the remote, so even a push naming
 * refspecs writes no branch.
 */
const NonUpdatingPushFlags = new Set(['--dry-run', '-n']);

const DeletingPushFlags = new Set(['--delete', '-d']);

const DeletingRefspecPattern = /^\+?:./;

const PushDefaultKey = 'push.default';

const CurrentPushDefault = 'current';

const MatchingPushDefault = 'matching';

const PushOptionsTakingValue = new Set([
  '-o',
  '--exec',
  '--push-option',
  '--receive-pack',
  '--repo',
]);

const ForcePrefixPattern = /^\+/;

const ForceLongFlag = '--force';

const ForceShortFlagPattern = /^-[A-Za-z]*f[A-Za-z]*$/;

const ForceWithLeasePattern = /^--force-with-lease(?:=(?<expectation>.*))?$/;

const PinnedLeaseExpectationPattern = /^[^:]+:.+$/;

const ForceIfIncludesFlag = '--force-if-includes';

const HeadRef = 'HEAD';

const HeadRefs = new Set(['@', HeadRef]);

const BranchRefPrefix = 'refs/heads/';

const BranchRefPrefixPattern = /^(?:refs\/)?heads\//;

const RefsPrefix = 'refs/';

const UpdateRefOptionsTakingValue = new Set(['-m']);

const UpdateRefStdinFlag = '--stdin';

const BranchDeleteFlags = new Set(['-D', '-d', '--delete']);

const BranchMoveFlags = new Set(['-C', '-M', '-c', '-m', '--copy', '--move']);

const BranchForceFlags = new Set(['-f', '--force']);

const BranchOptionsTakingValue = new Set([
  '-u',
  '--contains',
  '--format',
  '--merged',
  '--no-contains',
  '--no-merged',
  '--points-at',
  '--set-upstream-to',
  '--sort',
]);

const EndOfOptions = '--';

const TrackFlags = new Set(['-t', '--track']);

const RemoteNamePattern = /^[^/]+\//;

const CheckoutBranchRefPrefixes = [BranchRefPrefix, 'refs/remotes/origin/'] as const;

const ShortOptionCluster = /^-[A-Za-z]+$/;

/**
 * Defines the long form of each short commit flag that changes which files a commit carries.
 *
 * Git lets these flags share a cluster with other short options, as `-a` does in `-am`, so each is
 * read out of its cluster and compared by its long form.
 */
const ShortFlagLongForms: Readonly<Partial<Record<string, string>>> = {
  a: '--all',
  i: '--include',
};

/**
 * Defines the short commit options that take a value, where a scan of a short-flag cluster stops.
 *
 * Git reads the rest of a cluster after such an option as its value, so `-am` carries `-a` while in
 * `-ma` the `a` is the message.
 */
const ValuedShortCommitOptions = new Set(['C', 'F', 'c', 'm', 't']);

/**
 * Defines the long commit options that take the next argument as their value.
 *
 * Git reads `--message fix` as the message `fix`, so the value is skipped rather than read as a
 * pathspec naming a file the commit does not carry.
 */
const ValuedLongCommitOptions = new Set([
  '--author',
  '--cleanup',
  '--date',
  '--file',
  '--fixup',
  '--message',
  PathspecFromFileFlag,
  '--reedit-message',
  '--reuse-message',
  '--squash',
  '--template',
  '--trailer',
]);

/**
 * Defines the directory a command starts in, from which {@link GitInvocation.allIn} places each
 * call.
 */
export interface GitInvocationsOptions {
  readonly cwd: string;
}

/**
 * Defines what {@link GitInvocation.pushesTo} and {@link GitInvocation.pushedBranches} judge a push
 * against beyond the call itself.
 */
export interface GitPushTargetOptions {
  /**
   * The branch an earlier switch in the same command left the checkout on, null where that switch
   * left no branch that can be named, or undefined where no earlier switch moved the checkout.
   */
  readonly switchedTo?: null | string | undefined;
}

/**
 * Defines what {@link GitInvocation.pushedBranchesAmong} judges a push against beyond the call
 * itself: the branches that may be among those the push updates.
 */
export interface GitPushCandidatesOptions extends GitPushTargetOptions {
  readonly candidates: Iterable<string>;
}

/**
 * Defines how a `git push` call forces its update, as {@link GitInvocation.pushForce} reads it.
 */
export interface GitPushForce {
  /**
   * Whether the `--force-if-includes` flag is given together with a `--force-with-lease` option,
   * the only form in which it counts.
   */
  readonly hasForceIfIncludes: boolean;
  /**
   * Whether a `--force-with-lease` option names the sha it expects after the branch, as in
   * `--force-with-lease=<branch>:<sha>`, where a bare lease is not pinned.
   */
  readonly hasPinnedLease: boolean;
  /**
   * Whether the push forces its update: with `--force` or a short flag cluster holding `f`, with
   * any `--force-with-lease`, bare or pinned, or with a refspec opening on `+`.
   */
  readonly isForced: boolean;
}

/**
 * Defines the directory a command starts in, and the checkout whose repository
 * {@link GitInvocation.allInRepositoryOf} keeps calls from.
 */
export interface RepositoryGitInvocationsOptions extends GitInvocationsOptions {
  readonly home: Checkout;
}

/**
 * Defines a git call whose {@link GitInvocation.checkout} is known.
 */
export type HomedGitInvocation = GitInvocation & { readonly checkout: Checkout };

/**
 * Defines a git call in the home repository, with the branch an earlier switch in the same command
 * left its checkout on, as {@link GitPushTargetOptions} reads it.
 */
export interface RepositoryGitInvocation {
  readonly invocation: HomedGitInvocation;
  readonly switchedTo: GitPushTargetOptions['switchedTo'];
}

interface BranchScope {
  readonly branch: string;
}

interface LineScope extends BranchScope {
  readonly current: null | string;
}

interface CreationFlag {
  readonly force: boolean;
  readonly value: string | undefined;
}

interface BranchCreation {
  readonly force: boolean;
  readonly name: null | string;
  readonly start: string | undefined;
}

interface GitOptionValue {
  readonly name: string;
  readonly value: string;
}

interface SubcommandPosition {
  readonly index: number;
  readonly name: string;
}

type GitCallPlacement = Pick<ShellRun, 'directory' | 'placed'>;

/**
 * Defines which files one commit invocation carries, as its options select them.
 *
 * The scope covers the options of a single `git commit` call and is unrelated to the
 * {@link StagedCommit} that `@tooling/github/outgoing` exports.
 */
export interface CommitInvocationScope {
  /**
   * Whether the tracked modified files are added: `-a` adds them, and `--pathspec-from-file` counts
   * as though it did, since nothing opens the file of pathspecs it names.
   */
  readonly all: boolean;
  /**
   * The checkout the commit runs in, with any `git -C` applied.
   */
  readonly directory: string;
  /**
   * Whether `-i` is given, which keeps the staged files beside the named ones.
   */
  readonly include: boolean;
  /**
   * The arguments that are neither an option nor its value, and every argument after `--`.
   */
  readonly pathspecs: readonly string[];
}

const clusterFlagsOf = (arg: string): string[] => {
  const letters = [...arg.slice(1)];
  const valued = letters.findIndex(letter => ValuedShortCommitOptions.has(letter));
  return (valued === -1 ? letters : letters.slice(0, valued)).flatMap(
    letter => ShortFlagLongForms[letter] ?? [],
  );
};

const flagsOf = (options: readonly string[]): Set<string> =>
  new Set(options.flatMap(arg => (ShortOptionCluster.test(arg) ? clusterFlagsOf(arg) : [arg])));

const consumesNextArg = (option: string): boolean =>
  ValuedLongCommitOptions.has(option) ||
  (ShortOptionCluster.test(option) &&
    [...option.slice(1)].findIndex(letter => ValuedShortCommitOptions.has(letter)) ===
      option.length - 2);

const isGitRun = (run: ShellRun): boolean => {
  const head = run.words.at(0);
  return head !== undefined && commandNameOf(head) === GitCommandName;
};

const subcommandOf = (words: readonly string[]): null | SubcommandPosition => {
  let index = 1;
  let word = words.at(index);
  while (word?.startsWith('-') === true) {
    index += ValuedGitOptions.has(word) ? 2 : 1;
    word = words.at(index);
  }
  return word === undefined ? null : { index, name: word };
};

const valuedOptionsOf = (options: readonly string[]): GitOptionValue[] => {
  const valued: GitOptionValue[] = [];
  let pending: null | string = null;
  for (const option of options) {
    const separator = option.indexOf('=');
    if (pending !== null) {
      valued.push({ name: pending, value: option });
      pending = null;
    } else if (ValuedGitOptions.has(option)) {
      pending = option;
    } else if (option.startsWith('--') && separator !== -1) {
      valued.push({ name: option.slice(0, separator), value: option.slice(separator + 1) });
    }
  }
  return valued;
};

const placementAfter = (run: ShellRun, options: readonly string[]): GitCallPlacement => {
  const valued = valuedOptionsOf(options);

  const lastOptionOf = (name: string): GitOptionValue | undefined =>
    valued.filter(option => option.name === name).at(-1);

  const start = valued
    .filter(option => option.name === DirectoryOption)
    .reduce<GitCallPlacement>((placement, option) => run.moved(placement, option.value), {
      directory: run.directory,
      placed: run.placed,
    });
  const workTree = lastOptionOf(WorkTreeOption);
  if (workTree !== undefined) {
    return run.moved(start, workTree.value);
  }
  const gitDirectory = lastOptionOf(GitDirectoryOption);
  if (gitDirectory === undefined) {
    return start;
  }
  const repository = run.moved(start, gitDirectory.value);
  return basename(repository.directory) === GitDirectoryName
    ? { directory: dirname(repository.directory), placed: repository.placed }
    : { directory: repository.directory, placed: false };
};

const wordsOf = (text: string): string[] =>
  (shellTokensOf(text) ?? roughTokensOf(text))
    .filter(token => token.kind === TokenKind.Word)
    .map(token => token.text);

const positionalsOf = (
  operands: readonly string[],
  optionsTakingValue: ReadonlySet<string>,
): string[] => {
  const end = operands.indexOf(EndOfOptions);
  const options = end === -1 ? operands : operands.slice(0, end);
  const valuePositions = new Set(
    options.flatMap((option, position) => (optionsTakingValue.has(option) ? [position + 1] : [])),
  );
  return [
    ...options.filter(
      (operand, position) => !operand.startsWith('-') && !valuePositions.has(position),
    ),
    ...(end === -1 ? [] : operands.slice(end + 1)),
  ];
};

const namesRef = (ref: null | string | undefined, { branch }: BranchScope): boolean =>
  ref === branch || ref === `${BranchRefPrefix}${branch}`;

/**
 * Reads the branch name an upstream such as `origin/feature` tracks, taking everything before the
 * first `/` as the remote.
 *
 * A remote whose own name contains `/` reads wrongly, because the output of `rev-parse
 * --abbrev-ref` cannot tell such a remote apart from a branch containing `/`.
 */
const upstreamBranchOf = (upstream: string): string => {
  const separator = upstream.indexOf('/');
  return separator > 0 ? upstream.slice(separator + 1) : upstream;
};

const isUpstreamOf = (upstream: string, { branch }: BranchScope): boolean =>
  upstream === branch || upstreamBranchOf(upstream) === branch;

const isOnLineOf = (ref: string, scope: LineScope): boolean =>
  CurrentLineRefs.has(ref)
    ? scope.current === scope.branch
    : namesRef(ref, scope) ||
      isUpstreamOf(ref.replace(RemoteTrackingRefPattern, ''), scope) ||
      UpstreamSuffixes.some(suffix => ref === `${scope.branch}${suffix}`);

const coversRef = (destination: null | string, scope: BranchScope): boolean => {
  if (!destination?.includes(RefGlob)) {
    return namesRef(destination, scope);
  }
  const prefix = destination.slice(0, destination.indexOf(RefGlob));
  return prefix === '' || `${BranchRefPrefix}${scope.branch}`.startsWith(prefix);
};

const pushedBranchOf = (destination: null | string): null | string => {
  const branch = destination?.replace(BranchRefPrefixPattern, '') ?? '';
  return branch === '' || branch.includes(RefGlob) || branch.startsWith(RefsPrefix) ? null : branch;
};

const optionsBeforeEnd = (operands: readonly string[]): readonly string[] => {
  const end = operands.indexOf(EndOfOptions);
  return end === -1 ? operands : operands.slice(0, end);
};

const lastValueOf = (operands: readonly string[], option: string): string | undefined =>
  operands
    .flatMap((operand, position) => {
      if (operand === option) {
        return operands.slice(position + 1, position + 2);
      }
      return operand.startsWith(`${option}=`) ? [operand.slice(option.length + 1)] : [];
    })
    .at(-1);

const creationFlagOf = (operand: string): CreationFlag | null => {
  if (ShortOptionPattern.test(operand)) {
    const position = operand
      .split('')
      .findIndex(
        (character, index) =>
          index > 0 &&
          (CreationShortFlags.has(character) || AttachedValueShortFlags.has(character)),
      );
    if (position === -1 || AttachedValueShortFlags.has(operand.charAt(position))) {
      return null;
    }
    const value = operand.slice(position + 1);
    return {
      force: ForceCreationShortFlags.has(operand.charAt(position)),
      value: value === '' ? undefined : value,
    };
  }
  const separator = operand.indexOf('=');
  const name = separator === -1 ? operand : operand.slice(0, separator);
  return CreationLongFlags.has(name)
    ? {
        force: name === ForceCreationLongFlag,
        value: separator === -1 ? undefined : operand.slice(separator + 1),
      }
    : null;
};

const branchCreationOf = (operands: readonly string[]): BranchCreation | null => {
  const options = optionsBeforeEnd(operands);
  for (const [position, operand] of options.entries()) {
    const flag = creationFlagOf(operand);
    if (flag !== null) {
      return {
        force: flag.force,
        name: flag.value ?? options.at(position + 1) ?? null,
        start: options
          .slice(flag.value === undefined ? position + 2 : position + 1)
          .find(option => !option.startsWith('-')),
      };
    }
  }
  return null;
};

const isHomedIn = (invocation: GitInvocation, home: Checkout): invocation is HomedGitInvocation =>
  invocation.checkout?.isSameRepositoryAs(home) === true;

/**
 * Models one git call a shell command runs, read through the shell model so that every git hook
 * sees the same calls.
 */
export class GitInvocation {
  /**
   * The `NAME=value` assignments the call runs under, those an earlier statement of the command
   * exported included.
   */
  public get assignments(): readonly string[] {
    return this.#run.assignments;
  }

  /**
   * The checkout containing the call's directory, or null where the directory lies in none or is
   * unknown, so a caller skips the call rather than judge it in the wrong checkout.
   */
  public get checkout(): Checkout | null {
    return this.#checkout.value;
  }

  /**
   * The {@link CommitInvocationScope} of a `git commit` call, which selects the files it carries.
   *
   * Every operand that is neither an option nor an option's value is a pathspec, not only those
   * after `--`: `git commit -m <message> <path>` is the common form, and git commits the named path
   * even where it is unstaged.
   */
  public get commitScope(): CommitInvocationScope {
    const options: string[] = [];
    const pathspecs: string[] = [];
    let valuePending = false;
    for (const [index, arg] of this.operands.entries()) {
      if (valuePending) {
        valuePending = false;
      } else if (arg === EndOfOptions) {
        pathspecs.push(...this.operands.slice(index + 1));
        break;
      } else if (arg.length > 1 && arg.startsWith('-')) {
        options.push(arg);
        valuePending = consumesNextArg(arg);
      } else {
        pathspecs.push(arg);
      }
    }
    const flags = flagsOf(options);
    const readsPathspecFile = options.some(
      option => option === PathspecFromFileFlag || option.startsWith(`${PathspecFromFileFlag}=`),
    );
    return {
      all: flags.has('--all') || readsPathspecFile,
      directory: this.directory,
      include: flags.has('--include'),
      pathspecs,
    };
  }

  /**
   * The directory the call acts in, after every earlier `cd` and the call's own `-C`, `--work-tree`
   * and `--git-dir` options, or a placeholder path where {@link GitInvocation.placed} reports that
   * directory unknown.
   */
  public get directory(): string {
    return this.#placement.value.directory;
  }

  /**
   * The options between `git` and its subcommand.
   */
  public get globalOptions(): readonly string[] {
    return this.#words.slice(1, this.#subcommandIndex);
  }

  /**
   * A phrase naming what hides the checkout the call acts on, or null where nothing does.
   *
   * An earlier `cd`, a `GIT_DIR` or `GIT_WORK_TREE` assignment, or `--git-dir` or `--work-tree`
   * hides the call, and a caller skips a hidden call rather than check the wrong checkout's files.
   * A call whose directory is unknown, as in `git -C "$X" commit` with `X` never assigned, is
   * hidden too, so the caller skips it rather than run git in a directory that does not exist.
   */
  public get hiddenBy(): null | string {
    if (this.#run.directoryChangedBy !== null) {
      return `after \`${this.#run.directoryChangedBy}\``;
    }
    if (!this.placed) {
      return 'in a directory the command does not name';
    }
    const variable = CheckoutVariables.find(name =>
      this.#run.assignments.some(word => word.startsWith(`${name}=`)),
    );
    if (variable !== undefined) {
      return `with a \`${variable}\` assignment`;
    }
    const option = CheckoutOptions.find(name =>
      this.globalOptions.some(candidate => candidate === name || candidate.startsWith(`${name}=`)),
    );
    return option === undefined ? null : `with \`git ${option}\``;
  }

  /**
   * Whether the call puts a commit on whichever branch is checked out when it runs.
   *
   * A merge, cherry-pick, revert or patch series given `--abort` or `--quit` ends without
   * committing, so a call carrying either lands nothing.
   */
  public get landsOnCurrentBranch(): boolean {
    return (
      LandingSubcommands.has(this.subcommand) &&
      !this.operands.some(operand => NonLandingFlags.has(operand))
    );
  }

  /**
   * The words after the subcommand.
   */
  public get operands(): readonly string[] {
    return this.#words.slice(this.#subcommandIndex + 1);
  }

  /**
   * Whether the call's directory is known from the command, rather than reached through an operand
   * that cannot be expanded or a `--git-dir` naming no `.git` directory.
   */
  public get placed(): boolean {
    return this.#placement.value.placed;
  }

  /**
   * How a `git push` call forces its update, or null where the call is no push.
   */
  public get pushForce(): GitPushForce | null {
    if (this.subcommand !== 'push') {
      return null;
    }
    const options = optionsBeforeEnd(this.operands);
    const leases = options.flatMap(option => {
      const lease = ForceWithLeasePattern.exec(option);
      return lease === null ? [] : [lease.groups?.expectation];
    });
    return {
      hasForceIfIncludes: leases.length > 0 && options.includes(ForceIfIncludesFlag),
      hasPinnedLease: leases.some(
        expectation => expectation !== undefined && PinnedLeaseExpectationPattern.test(expectation),
      ),
      isForced:
        leases.length > 0 ||
        options.some(option => option === ForceLongFlag || ForceShortFlagPattern.test(option)) ||
        this.#pushRefspecs().some(refspec => refspec.startsWith('+')),
    };
  }

  /**
   * The subcommand as the command names it, before any alias is expanded.
   */
  public get subcommand(): string {
    return this.#subcommandName;
  }

  /**
   * Whether a `git checkout` or `git switch` call moves the checkout to another branch, rather than
   * restoring paths in place.
   *
   * The call is read as git reads its operands:
   *
   * 1. **An operand naming a branch**: a switch, even where it also names an existing path.
   * 2. **An operand naming a path and no branch**: a restore, the path a tracked file deleted from
   *    the working tree included.
   * 3. **Two positional operands to `checkout`**: a restore of the second from the first.
   * 4. **A branch creation flag**: a switch, `--orphan` included, so a `checkout --orphan` call is
   *    a switch although its new branch and start point are two positional operands.
   */
  public get switchesBranch(): boolean {
    return this.switchTarget !== undefined;
  }

  /**
   * The branch a `git checkout` or `git switch` call leaves the checkout on, null where it leaves a
   * detached HEAD or a branch that cannot be named, or undefined where the call switches no branch.
   *
   * The target follows git's own reading of the call:
   *
   * 1. **`--track <remote>/<name>`**: creates the local `<name>`
   * 2. **A bare `<remote>/<name>`**: detaches HEAD
   * 3. **A name found only as `origin/<name>`**: becomes a new local branch
   * 4. **`-` or `@{-N}`**: resolves to the branch git names for it
   * 5. **`--pathspec-from-file=<file>`**: in the attached form git documents, makes the call a path
   *    restore rather than a switch
   *
   * A creation flag is read as git's short-option parser reads a cluster, left to right: the first
   * option that takes a value takes the rest of the cluster, or else the next word, so `-qC main`
   * is `-q -C main`, and `-b` with the name attached reads as `-b` followed by that name. The flags
   * `--create` and `--force-create` are `switch`'s long forms of `-c` and `-C`.
   */
  public get switchTarget(): null | string | undefined {
    return this.#switchTarget.value;
  }

  readonly #checkout = new Lazy(() => (this.placed ? Checkout.containing(this.directory) : null));
  readonly #run: ShellRun;
  readonly #placement = new Lazy(() => placementAfter(this.#run, this.globalOptions));
  readonly #subcommandIndex: number;
  readonly #subcommandName: string;
  readonly #switchTarget = new Lazy(() => this.#switchTargetOf());
  readonly #words: readonly string[];

  private constructor(run: ShellRun, words: readonly string[], subcommand: SubcommandPosition) {
    this.#run = run;
    this.#words = words;
    this.#subcommandIndex = subcommand.index;
    this.#subcommandName = subcommand.name;
  }

  /**
   * Reads every git call a shell command runs, through wrappers, `sh -c`, `eval` and command
   * substitutions, with the variables the command assigns expanded and each `cd`, `cd -`, `-C`,
   * `--work-tree` and `--git-dir` applied.
   *
   * A call whose directory the command reaches only through an operand that cannot be expanded,
   * such as a variable it never assigns, is returned with {@link GitInvocation.placed} false and no
   * {@link GitInvocation.checkout}.
   *
   * A call is recognized by the first word of a run alone, so a wrapper is seen through only where
   * the shell model unwraps it, because finding `git` anywhere among a run's words would read
   * `echo git commit` as a commit.
   */
  public static allIn(command: string, { cwd }: GitInvocationsOptions): GitInvocation[] {
    return ShellCommand.parse(command)
      .runs({ cwd })
      .flatMap(run => {
        const subcommand = isGitRun(run) ? subcommandOf(run.words) : null;
        return subcommand === null ? [] : [new GitInvocation(run, run.words, subcommand)];
      });
  }

  /**
   * Reads every git call a shell command runs in the home checkout's repository, each with its
   * alias expanded and paired with the branch an earlier switch in the same checkout left.
   *
   * Git runs a later call in one command on whatever branch an earlier switch in that checkout
   * left, rather than on the branch the checkout was on when the command started.
   */
  public static allInRepositoryOf(
    command: string,
    { cwd, home }: RepositoryGitInvocationsOptions,
  ): RepositoryGitInvocation[] {
    const switchedByRoot = new Map<string, null | string>();
    return GitInvocation.allIn(command, { cwd }).flatMap(parsed => {
      const invocation = parsed.expanded() ?? parsed;
      if (!isHomedIn(invocation, home)) {
        return [];
      }
      const switchedTo = switchedByRoot.get(invocation.checkout.root);
      if (invocation.switchTarget !== undefined) {
        switchedByRoot.set(invocation.checkout.root, invocation.switchTarget);
      }
      return [{ invocation, switchedTo }];
    });
  }

  /**
   * Lists the branches the pushes a shell command runs update on the remote, each named once, where
   * a dry run and a push that deletes a branch update none.
   */
  public static updatedBranchesIn(command: string, { cwd }: GitInvocationsOptions): string[] {
    return [
      ...new Set(
        GitInvocation.allIn(command, { cwd }).flatMap(invocation =>
          invocation.#deletesBranches() ? [] : invocation.pushedBranches(),
        ),
      ),
    ];
  }

  /**
   * Resolves the call's alias, read in the call's own directory, to the builtin subcommand it runs,
   * or returns null where no builtin is reached.
   *
   * A shell alias (one opening on `!`) yields null, because git hands it to the shell and it can
   * run anything.
   */
  public expanded(): GitInvocation | null {
    return this.#expandedAfter(new Set());
  }

  /**
   * Reports whether the call, run with the named branch checked out, brings other work onto that
   * branch.
   *
   * The three forms that can move the branch onto other work are read as git runs them:
   *
   * 1. **A pull**: lands where a refspec it names takes its source from another branch
   * 2. **A rebase**: lands where its base is off the branch's own line, which holds the branch's
   *    upstream, since git's `@{u}` and `<remote>/<branch>` spellings name it and rebasing onto it
   *    brings no other work
   * 3. **A reset**: lands only with a mode flag such as `--hard` and a target off that line, so a
   *    reset that removes paths from the index is never read as a landing
   *
   * Every other subcommand lands as {@link GitInvocation.landsOnCurrentBranch} says.
   */
  public landsOn(branch: string): boolean {
    const scope = { branch, current: branch };
    switch (this.subcommand) {
      case 'pull':
        return this.#pullsOtherWorkOnto(scope);
      case 'rebase':
        return this.#rebasesOntoOtherWork(scope);
      case 'reset':
        return this.#resetsOntoOtherWork(scope);
      default:
        return this.landsOnCurrentBranch;
    }
  }

  /**
   * Reports whether the call moves the ref of the named branch.
   *
   * The refs each form moves follow git's own reading of its operands:
   *
   * 1. **A forced branch**: `git branch -f <name> [<start>]` moves `<name>`
   * 2. **A rename or copy**: `-m` or `-c` moves both names given, or the new name and the current
   *    branch where only one is given
   * 3. **A deletion**: `-d` moves every name given
   * 4. **A ref update**: `git update-ref` moves its first positional, `HEAD` or `@` there moving
   *    whichever branch the checkout is on, and with `--stdin` it counts as moving every ref, since
   *    the refs arrive on standard input
   * 5. **A forced creation**: `git checkout -B` or `git switch -C` (`--force-create`) moves
   *    `<name>`, unless its start point is already on the branch's own line
   *
   * Every other form, and every other subcommand, moves no ref.
   */
  public movesRef(branch: string): boolean {
    if (this.subcommand === 'checkout' || this.subcommand === 'switch') {
      const creation = branchCreationOf(this.operands);
      return (
        creation?.force === true &&
        namesRef(creation.name, { branch }) &&
        !isOnLineOf(creation.start ?? HeadRef, { branch, current: this.checkout?.branch ?? null })
      );
    }
    if (this.subcommand === 'update-ref') {
      const ref = positionalsOf(this.operands, UpdateRefOptionsTakingValue).at(0);
      return (
        this.operands.includes(UpdateRefStdinFlag) ||
        (ref !== undefined && HeadRefs.has(ref)
          ? this.checkout?.branch === branch
          : namesRef(ref, { branch }))
      );
    }
    return (
      this.subcommand === 'branch' && this.#branchRefsMoved().some(ref => namesRef(ref, { branch }))
    );
  }

  /**
   * Lists the branches a `git push` would update on the remote, or none where the call is no push,
   * pushes the whole remote with `--all` or `--mirror`, is a dry run with `--dry-run` or `-n`, or
   * names no branch, as a bare push with `--tags` does.
   *
   * A destination that holds `*` or names a ref outside `refs/heads/` names no branch.
   *
   * A bare push under `push.default=current` resolves to the current branch, because that setting
   * writes the remote branch of the current branch's name and ignores the upstream.
   */
  public pushedBranches({ switchedTo }: GitPushTargetOptions = {}): readonly string[] {
    if (
      this.subcommand !== 'push' ||
      this.#pushesWholeRemote() ||
      this.operands.some(operand => NonUpdatingPushFlags.has(operand))
    ) {
      return [];
    }
    const refspecs = this.#pushRefspecs();
    if (refspecs.length > 0) {
      return [
        ...new Set(
          refspecs.flatMap(
            refspec => pushedBranchOf(this.#destinationOf(refspec, { switchedTo })) ?? [],
          ),
        ),
      ];
    }
    if (this.operands.some(operand => BranchlessPushFlags.has(operand))) {
      return [];
    }
    const target = this.#pushesCurrentByDefault()
      ? this.#headBranch({ switchedTo })
      : this.#barePushTarget({ switchedTo });
    return target === null ? [] : [target];
  }

  /**
   * Lists the branches a `git push` would update on the remote, and each candidate the push covers.
   *
   * The push names each candidate it covers because {@link GitInvocation.pushedBranches} cannot
   * name the many branches a push updates with `--all`, `--mirror`, a glob destination such as
   * `refs/heads/*`, or a bare push under `push.default=matching`. A call that is no push, or a dry
   * run, names none.
   */
  public pushedBranchesAmong({ candidates, switchedTo }: GitPushCandidatesOptions): string[] {
    if (
      this.subcommand !== 'push' ||
      this.operands.some(operand => NonUpdatingPushFlags.has(operand))
    ) {
      return [];
    }
    const pushesAll = this.#pushesMatchingByDefault() || this.#pushesWholeRemote();
    const namesGlob = this.#pushRefspecs().some(refspec => refspec.includes('*'));
    const covered =
      pushesAll || namesGlob
        ? [...candidates].filter(candidate => pushesAll || this.pushesTo(candidate, { switchedTo }))
        : [];
    return [...new Set([...this.pushedBranches({ switchedTo }), ...covered])];
  }

  /**
   * Reports whether a `git push` would update the named branch on the remote.
   *
   * Where the call names refspecs, their destinations decide, and `HEAD` there means the branch an
   * earlier switch in the same command left the checkout on, or the branch the checkout is on where
   * no switch came first. A bare `@` means the same, because git reads it as `HEAD`.
   *
   * A destination holding `*` is a glob over every ref sharing its prefix, as `refs/heads/*` is, so
   * it updates the branch wherever the branch's ref carries that prefix.
   *
   * A push naming no refspec is judged by the branch an earlier switch in the same command left,
   * because git sends the current branch to the upstream branch of the same name. With no earlier
   * switch, the branch git's configured push target or upstream names decides, and with no
   * upstream, the branch the checkout is on.
   */
  public pushesTo(branch: string, { switchedTo }: GitPushTargetOptions = {}): boolean {
    if (this.subcommand !== 'push') {
      return false;
    }
    if (this.#pushesWholeRemote()) {
      return true;
    }
    const refspecs = this.#pushRefspecs();
    if (refspecs.length > 0) {
      return refspecs.some(refspec =>
        coversRef(this.#destinationOf(refspec, { switchedTo }), { branch }),
      );
    }
    return namesRef(this.#barePushTarget({ switchedTo }), { branch });
  }

  #aliasExpansion(): GitInvocation | null {
    const alias = gitOrNull(['config', '--get', `alias.${this.subcommand}`], {
      cwd: this.directory,
    });
    if (alias === null || alias.trimStart().startsWith('!')) {
      return null;
    }
    const expansion = wordsOf(alias);
    const name = expansion.at(0);
    if (name === undefined) {
      return null;
    }
    return new GitInvocation(
      this.#run,
      [...this.#words.slice(0, this.#subcommandIndex), ...expansion, ...this.operands],
      { index: this.#subcommandIndex, name },
    );
  }

  /**
   * Resolves the branch a push naming no refspec updates on the remote.
   *
   * An upstream that is a local branch is kept whole, because `git rev-parse --abbrev-ref` prints a
   * local upstream such as `feat/base` in the same form as a remote one such as `origin/feature`.
   */
  #barePushTarget({ switchedTo }: GitPushTargetOptions): null | string {
    if (switchedTo !== undefined) {
      return switchedTo;
    }
    const upstream = this.checkout?.upstream ?? null;
    if (upstream === null) {
      return this.checkout?.branch ?? null;
    }
    return this.checkout?.branchRefOf(upstream) === `${BranchRefPrefix}${upstream}`
      ? upstream
      : upstreamBranchOf(upstream);
  }

  #branchRefsMoved(): readonly (null | string)[] {
    const names = positionalsOf(this.operands, BranchOptionsTakingValue);
    if (this.operands.some(operand => BranchDeleteFlags.has(operand))) {
      return names;
    }
    if (this.operands.some(operand => BranchMoveFlags.has(operand))) {
      return names.length === 1 ? [...names, this.checkout?.branch ?? null] : names.slice(0, 2);
    }
    if (this.operands.some(operand => BranchForceFlags.has(operand))) {
      return names.slice(0, 1);
    }
    return [];
  }

  #deletesBranches(): boolean {
    return this.operands.some(
      operand => DeletingPushFlags.has(operand) || DeletingRefspecPattern.test(operand),
    );
  }

  #destinationOf(refspec: string, { switchedTo }: GitPushTargetOptions): null | string {
    const unforced = refspec.replace(ForcePrefixPattern, '');
    const destination = unforced.slice(unforced.lastIndexOf(':') + 1);
    return HeadRefs.has(destination) ? this.#headBranch({ switchedTo }) : destination;
  }

  #detachesHead(): boolean {
    return this.operands.some(
      operand => operand === '--detach' || (operand === '-d' && this.subcommand === 'switch'),
    );
  }

  #expandedAfter(seen: ReadonlySet<string>): GitInvocation | null {
    if (BuiltinGitSubcommands.has(this.subcommand)) {
      return this;
    }
    if (seen.has(this.subcommand)) {
      return null;
    }
    const expansion = this.#aliasExpansion();
    return expansion === null
      ? null
      : expansion.#expandedAfter(new Set([...seen, this.subcommand]));
  }

  #headBranch({ switchedTo }: GitPushTargetOptions): null | string {
    return switchedTo === undefined ? (this.checkout?.branch ?? null) : switchedTo;
  }

  #previousBranch(ref: string): null | string {
    const output =
      this.checkout === null
        ? null
        : gitOrNull(['rev-parse', '--abbrev-ref', ref], { cwd: this.checkout.root });
    const previous = output?.trim() ?? '';
    return previous === '' ? null : previous;
  }

  #pullsOtherWorkOnto(scope: BranchScope): boolean {
    return positionalsOf(this.operands, PullOptionsTakingValue)
      .slice(1)
      .some(refspec => !namesRef(refspec.replace(ForcePrefixPattern, '').split(':').at(0), scope));
  }

  #pushesCurrentByDefault(): boolean {
    return (
      gitOrNull(['config', '--get', PushDefaultKey], { cwd: this.directory })?.trim() ===
      CurrentPushDefault
    );
  }

  #pushesMatchingByDefault(): boolean {
    return (
      this.#pushRefspecs().length === 0 &&
      !this.operands.some(operand => BranchlessPushFlags.has(operand)) &&
      gitOrNull(['config', '--get', PushDefaultKey], { cwd: this.directory })?.trim() ===
        MatchingPushDefault
    );
  }

  #pushesWholeRemote(): boolean {
    return this.operands.some(operand => WholeRemoteFlags.has(operand));
  }

  #pushRefspecs(): readonly string[] {
    return positionalsOf(this.operands, PushOptionsTakingValue).slice(1);
  }

  #rebasesOntoOtherWork(scope: LineScope): boolean {
    if (this.operands.some(operand => RebaseNonLandingFlags.has(operand))) {
      return false;
    }
    const base =
      lastValueOf(this.operands, RebaseOntoOption) ??
      positionalsOf(this.operands, RebaseOptionsTakingValue).at(0);
    return base !== undefined && !isOnLineOf(base, scope);
  }

  #resetsOntoOtherWork(scope: LineScope): boolean {
    const target = positionalsOf(optionsBeforeEnd(this.operands), ResetOptionsTakingValue).at(0);
    return (
      this.operands.some(operand => ResetModeFlags.has(operand)) &&
      target !== undefined &&
      !isOnLineOf(target, scope)
    );
  }

  #switchTargetOf(): null | string | undefined {
    if (this.subcommand !== 'checkout' && this.subcommand !== 'switch') {
      return undefined;
    }
    if (
      this.operands.some(
        operand => PathRestoreFlags.has(operand) || operand.startsWith(`${PathspecFromFileFlag}=`),
      )
    ) {
      return undefined;
    }
    const creation = branchCreationOf(this.operands);
    if (creation !== null) {
      return creation.name;
    }
    if (this.#detachesHead()) {
      return null;
    }
    const targets = this.operands.filter(
      operand => operand === PreviousBranchShorthand || !operand.startsWith('-'),
    );
    const target = targets.at(0);
    if (target === undefined || (this.subcommand === 'checkout' && targets.length > 1)) {
      return undefined;
    }
    if (target === PreviousBranchShorthand) {
      return this.#previousBranch(PreviousBranchRef);
    }
    if (PreviousBranchPattern.test(target)) {
      return this.#previousBranch(target);
    }
    const ref = this.checkout?.branchRefOf(target) ?? null;
    if (ref === null && (existsSync(resolve(this.directory, target)) || this.#tracks(target))) {
      return undefined;
    }
    if (this.operands.some(operand => TrackFlags.has(operand) || operand.startsWith('--track='))) {
      return target.replace(RemoteNamePattern, '');
    }
    return this.subcommand === 'switch' ||
      CheckoutBranchRefPrefixes.some(prefix => ref === `${prefix}${target}`)
      ? target
      : null;
  }

  /**
   * Reports whether git tracks a path, whether or not the path is still on disk.
   *
   * Git restores a deleted tracked file although it is no longer on disk, so an existence test
   * alone would read `git checkout foo.ts` as a switch.
   */
  #tracks(path: string): boolean {
    return gitOrNull(['ls-files', '--error-unmatch', '--', path], { cwd: this.directory }) !== null;
  }
}
