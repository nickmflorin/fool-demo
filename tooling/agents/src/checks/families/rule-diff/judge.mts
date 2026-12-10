import { z } from 'zod';
import type { RuleDiffFileTask, RuleDiffJudgement } from '@tooling/monorepo/model';
import { RuleDiffFileJudge, RuleDiffJudgementKind } from '@tooling/monorepo/model';

import { HeadlessClaude } from '../../../claude.mts';

import { RuleDiffReplySchema } from './schema.mts';

/**
 * Defines the environment variable that marks a process as one a rule-diff pass started.
 */
export const RuleDiffGuardVariable = 'RULE_DIFF_PASS';

/**
 * Checks whether an environment marks its process as one a rule-diff pass started.
 */
export const isInsideRuleDiffPass = (env: NodeJS.ProcessEnv): boolean =>
  env[RuleDiffGuardVariable] === '1';

/**
 * Defines a launcher that runs the model process with the given arguments and settles once it
 * exits.
 */
export type RuleDiffSpawner = HeadlessClaude['run'];

/**
 * Defines the settings a {@link RuleDiffJudge} is built with.
 */
export interface RuleDiffJudgeOptions {
  readonly env: NodeJS.ProcessEnv;
  readonly spawner?: RuleDiffSpawner;
  readonly timeoutMs: number;
}

const ParsedJsonKind = Object.freeze({ Invalid: 'invalid', Parsed: 'parsed' } as const);

type ParsedJson =
  | { readonly kind: typeof ParsedJsonKind.Invalid; readonly value?: never }
  | { readonly kind: typeof ParsedJsonKind.Parsed; readonly value: unknown };

const JudgeChildEnv = Object.freeze({ [RuleDiffGuardVariable]: '1' } as const);

const ClaudeArguments = [
  '-p',
  '--output-format',
  'json',
  '--model',
  'haiku',
  '--safe-mode',
  '--no-session-persistence',
  '--tools',
  '',
] as const;

const FencedReply = /^```(?:json)?\s*([\s\S]*?)\s*```$/;

const HeadlessEnvelopeSchema = z.object({
  duration_ms: z.number(),
  is_error: z.boolean(),
  result: z.string(),
  total_cost_usd: z.number(),
  usage: z.object({
    cache_creation_input_tokens: z.number().default(0),
    cache_read_input_tokens: z.number().default(0),
    input_tokens: z.number(),
    output_tokens: z.number(),
  }),
});

const parseJson = (text: string): ParsedJson => {
  try {
    return { kind: ParsedJsonKind.Parsed, value: JSON.parse(text) };
  } catch (error: unknown) {
    /* istanbul ignore else -- JSON.parse of a string throws only a SyntaxError, so the other path
       is unreachable by construction. */
    if (error instanceof SyntaxError) {
      return { kind: ParsedJsonKind.Invalid };
    }
    /* istanbul ignore next -- JSON.parse of a string throws a SyntaxError and nothing else, so this
       rethrow is unreachable by construction; it stays for as long as the catch narrows to it. */
    throw error;
  }
};

const readJudgement = (
  stdout: string,
  expected: Pick<RuleDiffFileTask, 'path' | 'rules'>,
): RuleDiffJudgement => {
  const envelope = parseJson(stdout);
  if (envelope.kind === ParsedJsonKind.Invalid) {
    return {
      kind: RuleDiffJudgementKind.Unavailable,
      reason: 'claude printed output that is not JSON',
    };
  }
  const { data, success } = HeadlessEnvelopeSchema.safeParse(envelope.value);
  if (!success) {
    return {
      kind: RuleDiffJudgementKind.Unavailable,
      reason: 'claude printed an unexpected output shape',
    };
  }
  if (data.is_error) {
    return {
      kind: RuleDiffJudgementKind.Unavailable,
      reason: `claude reported an error: ${data.result}`,
    };
  }
  const text = data.result.trim();
  const reply = parseJson(FencedReply.exec(text)?.at(1) ?? text);
  if (reply.kind === ParsedJsonKind.Invalid) {
    return { kind: RuleDiffJudgementKind.Unavailable, reason: 'the model reply is not JSON' };
  }
  const parsedReply = RuleDiffReplySchema.safeParse(reply.value);
  if (!parsedReply.success) {
    return {
      kind: RuleDiffJudgementKind.Unavailable,
      reason: 'the model reply does not match the schema',
    };
  }
  const { dropped, violations } = RuleDiffFileJudge.screen(parsedReply.data.violations, expected);
  return {
    dropped,
    kind: RuleDiffJudgementKind.Judged,
    usage: {
      costUsd: data.total_cost_usd,
      durationMs: data.duration_ms,
      inputTokens:
        data.usage.input_tokens +
        data.usage.cache_creation_input_tokens +
        data.usage.cache_read_input_tokens,
      outputTokens: data.usage.output_tokens,
    },
    violations,
  };
};

/**
 * Judges a rule-diff prompt through a model, under a timeout that a call may shorten but never
 * lengthen past the judge's own, and reads the model's reply as a {@link RuleDiffJudgement}
 * screened through {@link RuleDiffFileJudge.screen}.
 */
export class RuleDiffJudge {
  readonly #env: NodeJS.ProcessEnv;
  readonly #spawner: RuleDiffSpawner;
  readonly #timeoutMs: number;

  private constructor(env: NodeJS.ProcessEnv, spawner: RuleDiffSpawner, timeoutMs: number) {
    this.#env = env;
    this.#spawner = spawner;
    this.#timeoutMs = timeoutMs;
  }

  public static of({ env, spawner, timeoutMs }: RuleDiffJudgeOptions): RuleDiffJudge {
    const claude = HeadlessClaude.of();
    return new RuleDiffJudge(
      env,
      spawner ?? ((args, options) => claude.run(args, options)),
      timeoutMs,
    );
  }

  public judge(
    prompt: string,
    expected: Pick<RuleDiffFileTask, 'path' | 'rules'>,
    timeoutMs = this.#timeoutMs,
  ): Promise<RuleDiffJudgement> {
    return this.#spawner(ClaudeArguments, {
      env: { ...this.#env, ...JudgeChildEnv },
      input: prompt,
      timeoutMs: Math.max(1, Math.floor(Math.min(timeoutMs, this.#timeoutMs))),
    }).then(
      (outcome): RuleDiffJudgement =>
        outcome.status === 0
          ? readJudgement(outcome.stdout, expected)
          : {
              kind: RuleDiffJudgementKind.Unavailable,
              reason: `claude exited with status ${outcome.status}: ${outcome.stderr.trim()}`,
            },
      (error: unknown): RuleDiffJudgement => ({
        kind: RuleDiffJudgementKind.Unavailable,
        reason: error instanceof Error ? error.message : 'claude could not be run',
      }),
    );
  }
}
