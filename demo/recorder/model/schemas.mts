import { z } from 'zod';
import { AgentsJsonSessionState, BranchCoordinationEventKind } from '@tooling/monorepo/model';

import { RecordedRunLabel, RunCheckName, RunStage, RunStation } from '../config/run-recording.mts';

import {
  ActivityPhase,
  ActivityRecordType,
  GuardDecision,
  HookOutcomeDecision,
  PullRequestChecksState,
  PullRequestReviewState,
  RecordedCheckState,
  RunEventKind,
  RunEventSource,
  RunStageStatus,
} from './constants.mts';

const TimeSchema = z.string().datetime({ precision: 3 });
const NumberSchema = z.number().int().positive();
const CountSchema = z.number().int().nonnegative();
const AgentIdSchema = z.string().min(1);

const CodeStageSchema = z.enum(['write-gate', 'after-write', 'stop', 'commit', 'push', 'ci']);
const FindingToolSchema = z.enum([
  'prettier',
  'eslint',
  'cspell',
  'typescript',
  'jsdoc',
  'tests',
  'rules',
  'validators',
]);

/**
 * Describes the code-generation events: a write landing or held, a finding a stage raised and the
 * fix that cleared it, and a check at a stage. `injected` and `defect` say whether the trouble
 * injector planted the finding, beside the control contract's fields.
 */
const CodeEventSchemas = [
  z
    .object({
      agentId: AgentIdSchema,
      file: z.string(),
      kind: z.literal(RunEventKind.CodeWritten),
      lines: CountSchema,
      stage: z.enum(['held', 'written']),
      tool: z.enum(['Write', 'Edit']),
    })
    .strict(),
  z
    .object({
      agentId: AgentIdSchema.nullable(),
      defect: z.string().optional(),
      file: z.string(),
      id: z.string(),
      injected: z.boolean(),
      kind: z.literal(RunEventKind.FindingRaised),
      line: CountSchema,
      message: z.string(),
      rule: z.string(),
      severity: z.enum(['error', 'warning']),
      stage: CodeStageSchema,
      tool: FindingToolSchema,
    })
    .strict(),
  z
    .object({
      agentId: AgentIdSchema.nullable(),
      by: z.enum(['formatter', 'autofix', 'agent']),
      id: z.string(),
      injected: z.boolean(),
      kind: z.literal(RunEventKind.FindingFixed),
      stage: z.enum(['after-write', 'stop', 'commit', 'push', 'ci']),
    })
    .strict(),
] as const;

/**
 * Describes one code-generation event as the trouble tap hands it to the activity log, before the
 * session it belongs to names the lead agent.
 */
export const CodeEventRecordBodySchema = z.discriminatedUnion('kind', [
  CodeEventSchemas[0].extend({ agentId: AgentIdSchema.nullable() }),
  CodeEventSchemas[1],
  CodeEventSchemas[2],
  z
    .object({
      agentId: AgentIdSchema.nullable(),
      check: z.nativeEnum(RunCheckName),
      detail: z.string().optional(),
      file: z.string().optional(),
      kind: z.literal(RunEventKind.CheckRun),
      pullRequest: NumberSchema.nullable(),
      stage: CodeStageSchema,
      state: z.nativeEnum(RecordedCheckState),
    })
    .strict(),
]);

const ActivityBaseSchema = z.object({
  agentId: AgentIdSchema.nullable(),
  agentType: z.string().min(1).nullable(),
  at: TimeSchema,
  session: z.string().min(1),
});

/**
 * Describes one record a hook appends to the activity log.
 */
export const ActivityRecordSchema = z.discriminatedUnion('type', [
  ActivityBaseSchema.extend({
    cwd: z.string(),
    launch: z
      .object({
        agentType: z.string(),
        description: z.string(),
        model: z.string().nullable(),
        prompt: z.string(),
      })
      .nullable(),
    phase: z.enum([ActivityPhase.Pre, ActivityPhase.Post, ActivityPhase.Failed]),
    target: z.string(),
    tool: z.string().min(1),
    type: z.literal(ActivityRecordType.Tool),
  }),
  ActivityBaseSchema.extend({
    phase: z.enum([ActivityPhase.Start, ActivityPhase.Stop]),
    transcript: z.string().nullable(),
    type: z.literal(ActivityRecordType.Agent),
  }),
  ActivityBaseSchema.extend({
    model: z.string().nullable(),
    phase: z.enum([ActivityPhase.Start, ActivityPhase.End]),
    transcript: z.string().nullable(),
    type: z.literal(ActivityRecordType.Session),
  }),
  ActivityBaseSchema.extend({
    decision: z.nativeEnum(HookOutcomeDecision),
    file: z.string().nullable(),
    hook: z.string().min(1),
    rules: z.array(z.string().min(1)).readonly(),
    summary: z.string(),
    tool: z.string().nullable(),
    type: z.literal(ActivityRecordType.Hook),
  }),
  ActivityBaseSchema.extend({
    chosen: z.string(),
    question: z.string(),
    type: z.literal(ActivityRecordType.Decision),
  }),
  ActivityBaseSchema.extend({
    pullRequests: z.array(NumberSchema).readonly(),
    question: z.string(),
    reason: z.string(),
    type: z.literal(ActivityRecordType.Parked),
  }),
  ActivityBaseSchema.extend({
    event: CodeEventRecordBodySchema,
    type: z.literal(ActivityRecordType.Code),
  }),
  z.object({
    at: TimeSchema,
    check: z.nativeEnum(RunCheckName),
    cwd: z.string(),
    detail: z.string().nullable(),
    state: z.nativeEnum(RecordedCheckState),
    type: z.literal(ActivityRecordType.Check),
  }),
]);

/**
 * Describes the marker file that says a run is being recorded.
 */
export const RecordingMarkerSchema = z.object({
  log: z.string().min(1),
  pid: NumberSchema,
  startedAt: TimeSchema,
});

const AgentEventSchema = z.object({ agentId: AgentIdSchema });

/**
 * Describes the body of one run event, as the dashboard reads it.
 */
export const RunEventBodySchema = z.discriminatedUnion('kind', [
  z
    .object({
      agentCap: CountSchema,
      kind: z.literal(RunEventKind.RunStarted),
      label: z.literal(RecordedRunLabel),
      product: z.string(),
      runDate: z.string().date(),
      scenario: z.string(),
      session: z.string(),
      teammate: z.string(),
      you: z.string(),
    })
    .strict(),
  z
    .object({
      author: z.string(),
      issue: NumberSchema,
      kind: z.literal(RunEventKind.IssueState),
      labels: z.array(z.string()),
      pullRequest: NumberSchema.nullable(),
      state: z.enum(['open', 'closed']),
      title: z.string(),
    })
    .strict(),
  z
    .object({
      author: z.string(),
      base: z.string(),
      behindBase: CountSchema.nullable(),
      checks: z.nativeEnum(PullRequestChecksState),
      children: z.array(NumberSchema),
      conflict: z.string(),
      head: z.string(),
      isDraft: z.boolean(),
      isOwn: z.boolean(),
      issue: NumberSchema.nullable(),
      kind: z.literal(RunEventKind.PullRequestState),
      leftOpen: z.boolean(),
      merged: z.boolean(),
      pullRequest: NumberSchema,
      review: z.nativeEnum(PullRequestReviewState),
      title: z.string(),
      unresolvedThreads: CountSchema,
    })
    .strict(),
  z
    .object({
      actor: z.literal('agent'),
      kind: z.literal(RunEventKind.PullRequestStage),
      operation: z.nativeEnum(RunStage),
      progress: z.number().min(0).max(1),
      pullRequest: NumberSchema,
      queuePosition: NumberSchema.nullable(),
      status: z.nativeEnum(RunStageStatus),
      step: z.string(),
      text: z.string(),
      writer: z.string().nullable(),
    })
    .strict(),
  z
    .object({
      branch: z.string(),
      detail: z.record(z.unknown()),
      event: z.nativeEnum(BranchCoordinationEventKind),
      kind: z.literal(RunEventKind.Ledger),
      session: z.string(),
    })
    .strict(),
  AgentEventSchema.extend({
    agentType: z.string(),
    description: z.string(),
    issue: NumberSchema.nullable(),
    kind: z.literal(RunEventKind.AgentLaunched),
    model: z.string(),
    pullRequest: NumberSchema.nullable(),
  }).strict(),
  AgentEventSchema.extend({
    kind: z.literal(RunEventKind.AgentActivity),
    target: z.string(),
    tool: z.string(),
  }).strict(),
  AgentEventSchema.extend({
    kind: z.literal(RunEventKind.AgentFinished),
    status: z.enum(['completed', 'stopped', 'failed']),
    tokensRead: CountSchema.nullable(),
    wallSeconds: CountSchema,
  }).strict(),
  AgentEventSchema.extend({
    issue: NumberSchema.nullable(),
    kind: z.literal(RunEventKind.AgentMoved),
    pullRequest: NumberSchema.nullable(),
    station: z.nativeEnum(RunStation),
  }).strict(),
  z
    .object({
      agentId: AgentIdSchema.nullable(),
      hooksFired: CountSchema,
      kind: z.literal(RunEventKind.Metrics),
      rulesRead: CountSchema,
      tokens: CountSchema,
      toolCalls: CountSchema,
    })
    .strict(),
  AgentEventSchema.extend({ kind: z.literal(RunEventKind.AgentSaid), text: z.string() }).strict(),
  AgentEventSchema.extend({
    kind: z.literal(RunEventKind.AgentProgress),
    state: z.string(),
    step: CountSchema,
    steps: CountSchema,
  }).strict(),
  AgentEventSchema.extend({
    file: z.string(),
    kind: z.literal(RunEventKind.GateHeld),
    rules: z.array(z.object({ id: z.string(), title: z.string() }).strict()),
  }).strict(),
  AgentEventSchema.extend({
    kind: z.literal(RunEventKind.RuleRead),
    rule: z.string(),
    title: z.string(),
  }).strict(),
  AgentEventSchema.extend({
    file: z.string(),
    kind: z.literal(RunEventKind.GateReleased),
  }).strict(),
  z
    .object({
      agentId: AgentIdSchema.nullable(),
      check: z.nativeEnum(RunCheckName),
      detail: z.string().optional(),
      file: z.string().optional(),
      kind: z.literal(RunEventKind.CheckRun),
      pullRequest: NumberSchema.nullable(),
      stage: CodeStageSchema.optional(),
      state: z.nativeEnum(RecordedCheckState),
    })
    .strict(),
  ...CodeEventSchemas,
  z
    .object({
      agentId: AgentIdSchema.nullable(),
      kind: z.literal(RunEventKind.FixApplied),
      pullRequest: NumberSchema.nullable(),
      what: z.string(),
    })
    .strict(),
  z
    .object({
      agentId: AgentIdSchema.nullable(),
      kind: z.literal(RunEventKind.Unattended),
      what: z.string(),
    })
    .strict(),
  z
    .object({
      agentId: AgentIdSchema.nullable(),
      decision: z.nativeEnum(GuardDecision),
      hook: z.string(),
      kind: z.literal(RunEventKind.Guard),
      summary: z.string(),
      tool: z.string(),
    })
    .strict(),
  z
    .object({
      by: z.literal('autopilot'),
      chosen: z.string(),
      kind: z.literal(RunEventKind.Decision),
      question: z.string(),
    })
    .strict(),
  z
    .object({
      kind: z.literal(RunEventKind.SessionState),
      name: z.string(),
      session: z.string(),
      state: z.nativeEnum(AgentsJsonSessionState),
    })
    .strict(),
  z.object({ kind: z.literal(RunEventKind.RunFinished) }).strict(),
]);

/**
 * Describes the fields every line of a run's event log carries beside its kind's own.
 */
export const RunEventEnvelopeSchema = z
  .object({ at: TimeSchema, seq: CountSchema, source: z.nativeEnum(RunEventSource) })
  .strict();

const GitHubActorSchema = z.object({ login: z.string() }).nullable();

/**
 * Describes one pull request as the run's read of GitHub returns it.
 */
export const RunPullRequestNodeSchema = z.object({
  author: GitHubActorSchema,
  baseRefName: z.string(),
  /**
   * The state of the checks on the pull request's head commit, or null where it has none.
   */
  checks: z.string().nullable(),
  closingIssuesReferences: z.object({ nodes: z.array(z.object({ number: NumberSchema })) }),
  headRefName: z.string(),
  isDraft: z.boolean(),
  mergeable: z.string(),
  number: NumberSchema,
  reviewDecision: z.string().nullable(),
  reviews: z.object({ totalCount: CountSchema }),
  reviewThreads: z.object({ nodes: z.array(z.object({ isResolved: z.boolean() })) }),
  state: z.enum(['CLOSED', 'MERGED', 'OPEN']),
  title: z.string(),
});

/**
 * Describes one issue as the run's read of GitHub returns it.
 */
export const RunIssueNodeSchema = z.object({
  author: GitHubActorSchema,
  labels: z.object({ nodes: z.array(z.object({ name: z.string() })) }),
  number: NumberSchema,
  state: z.enum(['CLOSED', 'OPEN']),
  title: z.string(),
});

/**
 * Describes the issues and pull requests of one read of GitHub, with the signed-in user's login.
 */
export const RunGitHubSnapshotSchema = z.object({
  issues: z.array(RunIssueNodeSchema).readonly(),
  pullRequests: z.array(RunPullRequestNodeSchema).readonly(),
  viewer: z.string(),
});

const HeadCommitsSchema = z.object({
  nodes: z.array(
    z.object({
      commit: z.object({ statusCheckRollup: z.object({ state: z.string() }).nullable() }),
    }),
  ),
});

/**
 * Describes the response of the run's one GraphQL read of GitHub, as `gh api graphql` prints it.
 */
export const RunGitHubResponseSchema = z
  .object({
    data: z.object({
      repository: z.object({
        issues: z.object({ nodes: z.array(RunIssueNodeSchema) }),
        pullRequests: z.object({
          nodes: z.array(
            RunPullRequestNodeSchema.omit({ checks: true }).extend({ commits: HeadCommitsSchema }),
          ),
        }),
      }),
      viewer: z.object({ login: z.string() }),
    }),
  })
  .transform(({ data }) => ({
    issues: data.repository.issues.nodes,
    pullRequests: data.repository.pullRequests.nodes.map(({ commits, ...pullRequest }) => ({
      ...pullRequest,
      checks: commits.nodes.at(-1)?.commit.statusCheckRollup?.state ?? null,
    })),
    viewer: data.viewer.login,
  }));

const TranscriptTokensSchema = z.number().int().nonnegative().catch(0).default(0);

/**
 * Describes the part of a transcript line the recorder reads: one model request's text and usage.
 */
export const TranscriptAssistantLineSchema = z.object({
  message: z.object({
    content: z.array(
      z.union([
        z.object({ text: z.string(), type: z.literal('text') }),
        z.object({ type: z.string() }),
      ]),
    ),
    id: z.string().min(1),
    usage: z.object({
      cache_creation_input_tokens: TranscriptTokensSchema,
      cache_read_input_tokens: TranscriptTokensSchema,
      input_tokens: TranscriptTokensSchema,
      output_tokens: TranscriptTokensSchema,
    }),
  }),
  type: z.literal('assistant'),
});
