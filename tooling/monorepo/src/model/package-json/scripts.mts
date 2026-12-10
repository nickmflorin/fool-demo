import type {
  BuildScript,
  IPackageJsonScripts,
  NodeScriptProgram,
  PackageJsonScriptCall,
  WorkspaceScriptCall,
} from './types.mts';
import type { ProducingTask } from '../../config/monorepo.mts';

import {
  CompileTask,
  CompileTasks,
  PrebuildPrefix,
  ProducingTasks,
} from '../../config/monorepo.mts';

import { PackageJsonModel } from './model.mts';
import { ScriptsPartSchema } from './schemas.mts';

type ScriptCommands = Readonly<Partial<Record<string, string>>>;

const BuildScripts = ['compile:fast', 'compile'] as const;

const WatchingEmitter =
  /\b(?:esbuild|rollup|swc|tsc|tsc-alias|tsup|vite|webpack)\b[^&|;]*\s(?:--watch|-w)(?=\s|$)/;

const ColonScriptCall = /\byarn\s+(?:run\s+)?([\w-]+(?::[\w-]+)+)/g;

const NodeEntryPoint = /^node (\S+)/;

const NodeProgram = /^node ([\w@./-]+)((?: [\w@./:=-]+)*)$/;

const WorkspaceCall = /^yarn workspace ([\w@./-]+) ([\w:.-]+)((?: [\w@./:=-]+)*)$/;

const CheckScriptName = /(?:^|:)check$/;

const CommandChain = ' && ';

const BuildPrefix = 'tsc -b ';

const firstStepOf = (command: string): string => command.split(CommandChain, 1).join('');

const laterStepsOf = (command: string): string[] => command.split(CommandChain).slice(1);

const argumentsOf = (run: string): string[] => run.split(' ').slice(1);

const groupOf = (match: RegExpExecArray, index: number): string => {
  const group = match.at(index);
  /* istanbul ignore next -- the patterns read through this have no optional group, so a group
     matched at least the empty string and the fallback never runs. */
  if (group === undefined) {
    return '';
  }
  return group;
};

/**
 * Describes the `scripts` a manifest declares, each name mapped to the command it runs.
 */
export class PackageJsonScripts
  extends PackageJsonModel<ScriptCommands>
  implements IPackageJsonScripts
{
  public get buildScript(): BuildScript {
    return BuildScripts.find(name => this.has(name)) ?? 'build';
  }

  public get checkNames(): string[] {
    return this.names.filter(name => CheckScriptName.test(name));
  }

  public get colonScriptCalls(): PackageJsonScriptCall[] {
    return this.entries.flatMap(([caller, command]) =>
      [...command.matchAll(ColonScriptCall)]
        .flatMap(match => match.slice(1, 2))
        .filter(script => !this.has(script))
        .map(script => ({ caller, script })),
    );
  }

  public get combinedCompileCommand(): null | string {
    const commonJs = this.commandOf(CompileTask.CommonJs);
    const esModules = this.commandOf(CompileTask.EsModules);
    if (
      commonJs === null ||
      esModules === null ||
      !firstStepOf(commonJs).startsWith(BuildPrefix) ||
      !firstStepOf(esModules).startsWith(BuildPrefix)
    ) {
      return null;
    }
    return [
      `${firstStepOf(commonJs)} ${firstStepOf(esModules).slice(BuildPrefix.length)}`,
      ...laterStepsOf(commonJs),
      ...laterStepsOf(esModules),
    ].join(CommandChain);
  }

  public get compileTasks(): CompileTask[] {
    return CompileTasks.filter(task => this.has(task));
  }

  public get entries(): [string, string][] {
    return Object.entries(this.raw).flatMap(([name, command]) =>
      command === undefined ? [] : [[name, command] satisfies [string, string]],
    );
  }

  public get missingCompileTasks(): CompileTask[] {
    return CompileTasks.filter(task => !this.has(task));
  }

  public get names(): string[] {
    return Object.keys(this.raw);
  }

  public get producingTasks(): ProducingTask[] {
    return ProducingTasks.filter(task => this.has(task));
  }

  public get watchers(): readonly string[] {
    return this.entries
      .filter(([name, command]) => name === 'dev' || WatchingEmitter.test(command))
      .map(([name]) => name);
  }

  public static select(this: void, manifest: unknown): ScriptCommands {
    return ScriptsPartSchema.parse(manifest).scripts ?? {};
  }

  public commandOf(name: string): null | string {
    return this.has(name) ? (this.raw[name] ?? null) : null;
  }

  public commandWithoutPrebuild(name: string): null | string {
    const command = this.commandOf(name);
    return command !== null && PrebuildPrefix.test(command)
      ? command.replace(PrebuildPrefix, '')
      : null;
  }

  public drifted(commands: Readonly<Record<string, string>>): string[] {
    return Object.entries(commands)
      .filter(([name, command]) => {
        const declared = this.commandOf(name);
        return declared !== null && declared !== command;
      })
      .map(([name]) => name);
  }

  public entryPointOf(name: string): null | string {
    const command = this.commandOf(name);
    return command === null ? null : (NodeEntryPoint.exec(command)?.at(1) ?? null);
  }

  public has(name: string): boolean {
    return Object.hasOwn(this.raw, name);
  }

  public hasAny(names: readonly string[]): boolean {
    return names.some(name => this.has(name));
  }

  public hasCommand(name: string): boolean {
    return (this.commandOf(name) ?? '') !== '';
  }

  public missing(names: readonly string[]): string[] {
    return names.filter(name => !this.has(name));
  }

  public nodeProgramOf(name: string): NodeScriptProgram | null {
    const command = this.commandOf(name);
    const match = command === null ? null : NodeProgram.exec(command);
    return match === null
      ? null
      : { args: argumentsOf(groupOf(match, 2)), entry: groupOf(match, 1) };
  }

  public workspaceCallOf(name: string): null | WorkspaceScriptCall {
    const command = this.commandOf(name);
    const match = command === null ? null : WorkspaceCall.exec(command);
    return match === null
      ? null
      : {
          args: argumentsOf(groupOf(match, 3)),
          script: groupOf(match, 2),
          workspace: groupOf(match, 1),
        };
  }
}
