import { appendFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

import type { CiOutput } from '../../../../../monorepo/src/config/affected.mts';
import type { JsonObject } from '../../graph.mts';

import { JobRunsOf } from '../../../../../monorepo/src/config/affected.mts';
import { CiWorkflow } from '../../../../../monorepo/src/model/workflow/ci-workflow.mts';
import { fileAtRevision, pathsAtRevision } from '../../../git/revisions.mts';
import { CommandError, git, gitOrNull, linesOf } from '../../../git/runner.mts';
import { changedFiles, ownerOnlyFilesOf } from '../../changed-files.mts';
import { isJsonObject, readGraph, RepoRoot } from '../../graph.mts';
import {
  affectedOutputs,
  allOutputs,
  applyEventPolicy,
  CiOutputs,
  fannedOutWorkspaces,
  integrationLegs,
  isCiOutput,
} from '../../outputs.mts';
import { movesResolution, reachedWorkspaces, toolingLegs } from '../../reach.mts';

const manifestAt = (revision: string, print: (line: string) => void): JsonObject | null => {
  const text = gitOrNull(['show', `${revision}:package.json`], { cwd: RepoRoot });
  if (text === null) {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    print(`::warning::package.json at ${revision} is not valid JSON: ${String(error)}`);
    return null;
  }
  return isJsonObject(parsed) ? parsed : null;
};

const YarnCommand = /(?<![\w:.-])yarn\s+/;

const ArgumentSeparator = /\s+/;

const ScriptName = /^(?!-)[\w:.-]+/;

/**
 * Defines the revision prefix `git grep <revision>` writes before every path it reports.
 */
const HeadRevisionPrefix = /^HEAD:/;

const ScriptConsumerPathspecs = [
  ':(glob).github/workflows/*.yml',
  ':(glob).github/workflows/*.yaml',
  ':(glob).github/actions/**',
  ':(glob)**/Dockerfile',
  ':(glob)**/*.sh',
  ':(glob)**/package.json',
  ':(exclude)package.json',
];

interface RootManifests {
  readonly base: JsonObject;
  readonly head: JsonObject;
}

const scriptNameOf = (argument: string | undefined): string[] => {
  const name = argument?.match(ScriptName)?.[0];
  return name === undefined ? [] : [name];
};

const scriptOf = (commandArguments: readonly string[]): string[] => {
  switch (commandArguments.at(0)) {
    case 'run':
      return scriptNameOf(commandArguments.at(1));
    case 'workspace':
      return scriptNameOf(
        commandArguments.at(2) === 'run' ? commandArguments.at(3) : commandArguments.at(2),
      );
    case 'workspaces':
      return commandArguments.at(1) === 'foreach' && commandArguments.includes('run')
        ? scriptNameOf(commandArguments.at(commandArguments.indexOf('run') + 1))
        : [];
    default:
      return scriptNameOf(commandArguments.at(0));
  }
};

const invokedScripts = (text: string): string[] =>
  text
    .split(YarnCommand)
    .slice(1)
    .flatMap(commandText => scriptOf(commandText.split(ArgumentSeparator)));

const scriptsOf = (manifest: JsonObject): JsonObject =>
  isJsonObject(manifest.scripts) ? manifest.scripts : {};

const changedScripts = ({ base, head }: RootManifests): Set<string> => {
  const before = scriptsOf(base);
  const after = scriptsOf(head);
  return new Set(
    [...Object.keys(before), ...Object.keys(after)].filter(
      name => !isDeepStrictEqual(before[name], after[name]),
    ),
  );
};

const withCallers = (
  names: ReadonlySet<string>,
  commands: readonly (readonly [string, unknown])[],
): Set<string> => {
  const callers = commands
    .filter(
      ([name, command]) =>
        !names.has(name) &&
        typeof command === 'string' &&
        invokedScripts(command).some(invoked => names.has(invoked)),
    )
    .map(([name]) => name);
  return callers.length === 0
    ? new Set(names)
    : withCallers(new Set([...names, ...callers]), commands);
};

/**
 * Lists every line holding the word `yarn` at HEAD in the files that can run a root script (the
 * workflows, the composite actions, the Dockerfiles, the shell scripts and every workspace manifest
 * but the root's), each as its path and its text, or null when they could not be listed.
 *
 * The command `git grep` exits 1 when nothing matches and above 1 when it fails, so an empty list
 * and a failed search stay apart, and only the failure keeps the manifest in the selection.
 */
const invocationsAtHead = (print: (line: string) => void): null | string[] => {
  try {
    return linesOf(
      git(['grep', '-z', '-w', '-F', '-e', 'yarn', 'HEAD', '--', ...ScriptConsumerPathspecs], {
        cwd: RepoRoot,
      }),
    );
  } catch (error) {
    /* istanbul ignore if -- the git runner throws only a CommandError, so a spec reaches this
       branch only by replacing the runner. Remove this when the git runner is injected. */
    if (!(error instanceof CommandError)) {
      throw error;
    }
    if (error.status === 1) {
      return [];
    }
    print(`::warning::the root scripts' consumers could not be listed: ${error.message}`);
    return null;
  }
};

const scriptConsumersOf = (
  manifests: RootManifests,
  print: (line: string) => void,
): null | string[] => {
  const changed = changedScripts(manifests);
  if (changed.size === 0) {
    return [];
  }
  const invocations = invocationsAtHead(print);
  if (invocations === null) {
    return null;
  }
  const reached = withCallers(changed, [
    ...Object.entries(scriptsOf(manifests.base)),
    ...Object.entries(scriptsOf(manifests.head)),
  ]);
  const consumers = invocations.flatMap(line => {
    const separator = line.indexOf('\0');
    return invokedScripts(line.slice(separator + 1)).some(name => reached.has(name))
      ? [line.slice(0, separator).replace(HeadRevisionPrefix, '')]
      : [];
  });
  return [...new Set(consumers)].sort();
};

const isWorkflowFile = (file: string): boolean => file.startsWith('.github/');

const withoutInertManifest = (
  base: string,
  files: string[],
  print: (line: string) => void,
): { readonly files: string[]; readonly inert: boolean } => {
  const unchanged = { files, inert: false };
  if (!files.includes('package.json')) {
    return unchanged;
  }
  const mergeBase = git(['merge-base', base, 'HEAD'], { cwd: RepoRoot }).trim();
  const before = manifestAt(mergeBase, print);
  const after = manifestAt('HEAD', print);
  if (before === null || after === null || movesResolution(before, after)) {
    return unchanged;
  }
  const consumers = scriptConsumersOf({ base: before, head: after }, print);
  if (consumers === null || consumers.some(isWorkflowFile)) {
    return unchanged;
  }
  return {
    files: [...new Set([...files.filter(file => file !== 'package.json'), ...consumers])],
    inert: true,
  };
};

const CiWorkflowPath = '.github/workflows/ci.yml';

const CompositeActionPath = /^\.github\/actions\/([^/]+)\/./;

const isWorkflowInput = (file: string): boolean =>
  file === CiWorkflowPath || file.startsWith('.github/actions/');

interface WorkflowScope {
  readonly files: null | readonly string[];
  readonly outputs: ReadonlySet<CiOutput>;
}

const withWorkflowReach = (
  base: string,
  files: readonly string[],
  print: (line: string) => void,
): WorkflowScope => {
  const unchanged = { files, outputs: new Set<CiOutput>() };
  const inputs = files.filter(isWorkflowInput);
  if (inputs.length === 0) {
    return unchanged;
  }

  const failOpen = (reason: string): WorkflowScope => {
    print(`::warning::${reason} — selecting every job`);
    return unchanged;
  };

  const actionFiles = inputs.filter(file => file !== CiWorkflowPath);
  const stray = actionFiles.find(file => !CompositeActionPath.test(file));
  if (stray !== undefined) {
    return failOpen(`${stray} belongs to no composite action`);
  }
  const mergeBase = gitOrNull(['merge-base', base, 'HEAD'], { cwd: RepoRoot })?.trim();
  if (mergeBase === undefined) {
    return failOpen(`the merge base of ${base} and HEAD could not be resolved`);
  }
  for (const revision of [mergeBase, 'HEAD']) {
    const held = pathsAtRevision(RepoRoot, revision, actionFiles);
    const absent = actionFiles.find(file => !held.has(file));
    if (absent !== undefined) {
      return failOpen(`${absent} is absent at ${revision}`);
    }
  }
  const before = fileAtRevision(RepoRoot, mergeBase, CiWorkflowPath);
  if (before === null) {
    return failOpen(`${CiWorkflowPath} could not be read at ${mergeBase}`);
  }
  const after = fileAtRevision(RepoRoot, 'HEAD', CiWorkflowPath);
  if (after === null) {
    return failOpen(`${CiWorkflowPath} could not be read at HEAD`);
  }
  const reach = CiWorkflow.reachBetween(
    { after, before },
    { actions: actionFiles.map(file => file.split('/')[2]), isOutput: isCiOutput },
  );
  if (reach.kind === 'every') {
    return failOpen(reach.reason);
  }
  return {
    files: files.filter(file => !isWorkflowInput(file)),
    outputs: new Set<CiOutput>([...reach.outputs, 'root_lint', 'root_eslint']),
  };
};

type Environment = Readonly<Partial<Record<string, string>>>;

type Print = (line: string) => void;

const parsedChecksJson = (json: string, print: Print): unknown => {
  try {
    return JSON.parse(json);
  } catch (error) {
    const reason = String(error);
    print(`::warning::the passed checks are not JSON, so every heavy job runs: ${reason}`);
    return null;
  }
};

const checkNamesOf = (json: string | undefined, print: Print): ReadonlySet<string> => {
  const value = json === undefined || json === '' ? [] : parsedChecksJson(json, print);
  return Array.isArray(value) && value.every(name => typeof name === 'string')
    ? new Set(value)
    : new Set();
};

/**
 * Runs the command, printing each line through `print`.
 *
 * The flag `--workspaces` prints nothing for a change reaching no fanned-out workspace and exits
 * zero, since husky runs the hook under `sh -e` and a docs-only push is the ordinary case rather
 * than a failure.
 *
 * A change to ci.yml or a composite action selects only the jobs it reaches, and also selects
 * `root_lint`. It falls back to every job, with a `::warning::` line, when the change cannot be
 * bounded. The tooling and integration leg lists cover every leg when their jobs were reached this
 * way, and the `tooling-*` jobs' list does because those jobs check no workspace of their own.
 *
 * Against a base, a modified Markdown file, and a modified source file whose edit touches only
 * comments and whitespace, reach the workspace owning it and none of its dependents. A caller that
 * lists `--files` gets no such narrowing, because there is no diff to compare, except that a spec
 * file reaches only its owning workspace with or without a base.
 *
 * @param {readonly string[]} argv The arguments after the script's own path.
 * @param {Environment} env The environment `BASE_REF`, `GITHUB_OUTPUT` and the rest come from.
 * @param {(line: string) => void} [print] The writer each line goes to, the console by default.
 *
 * @throws {Error} When `--github` is passed without `GITHUB_OUTPUT` set.
 */
export const main = (
  argv: readonly string[],
  env: Environment,
  print: (line: string) => void = line => process.stdout.write(`${line}\n`),
): void => {
  const flag = (name: string): string | undefined => {
    const index = argv.indexOf(name);
    return index === -1 ? undefined : argv.at(index + 1);
  };

  const explicit = argv.indexOf('--files');
  const base = flag('--base') ?? env.BASE_REF ?? 'origin/main';
  const listed =
    explicit === -1
      ? changedFiles(base)
      : argv.slice(explicit + 1).filter(argument => !argument.startsWith('--'));
  const warn = argv.includes('--workspaces') ? (): void => undefined : print;
  const { files, inert } =
    explicit === -1 && listed !== null
      ? withoutInertManifest(base, listed, warn)
      : { files: listed, inert: false };
  const ownerOnly =
    explicit === -1 && listed !== null ? ownerOnlyFilesOf(base, listed, warn) : new Set<string>();

  if (argv.includes('--workspaces')) {
    const names = fannedOutWorkspaces(
      files === null
        ? readGraph().location.keys()
        : reachedWorkspaces(files, readGraph(), { ownerOnly }),
    );
    if (names.length > 0) {
      print(names.join('\n'));
    }
    return;
  }

  if (files === null) {
    print(`::warning::base ref '${base}' is not in this clone — selecting every job`);
  }
  const event = flag('--event') ?? env.GITHUB_EVENT_NAME ?? '';
  const draft = (flag('--draft') ?? env.PR_DRAFT ?? '') === 'true';
  const action = flag('--action') ?? env.PR_ACTION;
  const full = (flag('--full') ?? env.PR_FULL ?? '') === 'true';
  const passedChecks = checkNamesOf(flag('--passed-checks') ?? env.PR_PASSED_CHECKS, print);
  const scope: WorkflowScope =
    explicit === -1 && files !== null
      ? withWorkflowReach(base, files, print)
      : { files, outputs: new Set() };
  const selected =
    scope.files === null ? allOutputs() : affectedOutputs(scope.files, readGraph(), { ownerOnly });
  for (const name of inert
    ? [...scope.outputs, 'root_lint' as const, 'root_eslint' as const]
    : scope.outputs) {
    selected[name] = true;
  }
  const outputs = applyEventPolicy(selected, { action, draft, event, full, passedChecks });
  const unlit = applyEventPolicy(selected, { action, draft, event, full: true, passedChecks });
  const integration = outputs.integration
    ? integrationLegs(scope.outputs.has('integration') ? null : scope.files, readGraph(), {
        ownerOnly,
      })
    : [];
  const deferred = CiOutputs.filter(name => unlit[name] && !outputs[name]);

  if (event === 'pull_request' && draft) {
    print('::notice::draft pull request — every job skipped until ready for review');
  } else if (event === 'pull_request' && deferred.length > 0) {
    print(
      `::notice::push to a pull request whose last run passed them — ${deferred.join(', ')} ` +
        'deferred to the push to main; add the ci:full label to run them on each push',
    );
  } else if (event === 'push') {
    const pushed = CiOutputs.filter(name => JobRunsOf[name].push);
    print(`::notice::push to a protected branch — only ${pushed.join(', ')} run`);
  } else if (event === 'schedule') {
    const scheduled = CiOutputs.filter(name => JobRunsOf[name].schedule);
    print(`::notice::scheduled run — only ${scheduled.join(', ')} run`);
  }
  const legs = outputs.tooling
    ? toolingLegs(scope.outputs.has('tooling') ? null : scope.files, RepoRoot, { ownerOnly })
    : [];

  if (argv.includes('--github')) {
    if (env.GITHUB_OUTPUT === undefined || env.GITHUB_OUTPUT === '') {
      throw new Error('--github requires GITHUB_OUTPUT to be set');
    }
    const lines = [
      ...CiOutputs.map(name => `${name}=${outputs[name]}`),
      `tooling_legs=${JSON.stringify(legs)}`,
      `integration_legs=${JSON.stringify(integration)}`,
    ];
    appendFileSync(env.GITHUB_OUTPUT, `${lines.join('\n')}\n`);
    print(lines.join('\n'));
    return;
  }

  print(scope.files === null ? 'unknown base\n' : `${scope.files.length} changed file(s)\n`);
  for (const name of [...CiOutputs].sort()) {
    print(`  ${outputs[name] ? 'x' : ' '}  ${name}`);
  }
  print(`\ntooling legs: ${legs.map(leg => leg.workspace).join(', ') || 'none'}`);
  print(`integration legs: ${integration.map(leg => leg.workspace).join(', ') || 'none'}`);
};
