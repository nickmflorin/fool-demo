import { basename, dirname } from 'node:path';

import type { HookRegistrationListOptions, HooksBlock, IHookRegistration } from './types.mts';
import type { ClaudeHookEntry } from '../../config/hooks.mts';

import { ClaudeHooks } from '../../config/hooks.mts';
import { Paths } from '../../config/paths.mts';
import { WorkspaceId } from '../../config/workspaces.mts';
import { Lazy, Model } from '../base/index.mts';

import { HookInvocation } from './hook-invocation.mts';

type HookGroup = HooksBlock[string][number];

type HookCommandEntry = Extract<HookGroup['hooks'][number], { readonly command: string }>;

interface HookRegistrationSource {
  readonly agent: string | undefined;
  readonly entry: HookCommandEntry;
  readonly event: string;
  readonly group: HookGroup;
  readonly invocation: HookInvocation | null;
}

type ParsedCommand = Pick<IHookRegistration, 'args' | 'hook' | 'label' | 'script'>;

const AgentsPaths = Paths.workspaces[WorkspaceId.ToolingAgents];

const DispatcherScript = AgentsPaths['hook-dispatcher'].path;

const RunnerScripts: readonly string[] = [AgentsPaths['hook-runner'].path, DispatcherScript];

const ScriptPattern = /\bh="\$r\/([^"]+)"/;

const ArgumentsPattern = /\b(?:bash|node) "\$h"((?: [^|&;]+?)?) \|\|/;

const RegistrationShape = new RegExp(
  '^r="\\$\\(git rev-parse --show-toplevel 2>/dev/null \\|\\| echo "\\$CLAUDE_PROJECT_DIR"\\)"; ' +
    'h="\\$r/([^"]+)"; \\[ -f "\\$h" \\] && exec (?:bash|node) "\\$h"((?: [\\w:-]+)*) \\|\\| ' +
    'exit 0$',
);

const scriptOf = (command: string): null | string => ScriptPattern.exec(command)?.at(1) ?? null;

const wordsOf = (command: string): string[] =>
  (ArgumentsPattern.exec(command)?.at(1) ?? '').split(' ').filter(word => word !== '');

const invocationsOf = (command: string): readonly (HookInvocation | null)[] => {
  const words = scriptOf(command) === DispatcherScript ? wordsOf(command) : [];
  return words.length === 0 ? [null] : words.map(word => HookInvocation.fromWord(word));
};

const runnerCommandOf = (script: string, argv: readonly string[]): ParsedCommand => {
  const hook = argv.at(0) ?? null;
  const args = argv.slice(1);
  return {
    args,
    hook,
    label: hook === null ? null : [`${hook}.mts`, ...args].join(' '),
    script,
  };
};

const parseCommand = (command: string, invocation: HookInvocation | null): ParsedCommand => {
  const script = scriptOf(command);
  if (script === null) {
    return { args: [], hook: null, label: null, script: null };
  }
  if (invocation !== null) {
    return runnerCommandOf(script, invocation.argv);
  }
  const words = wordsOf(command);
  if (RunnerScripts.includes(script)) {
    return runnerCommandOf(script, words);
  }
  return {
    args: words,
    hook: basename(script) === 'exec.mts' ? basename(dirname(script)) : basename(script, '.mts'),
    label: [script, ...words].join(' '),
    script,
  };
};

/**
 * Reads one hook a registered command runs, for the hook, the script that runs it and the shape the
 * command is written in.
 *
 * Only a command hook has a registration: a prompt, an agent or an http hook carries no command,
 * and a developer's own settings file may declare one beside the commands.
 */
export class HookRegistration extends Model<HookRegistrationSource> implements IHookRegistration {
  readonly #parsed = new Lazy(() => parseCommand(this.command, this.raw.invocation));

  private constructor(source: HookRegistrationSource) {
    super(source);
  }

  public get agent(): string | undefined {
    return this.raw.agent;
  }

  public get args(): readonly string[] {
    return this.#parsed.value.args;
  }

  public get command(): string {
    return this.raw.entry.command;
  }

  public get condition(): string | undefined {
    return this.raw.entry.if;
  }

  public get event(): string {
    return this.raw.event;
  }

  public get hook(): null | string {
    return this.#parsed.value.hook;
  }

  public get isResolvedShape(): boolean {
    return RegistrationShape.test(this.command);
  }

  public get key(): string {
    return [this.agent, this.event, this.label]
      .filter(part => part !== undefined && part !== null)
      .join(' ');
  }

  public get label(): null | string {
    return this.#parsed.value.label;
  }

  public get matcher(): string | undefined {
    return this.raw.group.matcher;
  }

  public get registryEntry(): ClaudeHookEntry | null {
    return ClaudeHooks.isId(this.hook) ? ClaudeHooks.get(this.hook) : null;
  }

  public get runsHookRunner(): boolean {
    return this.script !== null && RunnerScripts.includes(this.script);
  }

  public get script(): null | string {
    return this.#parsed.value.script;
  }

  public get timeout(): number | undefined {
    return this.raw.entry.timeout;
  }

  /**
   * Lists every hook a `hooks` block registers, one per hook a command runs, event and matcher, in
   * declaration order.
   *
   * @param {HooksBlock} block The block a settings file or an agent's frontmatter declares.
   * @param {HookRegistrationListOptions} [options] The agent declaring the block, where one does.
   *
   * @returns {HookRegistration[]} The registrations, empty where the block registers none.
   */
  public static allIn(
    block: HooksBlock,
    options?: HookRegistrationListOptions,
  ): HookRegistration[] {
    return Object.entries(block).flatMap(([event, groups]) =>
      groups.flatMap(group =>
        group.hooks.flatMap(entry =>
          entry.type === undefined || entry.type === 'command'
            ? invocationsOf(entry.command).map(
                invocation =>
                  new HookRegistration({ agent: options?.agent, entry, event, group, invocation }),
              )
            : [],
        ),
      ),
    );
  }
}
