import { z } from 'zod';

import {
  AgentEffort,
  AgentEfforts,
  AgentEffortsAll,
  AgentModel,
  AgentModels,
} from '../../config/agents.mts';

import { AgentTierSet } from './agent-tier-set.mts';

/**
 * Defines the `hooks` block the harness reads, from a settings file or an agent's frontmatter:
 * every event mapped to the matcher groups registered at it.
 *
 * A hook entry with no type, or type `command`, must carry a command string, while an entry whose
 * type is `agent`, `http`, `mcp_tool` or `prompt` may omit it. A command hook with a typo such as
 * `comand` therefore fails parsing, where an optional command had let it parse and be silently
 * dropped, and a developer's own prompt, agent or http hooks still parse.
 */
export const HooksBlockSchema = z.record(
  z.string(),
  z.array(
    z.object({
      hooks: z.array(
        z.union([
          z.object({
            command: z.string(),
            if: z.string().optional(),
            timeout: z.number().optional(),
            type: z.literal('command').optional(),
          }),
          z.object({
            if: z.string().optional(),
            timeout: z.number().optional(),
            type: z.enum(['agent', 'http', 'mcp_tool', 'prompt']),
          }),
        ]),
      ),
      matcher: z.string().optional(),
    }),
  ),
);

/**
 * Defines the tool call a `PreToolUse` payload carries, as the harness sends it.
 */
export const ToolCallSchema = z.object({ tool_input: z.unknown(), tool_name: z.string() });

/**
 * Defines the input of a Bash tool call, as the harness sends it.
 */
export const BashInputSchema = z.object({ command: z.string() });

export const SettingsFileSchema = z
  .object({
    env: z.record(z.string(), z.string()).optional(),
    hooks: HooksBlockSchema.optional(),
    worktree: z
      .object({ sparsePaths: z.array(z.string()).optional() })
      .passthrough()
      .optional(),
  })
  .passthrough();

const Colors = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'cyan'] as const;

const MemoryScopes = ['user', 'project', 'local'] as const;

const PermissionModes = [
  'default',
  'acceptEdits',
  'auto',
  'dontAsk',
  'bypassPermissions',
  'plan',
  'manual',
] as const;

const UnknownKeyReason = 'which is neither a documented Claude Code subagent key nor `models`';

const AliasOnlyReason =
  '`inherit` and a full model ID are refused, since `models` is keyed by alias';

const expecting = (expected: string): z.RawCreateParams => ({
  errorMap: issue => ({
    message:
      issue.code === z.ZodIssueCode.invalid_type && issue.received === z.ZodParsedType.undefined
        ? 'is required'
        : `must be ${expected}`,
  }),
});

const ToolListSchema = z.union(
  [z.string(), z.array(z.string())],
  expecting('a comma-separated string or a list of tool names'),
);

const EffortLevelSchema = z.nativeEnum(
  AgentEffort,
  expecting(`an effort level: ${AgentEfforts.join(', ')}`),
);

const EffortLevelsSchema = z
  .array(EffortLevelSchema, expecting('a list of effort levels'))
  .min(1, { message: 'must list at least one effort level' })
  .superRefine((levels, context) => {
    const seen = new Set<AgentEffort>();
    levels.forEach((level, index) => {
      if (seen.has(level)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: `repeats \`${level}\``,
          path: [index],
        });
      } else {
        seen.add(level);
      }
    });
    if (seen.size === AgentEfforts.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: `names every effort level, which is written \`${AgentEffortsAll}\``,
        path: [],
      });
    }
  });

const LevelsOrAllForm = `\`${AgentEffortsAll}\` or a list of effort levels`;

const expectingLevelsOrAll: z.ZodErrorMap = (_issue, context) => {
  if (context.data === undefined) {
    return { message: 'is required' };
  }
  if (context.data === null) {
    return { message: `is blank, so write ${LevelsOrAllForm}` };
  }
  return { message: `must be ${LevelsOrAllForm}: ${AgentEfforts.join(', ')}` };
};

const NeitherLevelsNorAllSchema = z.never({ errorMap: expectingLevelsOrAll });

const EffortLevelsOrAllSchema = z.unknown().transform((value, context): AgentEffort[] => {
  if (value === AgentEffortsAll) {
    return AgentEfforts;
  }
  const parsed = (Array.isArray(value) ? EffortLevelsSchema : NeitherLevelsNorAllSchema).safeParse(
    value,
  );
  if (parsed.success) {
    return parsed.data;
  }
  parsed.error.issues.forEach(issue => context.addIssue({ ...issue, fatal: true }));
  return z.NEVER;
});

const TierModelsSchema = z
  .record(
    z.nativeEnum(AgentModel, expecting(`a model alias: ${AgentModels.join(', ')}`)),
    EffortLevelsOrAllSchema,
    expecting('a map from model alias to its effort levels'),
  )
  .refine(models => Object.keys(models).length > 0, { message: 'must name at least one model' });

const AgentFrontMatterObjectSchema = z.object(
  {
    autoCompactWindow: z
      .number(expecting('a whole number from 100000 to 1000000'))
      .int()
      .min(100_000)
      .max(1_000_000)
      .optional(),
    background: z.boolean(expecting('true or false')).optional(),
    color: z.enum(Colors, expecting(`one of ${Colors.join(', ')}`)).optional(),
    description: z.string(expecting('a string')),
    disallowedTools: ToolListSchema.optional(),
    effort: EffortLevelSchema,
    experimental: z.record(z.string(), z.unknown(), expecting('a map')).optional(),
    hooks: HooksBlockSchema.optional(),
    initialPrompt: z.string(expecting('a string')).optional(),
    isolation: z.enum(['worktree'], expecting('worktree')).optional(),
    maxTurns: z.number(expecting('a positive whole number')).int().positive().optional(),
    mcpServers: z
      .union(
        [z.array(z.unknown()), z.record(z.string(), z.unknown())],
        expecting('a list or a map of MCP servers'),
      )
      .optional(),
    memory: z.enum(MemoryScopes, expecting(`one of ${MemoryScopes.join(', ')}`)).optional(),
    model: z.nativeEnum(
      AgentModel,
      expecting(`a model alias, one of ${AgentModels.join(', ')}; ${AliasOnlyReason}`),
    ),
    models: TierModelsSchema,
    name: z.string(expecting('a string')),
    omitClaudeMd: z.boolean(expecting('true or false')).optional(),
    permissionMode: z
      .enum(PermissionModes, expecting(`one of ${PermissionModes.join(', ')}`))
      .optional(),
    skills: z.array(z.string(), expecting('a list of skill names')).optional(),
    tools: ToolListSchema.optional(),
  },
  {
    errorMap: (issue, context) => ({
      message:
        issue.code === z.ZodIssueCode.unrecognized_keys
          ? `carries ${issue.keys.map(key => `\`${key}\``).join(', ')}, ${UnknownKeyReason}`
          : context.defaultError,
    }),
  },
);

/**
 * Defines an agent definition's frontmatter as `.claude/agents/` holds it, with the `models` that
 * declares the pairs its calls may run on.
 *
 * The schema refuses a key it does not list, because Claude Code ignores an unknown frontmatter key
 * silently, so a stray key such as `maxEffort` would otherwise change nothing and go unseen.
 */
export const AgentFrontMatterSchema = AgentFrontMatterObjectSchema.strict().superRefine(
  ({ effort, model, models }, context) => {
    if (!new AgentTierSet({ models }).admits({ effort, model })) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: `pins ${model} at ${effort}, a pair its \`models\` does not admit`,
        path: [],
      });
    }
  },
);

/**
 * Defines the `name` and `hooks` of an agent definition's frontmatter, read without the checks
 * {@link AgentFrontMatterSchema} applies to every other key.
 */
export const AgentHooksFrontMatterSchema = AgentFrontMatterObjectSchema.pick({
  hooks: true,
  name: true,
}).passthrough();

const NonBlank = /\S/;

const PinnedCommitSha = /^[0-9a-f]{40}$/;

/**
 * Defines a vendored skill's `metadata.json` as far as it pins the skill's upstream.
 */
export const SkillMetadataSchema = z.object({
  upstream: z.object({
    path: z.string().regex(NonBlank),
    pinnedCommit: z.string().regex(PinnedCommitSha),
    repository: z.string().regex(NonBlank),
  }),
});
