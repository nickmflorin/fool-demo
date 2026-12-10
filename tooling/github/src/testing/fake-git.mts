import { beforeEach } from 'vitest';
import type { RunCommand } from '@tooling/lib/processes';

import type * as Runner from '../git/runner.mts';

/**
 * Defines one call made through the fake runner, as it was recorded.
 */
export interface FakeGitCall {
  readonly args: readonly string[];
  readonly cwd: string;
  readonly input: string | undefined;
  readonly tool: Runner.Command;
}

/**
 * Defines what a scripted call answers with: output as text or bytes, an error to throw, or null
 * for the variants that return it.
 */
export type FakeGitReply = Buffer | null | Runner.CommandError | string;

/**
 * Defines one answer in a script: a reply, or a function that computes one from the call.
 */
export type FakeGitStep = ((call: FakeGitCall) => FakeGitReply) | FakeGitReply;

/**
 * Defines the answers registered for a subcommand: one step, or a non-empty sequence answered one
 * call at a time that repeats its last step once exhausted.
 */
export type FakeGitScript = FakeGitStep | readonly [FakeGitStep, ...FakeGitStep[]];

/**
 * Defines the conditions that narrow which calls a registration answers.
 */
export interface FakeGitReplyOptions {
  readonly tool?: Runner.Command;
  readonly where?: (call: FakeGitCall) => boolean;
}

interface Registration {
  cursor: number;
  readonly steps: readonly FakeGitStep[];
  readonly subcommand: string;
  readonly tool: Runner.Command | undefined;
  readonly where: (call: FakeGitCall) => boolean;
}

interface ScriptedReply {
  readonly call: FakeGitCall;
  readonly reply: FakeGitReply;
}

/**
 * Defines the git options that take their value as a separate argument.
 *
 * Git reads `-c name=value` and `-C path` as two arguments on the command line, so the argument
 * after one of them is its value and never the subcommand.
 */
const ValuedOptions: ReadonlySet<string> = new Set(['-C', '-c']);

const subcommandOf = (args: readonly string[]): string | undefined =>
  args.find(
    (arg, index) => !arg.startsWith('-') && (index === 0 || !ValuedOptions.has(args[index - 1])),
  );

const isSequence = (script: FakeGitScript): script is readonly [FakeGitStep, ...FakeGitStep[]] =>
  Array.isArray(script);

const describeCall = ({ args, cwd, tool }: FakeGitCall): string =>
  `${tool} ${args.join(' ')} in ${cwd}`;

const outputOf = ({ call, reply }: ScriptedReply): Buffer | string => {
  if (reply instanceof Error) {
    throw reply;
  }
  if (reply === null) {
    throw new Error(
      `FakeGit replied null to ${describeCall(call)}, which only gitOrNull and ghOrNull return`,
    );
  }
  return reply;
};

const outputOrNullOf = ({ reply }: ScriptedReply): null | string =>
  reply === null || reply instanceof Error ? null : reply.toString();

/**
 * Stands in for the git and gh runner, answering each call from replies scripted by subcommand and
 * recording every call.
 */
export class FakeGit {
  /**
   * Every call made so far, in order.
   */
  public get calls(): readonly FakeGitCall[] {
    return this.recorded;
  }

  private readonly recorded: FakeGitCall[] = [];
  private registrations: Registration[] = [];

  /**
   * Answers a `gh` call from the scripts, returning its output as text and throwing a scripted
   * error.
   */
  public gh(args: readonly string[], options: Runner.CommandOptions): string {
    return outputOf(this.reply('gh', args, options)).toString();
  }

  /**
   * Answers a `gh` call from the scripts, returning null for a null reply or a scripted error.
   */
  public ghOrNull(args: readonly string[], options: Runner.CommandOptions): null | string {
    return outputOrNullOf(this.reply('gh', args, options));
  }

  /**
   * Answers a `git` call from the scripts, returning its output as text and throwing a scripted
   * error.
   */
  public git(args: readonly string[], options: Runner.CommandOptions): string {
    return outputOf(this.reply('git', args, options)).toString();
  }

  /**
   * Answers a `git` call from the scripts, returning its output as bytes and throwing a scripted
   * error.
   */
  public gitBytes(args: readonly string[], options: Runner.ByteCommandOptions): Buffer {
    const output = outputOf(this.reply('git', args, options));
    return Buffer.isBuffer(output) ? output : Buffer.from(output);
  }

  /**
   * Answers a `git` call from the scripts, returning null for a null reply or a scripted error.
   */
  public gitOrNull(args: readonly string[], options: Runner.CommandOptions): null | string {
    return outputOrNullOf(this.reply('git', args, options));
  }

  /**
   * Registers the replies for a subcommand, narrowed by tool or by a predicate on the call.
   *
   * Where several registrations match a call, the latest one answers it.
   */
  public on(subcommand: string, script: FakeGitScript, options?: FakeGitReplyOptions): this {
    this.registrations.push({
      cursor: 0,
      steps: isSequence(script) ? script : [script],
      subcommand,
      tool: options?.tool,
      where: options?.where ?? (() => true),
    });
    return this;
  }

  /**
   * Clears the recorded calls and every registration.
   */
  public reset(): void {
    this.recorded.length = 0;
    this.registrations = [];
  }

  /**
   * Registers a hook that clears the fake before each test and then runs the given setup.
   */
  public resetBeforeEach(setup?: () => void): void {
    beforeEach(() => {
      this.reset();
      setup?.();
    });
  }

  public runCommand(): RunCommand {
    return ([command, ...args], { cwd }) => {
      if (command !== 'git' && command !== 'gh') {
        throw new Error(`FakeGit runs git and gh alone, and was asked to run ${command}`);
      }
      const { reply } = this.reply(command, args, { cwd });
      if (reply instanceof Error) {
        return {
          signal: null,
          status: reply.status ?? 1,
          stderr: reply.detail,
          stdout: reply.stdout,
        };
      }
      if (reply === null) {
        return { signal: null, status: 1, stderr: '', stdout: '' };
      }
      return { signal: null, status: 0, stderr: '', stdout: reply.toString() };
    };
  }

  /**
   * Returns the runner module with its git and gh functions replaced by this fake's.
   */
  public runnerModule(original: typeof Runner): typeof Runner {
    return {
      ...original,
      gh: (args, options) => this.gh(args, options),
      ghOrNull: (args, options) => this.ghOrNull(args, options),
      git: (args, options) => this.git(args, options),
      gitBytes: (args, options) => this.gitBytes(args, options),
      gitOrNull: (args, options) => this.gitOrNull(args, options),
    };
  }

  private reply(
    tool: Runner.Command,
    args: readonly string[],
    { cwd, input }: Runner.ByteCommandOptions,
  ): ScriptedReply {
    const call: FakeGitCall = { args, cwd, input: input?.toString(), tool };
    this.recorded.push(call);
    const subcommand = subcommandOf(args);
    const registration = this.registrations.findLast(
      candidate =>
        candidate.subcommand === subcommand &&
        (candidate.tool === undefined || candidate.tool === tool) &&
        candidate.where(call),
    );
    if (registration === undefined) {
      throw new Error(`FakeGit has no reply scripted for ${describeCall(call)}`);
    }
    const step = registration.steps[Math.min(registration.cursor, registration.steps.length - 1)];
    registration.cursor += 1;
    return { call, reply: typeof step === 'function' ? step(call) : step };
  }
}
