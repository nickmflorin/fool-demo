/**
 * Plans the checks a branch's change affects, runs them by id, and records which have passed, for
 * the local-verifying and pr-fixing-ci skills; its `ci` command reports the pull request's failing
 * jobs instead, for pr-fixing-ci. Sets the process's exit code, which the Node floor sets instead
 * where it refuses or re-runs the command.
 *
 * Arguments:
 * - `status`: plans every affected check and prints each with whether it has passed.
 * - `next`: prints the ids of the lowest tier of checks still pending, where a waived check is
 *   settled.
 * - `loop`: runs the pending checks a tier at a time and applies the fixer to a failed format or
 *   lint check, until every check settles or a stop needs a decision, then prints the status and
 *   what is left to decide.
 * - `run <id>...`: runs the named checks at once, each to its end, reporting each as it finishes.
 * - `run <id> --spec <path>... --reason <text>`: runs one planned test check over the named spec
 *   files alone, and records the specs and the reason with the pass.
 * - `waive <id> --reason <text>`: leaves one planned check unrun on judgment, and records the
 *   reason.
 * - `families <family>...`: runs every planned check of the named families that has not passed,
 *   which is how the check schedule's `typecheck` and `test` cells run at a commit or a push.
 * - `reached`: prints the workspaces the change reaches, one per line, which is the set the check
 *   schedule's `affected` scope reads.
 * - `fix <id>`: applies the fixer to the files a format or lint check last failed, and records each
 *   file the fixer leaves clean as passing.
 * - `review-scope`: prints the diff the corpus review covers.
 * - `record review:changed pass|fail`: records the corpus review's verdict.
 * - `continue <id>`: lets the named check run once more past the trigger that stopped it.
 * - `continue --time`: opens a new time window, so the loop's time budget counts from now.
 * - `ci`: reports the pull request's failing and pending jobs and how the branch stands against its
 *   remote.
 * - `start-policy <action>`: prints the policy the check config resolves for the named pull request
 *   action, which says whether the action starts a local verification on its own.
 * - `fan-out-policy`: prints `ask` or `narrow`, the policy the check config resolves for a run past
 *   the workspaces the change touches.
 * - `--base <ref>`: measures the change from the merge base with that ref instead of `origin/main`.
 * - `--index`: reads the change as the index measured against `HEAD` instead of the working tree,
 *   which only `reached` and `families` accept; `families` refuses it unless the working tree
 *   equals the index.
 * - `--since <sha>`: plans only the commits after that point, which has to be an ancestor of
 *   `HEAD`, for a re-review round on a long branch; refused together with `--base`, since both name
 *   the commit the change is measured from.
 * - `--include <id>`: forces a check into the plan whatever the change touched; repeatable. A pull
 *   request's CI failure has to be reproduced locally even when the fix for it touches nothing that
 *   would otherwise select the failing check, and CI runs validators this plan does not model, so
 *   `cmd:<command>` turns an arbitrary command into a check of its own.
 * - `--skip <families>`: drops a comma-joined list of check families from the plan.
 * - `--all`: plans every workspace, whatever the diff affects.
 * - `--narrow`: with `loop`, leaves a fan-out past the workspaces the change touches to CI instead
 *   of stopping on it, whatever fan-out policy the check config resolves.
 * - `--build-apps`: adds each affected application's build, which is off by default.
 * - `--exact-lint`: discards the recorded lint results, so every changed file is linted again.
 * - `--review`: adds the corpus review, which is off by default.
 * - `--since-last`: narrows `review-scope` to what changed since the last recorded review.
 * - `--spec <path>`: names a spec file for `run` to run the check over; repeatable.
 * - `--reason <text>`: the reason `run --spec` or `waive` records.
 * - `--help`: prints the help text and exits 0 without running.
 *
 * @example
 * yarn workspace @tooling/agents local-verifying status
 *
 * @example
 * yarn workspace @tooling/agents local-verifying --help
 *
 * @example
 * yarn workspace @tooling/agents local-verifying status --review --all --build-apps --exact-lint
 *
 * @example
 * yarn workspace @tooling/agents local-verifying next
 *
 * @example
 * yarn workspace @tooling/agents local-verifying loop --narrow
 *
 * @example
 * yarn workspace @tooling/agents local-verifying run typecheck:api test:api
 *
 * @example
 * yarn workspace @tooling/agents local-verifying run test:api --spec services/api/src/a.test.ts \
 *   --reason "only this spec reads the changed helper"
 *
 * @example
 * yarn workspace @tooling/agents local-verifying waive test:api --reason "the change is a comment"
 *
 * @example
 * yarn workspace @tooling/agents local-verifying fix lint:api
 *
 * @example
 * yarn workspace @tooling/agents local-verifying review-scope --since-last
 *
 * @example
 * yarn workspace @tooling/agents local-verifying record review:changed pass
 *
 * @example
 * yarn workspace @tooling/agents local-verifying continue test:api
 *
 * @example
 * yarn workspace @tooling/agents local-verifying continue --time
 *
 * @example
 * yarn workspace @tooling/agents local-verifying ci
 *
 * @example
 * yarn workspace @tooling/agents local-verifying start-policy addressing-feedback
 *
 * @example
 * yarn workspace @tooling/agents local-verifying fan-out-policy
 *
 * @example
 * yarn workspace @tooling/agents local-verifying status --base origin/main \
 *   --include test:api
 *
 * @example
 * yarn workspace @tooling/agents local-verifying status --skip review,lint
 *
 * @example
 * yarn workspace @tooling/agents local-verifying status --since HEAD~3
 *
 * @example
 * yarn workspace @tooling/agents local-verifying reached --index --base HEAD
 */
import { collectedValues, Command, exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';
import { snapshotTree } from '@tooling/github/git/trees';
import { FanOutPolicy } from '@tooling/monorepo/config/checks';
import { FamilyTiers } from '@tooling/monorepo/config/local-verifying';
import { Repository } from '@tooling/monorepo/model';
import type { ICheckSettings } from '@tooling/monorepo/model/checks';
import { enforceNodeFloor } from '@tooling/monorepo/node/floor';

import type { Options, Session } from './types.mts';

import { clearFamily } from '../../ledger.mts';

import { ReviewId } from './catalog.mts';
import { ciStatus } from './ci.mts';
import { openSession, runChecks, runNamedSpecs } from './execute.mts';
import { fixCheck } from './fix.mts';
import { runMechanicalLoop } from './mechanical.mts';
import { awaitsLocalRun, nextPendingOf } from './records.mts';
import { recordReview, reviewScope } from './review.mts';
import { continueCheck, openTimeWindow, tierRefusalsOf } from './rounds.mts';
import { reachedWorkspacesAt } from './selection.mts';
import { startPolicyStatus } from './start-policy.mts';
import { printStatus } from './status.mts';
import { waiveCheck, WaiveUsage } from './waive.mts';

const FanOutPolicyCommand = 'fan-out-policy';

const StartPolicyCommand = 'start-policy';

const CommandName = 'local-verifying';

const NamedSpecUsage =
  'usage: run <test check id> --spec <path> [--spec <path> ...] --reason "<why only these ' +
  'specs can break>"';

const LocalVerifyingCommandLine = Command.named(CommandName)
  .argument('[command]', 'the command to run')
  .argument('[args...]', 'the check ids, families or verdict the command takes')
  .option('--all', 'plan every workspace, whatever the diff affects')
  .option('--base <ref>', 'measure the change from the merge base with this ref')
  .option('--build-apps', "add each affected application's build")
  .option('--exact-lint', 'discard the recorded lint results')
  .option('--include <id>', 'force a check into the plan; repeatable', collectedValues)
  .option('--index', 'read the change as the index measured against HEAD')
  .option('--narrow', 'with loop, leave a fan-out past the narrow set to CI')
  .option('--reason <text>', 'the reason run --spec or waive records')
  .option('--review', 'add the corpus review')
  .option('--since <sha>', 'plan only the commits after this ancestor of HEAD')
  .option('--since-last', 'narrow review-scope to what changed since the last review')
  .option('--skip <families>', 'drop a comma-joined list of check families from the plan')
  .option(
    '--spec <path>',
    'name a spec file for run to run the check over; repeatable',
    collectedValues,
  )
  .option('--time', 'with continue, open a new time window');

const LocalVerifyingCommand = Object.freeze({
  Ci: 'ci',
  Continue: 'continue',
  Families: 'families',
  Fix: 'fix',
  Loop: 'loop',
  Next: 'next',
  Reached: 'reached',
  Record: 'record',
  ReviewScope: 'review-scope',
  Run: 'run',
  Status: 'status',
  Waive: 'waive',
} as const);

type LocalVerifyingCommand = (typeof LocalVerifyingCommand)[keyof typeof LocalVerifyingCommand];

const LocalVerifyingCommandFlags = {
  [LocalVerifyingCommand.Ci]: { reason: false, spec: false },
  [LocalVerifyingCommand.Continue]: { reason: false, spec: false },
  [LocalVerifyingCommand.Families]: { reason: false, spec: false },
  [LocalVerifyingCommand.Fix]: { reason: false, spec: false },
  [LocalVerifyingCommand.Loop]: { reason: false, spec: false },
  [LocalVerifyingCommand.Next]: { reason: false, spec: false },
  [LocalVerifyingCommand.Reached]: { reason: false, spec: false },
  [LocalVerifyingCommand.Record]: { reason: false, spec: false },
  [LocalVerifyingCommand.ReviewScope]: { reason: false, spec: false },
  [LocalVerifyingCommand.Run]: { reason: true, spec: true },
  [LocalVerifyingCommand.Status]: { reason: false, spec: false },
  [LocalVerifyingCommand.Waive]: { reason: true, spec: false },
} as const satisfies Record<
  LocalVerifyingCommand,
  { readonly reason: boolean; readonly spec: boolean }
>;

const LocalVerifyingCommands = {
  [LocalVerifyingCommand.Ci]: (_ids: readonly string[], session: Session) => ciStatus(session.root),
  [LocalVerifyingCommand.Continue]: (ids: readonly string[], session: Session) => {
    if (session.options.time === true) {
      openTimeWindow(session.root);
      stdout.success('opened a new time window');
      return 0;
    }
    const id = ids.at(0);
    if (id === undefined) {
      stdout.error('usage: continue <check id> | continue --time');
      return 2;
    }
    if (!continueCheck(id, session.root)) {
      stdout.error(`no run of ${id} is recorded, so there is nothing to continue`);
      return 2;
    }
    stdout.success(`${id} may run once more past its trigger`);
    return 0;
  },
  [LocalVerifyingCommand.Families]: (names: readonly string[], session: Session) => {
    const { plan } = session.planned.current();
    const pending = names
      .flatMap(name => plan.checks.filter(check => check.family === name))
      .filter(check => awaitsLocalRun(session, check));

    if (pending.length === 0) {
      stdout.success(`nothing pending in ${names.join(', ')}`);
      return 0;
    }
    return runChecks(
      pending.map(check => check.id),
      session,
    );
  },
  [LocalVerifyingCommand.Fix]: (ids: readonly string[], session: Session) =>
    fixCheck(ids.at(0) ?? '', session),
  [LocalVerifyingCommand.Loop]: (
    _ids: readonly string[],
    session: Session,
    { fanOutPolicy }: Pick<ICheckSettings, 'fanOutPolicy'>,
  ) =>
    runMechanicalLoop(
      session,
      session.options.narrow === true ? FanOutPolicy.Narrow : fanOutPolicy,
    ),
  [LocalVerifyingCommand.Next]: (_ids: readonly string[], session: Session) => {
    const planned = session.planned.current();
    const pending = nextPendingOf(session, planned.plan.checks);
    const tier = Math.min(...pending.map(check => FamilyTiers[check.family]));
    const listed = pending.filter(check => FamilyTiers[check.family] === tier);

    const refusals = tierRefusalsOf(new Set(listed.map(check => check.id)), planned, session.root);

    if (refusals.length > 0) {
      stdout.error(
        [
          ...refusals,
          'a check-in, not a verdict: `continue <check id>` lets one check past its trigger, ' +
            '`continue --time` opens a new time window',
        ].join('\n'),
      );
      return 3;
    }
    stdout.write(
      listed
        .map(check => (check.runnable === false ? `${check.id} (review-scope)` : check.id))
        .join('\n') || 'nothing runnable is pending',
    );
    return 0;
  },
  [LocalVerifyingCommand.Reached]: (_ids: readonly string[], session: Session) => {
    stdout.write(reachedWorkspacesAt({ options: session.options, root: session.root }).join('\n'));
    return 0;
  },
  [LocalVerifyingCommand.Record]: (args: readonly string[], session: Session) =>
    args.at(0) === ReviewId ? recordReview({ root: session.root, status: args.at(1) ?? '' }) : 2,
  [LocalVerifyingCommand.ReviewScope]: (_ids: readonly string[], session: Session) =>
    reviewScope(session),
  [LocalVerifyingCommand.Run]: (ids: readonly string[], session: Session) => {
    if (session.options.spec === undefined || session.options.reason === undefined) {
      return runChecks(ids, session);
    }
    const id = ids.at(0);
    if (id === undefined || ids.length > 1) {
      stdout.error(`${NamedSpecUsage}\na run over named specs takes exactly one check id`);
      return 2;
    }
    return runNamedSpecs(
      { id, reason: session.options.reason.trim(), specs: session.options.spec },
      session,
    );
  },
  [LocalVerifyingCommand.Status]: (_ids: readonly string[], session: Session) =>
    printStatus(session.planned.current(), session),
  [LocalVerifyingCommand.Waive]: (ids: readonly string[], session: Session) => {
    const id = ids.at(0);
    const reason = session.options.reason?.trim() ?? '';
    if (id === undefined || ids.length > 1 || reason === '') {
      stdout.error(WaiveUsage);
      return 2;
    }
    return waiveCheck({ id, reason }, session);
  },
} as const satisfies Readonly<
  Record<
    LocalVerifyingCommand,
    (
      args: readonly string[],
      session: Session,
      settings: Pick<ICheckSettings, 'fanOutPolicy'>,
    ) => number | Promise<number>
  >
>;

const isCommandName = (value: string): value is LocalVerifyingCommand =>
  Object.values(LocalVerifyingCommand).some(command => command === value);

const runLocalVerifying = async (argv: readonly string[], root: string): Promise<number> => {
  const { data, error } = LocalVerifyingCommandLine.parseArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  process.chdir(root);
  const settings = await Repository.at(root).checkSettings({
    env: process.env,
    mainCheckoutRoot: mainCheckoutOf(root),
  });
  for (const { file, key, reason } of settings.rejected) {
    stdout.warn(`${file}: ${key} ${reason}.`);
  }
  if (settings.retiredNotice !== null) {
    stdout.warn(settings.retiredNotice);
  }
  if (data.positionals[0] === FanOutPolicyCommand) {
    stdout.write(settings.fanOutPolicy);
    return 0;
  }
  if (data.positionals[0] === StartPolicyCommand) {
    return startPolicyStatus({
      args: data.positionals[1],
      output: { error: text => stdout.error(text), write: text => stdout.write(text) },
      settings,
    });
  }
  const options: Options = {
    all: data.options.all,
    base: data.options.base,
    'build-apps': data.options.buildApps,
    'exact-lint': data.options.exactLint,
    include: data.options.include,
    index: data.options.index,
    narrow: data.options.narrow,
    reason: data.options.reason,
    review: data.options.review,
    scopes: settings.scopes,
    since: data.options.since,
    'since-last': data.options.sinceLast,
    skip: data.options.skip,
    spec: data.options.spec,
    time: data.options.time,
  };
  if (options['exact-lint'] === true) {
    clearFamily(root, 'lint');
  }
  const commandName = data.positionals[0];
  if (commandName === undefined || !isCommandName(commandName)) {
    stdout.error(
      'usage: local-verifying/exec.mts ci|status|loop|next|run <id>...|run <id> --spec <path>... ' +
        '--reason <text>|waive <id> --reason <text>|families <family>...|reached|fix ' +
        '<id>|continue <id>|continue --time|review-scope|record review:changed ' +
        'pass|fail|start-policy <action>|fan-out-policy',
    );
    return 2;
  }
  if (
    options.index === true &&
    commandName !== LocalVerifyingCommand.Reached &&
    commandName !== LocalVerifyingCommand.Families
  ) {
    stdout.error(
      '--index is read by `reached` and `families` alone: every other command checks the working ' +
        'tree, so a plan over the index would record its results against a tree nothing ran over.',
    );
    return 2;
  }
  if (
    options.index === true &&
    commandName === LocalVerifyingCommand.Families &&
    snapshotTree(root) !== snapshotTree(root, { source: 'index' })
  ) {
    stdout.error(
      '`families --index` runs its checks over the working tree, which differs from the index, ' +
        'so its results would be recorded against a tree nothing ran over: stage or hide the ' +
        'unstaged and untracked changes first.',
    );
    return 2;
  }
  if (options.spec !== undefined && !LocalVerifyingCommandFlags[commandName].spec) {
    stdout.error('--spec is read by `run` alone, which runs one test check over the named specs.');
    return 2;
  }
  if (options.reason !== undefined && !LocalVerifyingCommandFlags[commandName].reason) {
    stdout.error(
      '--reason is read by `waive` and by `run --spec` alone, each of which records the reason ' +
        'beside the judgment call it makes.',
    );
    return 2;
  }
  if (
    commandName === LocalVerifyingCommand.Run &&
    options.reason !== undefined &&
    options.spec === undefined
  ) {
    stdout.error(`${NamedSpecUsage}\n--reason on \`run\` is read only beside --spec`);
    return 2;
  }
  if (
    commandName === LocalVerifyingCommand.Run &&
    options.spec !== undefined &&
    (options.reason?.trim() ?? '') === ''
  ) {
    stdout.error(`${NamedSpecUsage}\na run over named specs needs a reason that is not blank`);
    return 2;
  }
  if (options.since !== undefined && options.base !== undefined) {
    stdout.error(
      '--since and --base each name the commit the change is measured from, so pass one: --since ' +
        'plans the commits after that commit, --base the branch since its merge base with the ref.',
    );
    return 2;
  }
  return LocalVerifyingCommands[commandName](
    data.positionals[1],
    openSession(options, root),
    settings,
  );
};

const CheckoutRoot = workTreeRootOf(process.cwd());

if (enforceNodeFloor(CheckoutRoot)) {
  process.exitCode = await runLocalVerifying(process.argv.slice(2), CheckoutRoot);
}
