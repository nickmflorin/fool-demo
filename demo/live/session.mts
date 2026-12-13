import { spawn } from 'node:child_process';

import { z } from 'zod';

import type { Checkout } from './checkout.mts';
import type { Verdict } from './guard.mts';
import type { Masker } from './mask.mts';
import type { Told } from './session-view.mts';
import type { ReviewSize, SessionLevel } from './settings.mts';
import type {
  Options,
  PermissionResult,
  SDKUserMessage,
  query as startQuery,
} from '@anthropic-ai/claude-agent-sdk';
import type { ChildProcess } from 'node:child_process';

import { judgeCall } from './guard.mts';
import { SessionView } from './session-view.mts';
import { instructionsFor, levelEnvironment, sandboxOf, strangeSettingsIn } from './settings.mts';

export type Launch = typeof startQuery;

export interface LiveSessionOptions {
  /**
   * The folders of other sessions.
   */
  apart: readonly string[];
  /**
   * The session's own clone of the repository. The session starts once it is ready.
   */
  checkout: Checkout;
  /**
   * What has Claude Code run every command and hook confined.
   */
  confinement: Readonly<Record<string, string>>;
  developer: { id: string; name: string };
  environment: Readonly<Record<string, string>>;
  /**
   * The directories it may write to beside its checkout.
   */
  folders: readonly string[];
  /**
   * Starts the session: the Agent SDK's own function, or a stand-in that plays a recording.
   */
  launch: Launch;
  level: SessionLevel;
  masker: Masker;
  /**
   * Told each event of the session as it happens.
   */
  onTold: (told: readonly Told[]) => void;
  repository: string;
  reviews: ReviewSize;
  socket: string;
}

/**
 * Describes a question Claude waits on.
 */
export interface LiveQuestion {
  id: string;
  text: string;
}

export interface SessionUsage {
  /**
   * What the tokens would cost at API prices, as Claude Code estimates it, in dollars.
   */
  estimate: number;
  /**
   * The share of the plan's weekly limit used by everything on the account, as last reported.
   */
  weekly: null | number;
}

interface WaitingQuestion extends LiveQuestion {
  options: readonly string[];
  resolve: (answer: string) => void;
}

const QuestionsSchema = z.object({
  questions: z.array(
    z.object({
      options: z.array(z.object({ description: z.string().optional(), label: z.string() })),
      question: z.string(),
    }),
  ),
});

const CallSchema = z
  .object({ tool_input: z.record(z.string(), z.unknown()), tool_name: z.string() })
  .transform((call): [tool: string, input: Record<string, unknown>] => [
    call.tool_name,
    call.tool_input,
  ]);

const UsageSchema = z.union([
  z.object({ total_cost_usd: z.number(), type: z.literal('result') }),
  z.object({
    rate_limit_info: z.object({
      unifiedWindows: z.object({ seven_day: z.object({ utilization: z.number() }) }),
    }),
    type: z.literal('rate_limit_event'),
  }),
]);

/**
 * Defines the tools a live session is started without, so it never reaches for what the guard would
 * refuse.
 */
const RemovedTools = [
  'Artifact',
  'CronCreate',
  'ListAgents',
  'PushNotification',
  'RemoteTrigger',
  'ScheduleWakeup',
  'SendToProject',
  'WebFetch',
  'WebSearch',
];

const refusalOf = ({ reason }: Extract<Verdict, { allowed: false }>): string =>
  `Not in this demo: ${reason}.`;

/**
 * Defines how everything the demo passes on opens, so a session never takes it for the developer's
 * word where one is needed.
 */
export const NotTheDeveloper = '[News from GitHub, not the developer speaking.]';

/**
 * Defines how it ends, so that news does not take the place of what the session was doing.
 */
const GoOn = 'Then go on with whatever the developer asked for that is not done yet.';

const Recommended = /\(recommended\)/i;
const Declines = /^(?:not now|no\b|don['’]t|do not|ignore|skip|leave|hold|later|never)/i;

/**
 * Runs one developer's real Claude session. It starts when it is made and waits for the
 * developer's first words. Everything it says and does is masked, then told as the events a
 * simulated session emits.
 */
export class LiveSession {
  /**
   * Why the session ended before it was stopped, or null.
   */
  public get problem(): null | string {
    return this.#problem;
  }

  public get questions(): readonly LiveQuestion[] {
    return this.#questions.map(({ id, text }) => ({ id, text }));
  }

  public get usage(): SessionUsage {
    return this.#usage;
  }
  readonly #abort = new AbortController();
  #child: ChildProcess | null = null;
  readonly #inbox: string[] = [];
  readonly #options: LiveSessionOptions;
  #over = false;
  #problem: null | string = null;
  #questionCount = 0;
  #questions: WaitingQuestion[] = [];
  #usage: SessionUsage = { estimate: 0, weekly: null };
  readonly #view: SessionView;

  private constructor(options: LiveSessionOptions) {
    this.#options = options;
    this.#view = SessionView.of(options.developer, {
      checkout: options.checkout.path,
      model: options.level.model,
    });
  }

  public static start(options: LiveSessionOptions): LiveSession {
    const session = new LiveSession(options);
    void session.#run();
    return session;
  }

  /**
   * Answers a question. Words are passed on as they are; without any, yes takes what Claude
   * recommends and no takes the option that declines.
   */
  public answer(id: string, isYes: boolean, words = ''): void {
    const question = this.#questions.find(entry => entry.id === id);
    if (question === undefined) {
      return;
    }
    const chosen = isYes
      ? (question.options.find(option => Recommended.test(option)) ?? question.options.at(0))
      : (question.options.find(option => Declines.test(option)) ?? 'No, not now.');
    const answer = words.trim() === '' ? (chosen ?? 'Yes.') : words.trim();
    this.#questions = this.#questions.filter(entry => entry !== question);
    this.#tell([
      {
        body: {
          answer: answer.replace(Recommended, '').trim(),
          developer: this.#options.developer.id,
          id,
          kind: 'chat.answered',
        },
        source: 'sessions',
      },
    ]);
    question.resolve(answer);
  }

  /**
   * Kills the session and everything it started, at once. It is what is left to do where the
   * process that holds the session is ending.
   */
  public kill(): void {
    this.#over = true;
    const pid = this.#child?.pid;
    if (pid !== undefined) {
      try {
        process.kill(-pid, 'SIGKILL');
      } catch {
        // It has ended already.
      }
    }
  }

  /**
   * Passes on something that happened on GitHub, which the developer did not type.
   */
  public notify(text: string, note: string): void {
    this.#tell(this.#view.notice(note));
    this.#inbox.push(`${NotTheDeveloper} ${text} ${GoOn}`);
    this.#wake();
  }

  public say(text: string): void {
    this.#tell(this.#view.prompt(text));
    this.#inbox.push(text);
    this.#wake();
  }

  /**
   * Ends the session, its agents and its commands.
   */
  public async stop(): Promise<void> {
    this.#over = true;
    this.#abort.abort();
    this.#wake();
    const child = this.#child;
    if (child?.pid === undefined || child.exitCode !== null || child.signalCode !== null) {
      return;
    }
    const ended = new Promise<void>(resolve => {
      child.once('exit', () => {
        resolve();
      });
    });
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      // It has ended already.
    }
    const timer = setTimeout(() => {
      this.kill();
    }, 4000);
    await ended;
    clearTimeout(timer);
    // What it started can outlive it, since it all shares one process group.
    this.kill();
  }

  async #ask(input: Record<string, unknown>): Promise<PermissionResult> {
    const { questions } = QuestionsSchema.parse(input);
    const answers: Record<string, string> = {};
    for (const { options, question } of questions) {
      answers[question] = await new Promise<string>(resolve => {
        this.#questionCount += 1;
        const id = `${this.#options.developer.id}:q${String(this.#questionCount)}`;
        const text = this.#options.masker.text(
          [question, ...options.map(({ label }, index) => `${String(index + 1)}. ${label}`)].join(
            '\n',
          ),
        );
        this.#questions.push({ id, options: options.map(({ label }) => label), resolve, text });
        this.#tell([
          {
            body: {
              choices: ['y', 'n'],
              developer: this.#options.developer.id,
              id,
              kind: 'chat.question',
              prompt: text,
            },
            source: 'sessions',
          },
        ]);
      });
    }
    return { behavior: 'allow', updatedInput: { ...input, answers } };
  }

  /**
   * Runs the session to its end, telling each message of it.
   */
  async #listen(): Promise<void> {
    const timer = setTimeout(() => {
      this.#problem = 'The session reached its time limit.';
      void this.stop();
    }, this.#options.level.minutes * 60_000);
    try {
      const messages = this.#options.launch({
        options: this.#queryOptions(),
        prompt: this.#prompts(),
      });
      for await (const message of messages) {
        this.#reportUsage(message);
        this.#tell(this.#view.take(message));
      }
      if (!this.#over) {
        this.#problem = 'The session ended by itself.';
      }
    } catch (error) {
      if (!this.#over) {
        this.#problem = `The session ended: ${this.#options.masker.text(String(error))}`;
      }
    } finally {
      clearTimeout(timer);
      this.#over = true;
    }
  }

  async *#prompts(): AsyncGenerator<SDKUserMessage> {
    for (;;) {
      const content = this.#inbox.shift();
      if (content !== undefined) {
        yield { message: { content, role: 'user' }, parent_tool_use_id: null, type: 'user' };
      } else if (this.#over) {
        return;
      } else {
        await new Promise<void>(resolve => {
          this.#wake = resolve;
        });
      }
    }
  }

  #queryOptions(): Options {
    const folders = [this.#options.checkout.path, ...this.#options.folders];

    const judge = (tool: string, input: Readonly<Record<string, unknown>>) => {
      const strange = strangeSettingsIn(this.#options.checkout.path);
      return strange === null
        ? judgeCall(tool, input, {
            agents: this.#view.agents,
            folders,
            repository: this.#options.repository,
          })
        : { allowed: false as const, reason: `${strange} is not as the repository has it` };
    };
    return {
      abortController: this.#abort,
      canUseTool: async (tool, input) => {
        if (tool === 'AskUserQuestion') {
          return this.#ask(input);
        }
        const verdict = judge(tool, input);
        return verdict.allowed
          ? { behavior: 'allow', updatedInput: input }
          : { behavior: 'deny', message: refusalOf(verdict) };
      },
      cwd: this.#options.checkout.path,
      disallowedTools: RemovedTools,
      env: {
        ...this.#options.environment,
        ...levelEnvironment(this.#options.level),
        ...this.#options.confinement,
        CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
        // cspell:ignore CLAUDEAI -- the variable is Claude Code's own.
        ENABLE_CLAUDEAI_MCP_SERVERS: 'false',
      },
      forwardSubagentText: true,
      hooks: {
        PreToolUse: [
          {
            hooks: [
              async call => {
                const verdict = judge(...CallSchema.parse(call));
                return Promise.resolve(
                  verdict.allowed
                    ? {}
                    : {
                        hookSpecificOutput: {
                          hookEventName: 'PreToolUse',
                          permissionDecision: 'deny',
                          permissionDecisionReason: `${refusalOf(verdict)} Carry on another way.`,
                        },
                      },
                );
              },
            ],
          },
        ],
      },
      includeHookEvents: true,
      mcpServers: {},
      model: this.#options.level.model,
      permissionMode: 'default',
      sandbox: sandboxOf({
        apart: this.#options.apart,
        folders,
        socket: this.#options.socket,
      }),
      // Given here too, where no settings file of the checkout can change it.
      settings: { env: { ...this.#options.confinement } },
      settingSources: ['project', 'local'],
      spawnClaudeCodeProcess: ({ args, command, cwd, env }) => {
        // A group of its own, so that ending it ends every command it started.
        const child = spawn(command, args, {
          cwd,
          detached: true,
          env,
          stdio: ['pipe', 'pipe', 'ignore'],
        });
        this.#child = child;
        return child;
      },
      strictMcpConfig: true,
      systemPrompt: {
        append: instructionsFor(this.#options.reviews),
        preset: 'claude_code',
        type: 'preset',
      },
    };
  }

  #reportUsage(message: unknown): void {
    const read = UsageSchema.safeParse(message);
    if (!read.success) {
      return;
    }
    switch (read.data.type) {
      case 'rate_limit_event':
        this.#usage = {
          ...this.#usage,
          weekly: read.data.rate_limit_info.unifiedWindows.seven_day.utilization,
        };
        break;
      case 'result':
        this.#usage = { ...this.#usage, estimate: read.data.total_cost_usd };
    }
  }

  async #run(): Promise<void> {
    try {
      await this.#options.checkout.ready;
    } catch {
      this.#problem = `The checkout of ${this.#options.developer.name} could not be made ready.`;
      return;
    }
    if (!this.#over) {
      await this.#listen();
    }
  }

  #tell(told: readonly Told[]): void {
    if (told.length > 0) {
      this.#options.onTold(this.#options.masker.value([...told]));
    }
  }

  #wake = (): void => undefined;
}
