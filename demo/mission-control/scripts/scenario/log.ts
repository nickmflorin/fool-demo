import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import type {
  Actor,
  CaptionTone,
  CheckName,
  CiFailure,
  CodeStage,
  Developer,
  FindingTool,
  RunEvent,
  RunEventBody,
  Severity,
  Source,
  Stage,
  StageStatus,
  Station,
} from '../../src/events.ts';

import { failureLine } from '../../src/activity.ts';

import {
  CheckSteps,
  commentFor,
  failuresFor,
  passOutput,
  StepShares,
  subjectOf,
} from './detail.ts';

export const LogSecondsPerBeatSecond = 60;
const StartMs = Date.parse('2026-12-11T14:00:00.000Z');

export interface Rule {
  id: string;
  title: string;
}

/**
 * Real titles from the rule library the fleet works under.
 */
export const Rules = {
  apiSurfaces: { id: 'code-quality/api-surfaces', title: 'API Surfaces' },
  assertions: { id: 'code-quality/testing/assertion-style', title: 'Assertion Style' },
  barrels: { id: 'code-quality/code-organization/barrels', title: 'Barrels' },
  branching: {
    id: 'code-quality/typescript/conditional-branching',
    title: 'Conditional Branching',
  },
  changeScope: { id: 'workflow/change-scope', title: 'Change Scope' },
  comments: {
    id: 'code-quality/style/comments-and-deferred-work',
    title: 'Comments and Deferred Work',
  },
  customErrors: { id: 'code-quality/typescript/custom-errors', title: 'Custom Errors' },
  decomposition: { id: 'code-quality/code-organization/decomposition', title: 'Decomposition' },
  escapeHatches: { id: 'code-quality/typescript/escape-hatches', title: 'Escape Hatches' },
  exhaustiveness: { id: 'code-quality/typescript/exhaustiveness', title: 'Exhaustiveness' },
  fileNames: { id: 'code-quality/code-organization/file-names', title: 'File Names' },
  moduleDepth: { id: 'code-quality/code-organization/module-depth', title: 'Module Depth' },
  signatures: { id: 'code-quality/typescript/function-signatures', title: 'Function Signatures' },
  specPlacement: { id: 'code-quality/testing/spec-placement', title: 'Spec Placement' },
  specStructure: { id: 'code-quality/testing/spec-structure', title: 'Spec Structure' },
  unions: { id: 'code-quality/typescript/discriminated-unions', title: 'Discriminated Unions' },
} as const satisfies Record<string, Rule>;

const SourceRules: Rule[] = [
  Rules.signatures,
  Rules.customErrors,
  Rules.exhaustiveness,
  Rules.moduleDepth,
  Rules.branching,
  Rules.unions,
  Rules.escapeHatches,
  Rules.decomposition,
  Rules.fileNames,
  Rules.apiSurfaces,
  Rules.comments,
  Rules.barrels,
];
const SpecRules: Rule[] = [Rules.specPlacement, Rules.specStructure, Rules.assertions];

type PullRequestBody = Extract<RunEventBody, { kind: 'pr.state' }>;
type IssueBody = Extract<RunEventBody, { kind: 'issue.state' }>;

export type Drama = 'format' | 'lint' | 'spelling' | 'tests' | 'types';

interface CorePlan {
  description: string;
  dev: string;
  files: string[];
  from: number;
  id: string;
  issue: null | number;
  model: string;
  path: [number, Station][];
  pullRequest: null | number;
  rulesBase: number;
  to: number;
  tokens: number;
  tools: string[];
  type: string;
}

export interface Crew {
  description: string;
  dev: string;
  files: string[];
  from: number;
  id: string;
  to: number;
  tokens: number;
}

export interface ImplementerPlan extends Crew {
  build: string;
  drama?: Drama[];
  /**
   * The file whose first write the gate holds.
   */
  file: string;
  insight: string;
  issue: number;
  read: string;
  rules?: number;
}

export interface WriterPlan extends Crew {
  drama?: Drama[];
  file: string;
  fix: string;
  pullRequest: number;
  push?: string;
  /**
   * The beat of its push, where it then waits on CI until `to`.
   */
  pushAt?: number;
  read?: string;
  rules?: number;
  station?: Station;
  /**
   * Stays at its first station instead of following the change to CI.
   */
  stay?: boolean;
  type?: string;
}

export interface ReviewerPlan extends Crew {
  finding: string;
  model?: string;
  probe: string;
  /**
   * How many problems the rule check turns up; 0 passes it.
   */
  problems: number;
  pullRequest: number;
  read?: string;
  type?: string;
  verdict: string;
}

export interface QuickPlan extends Crew {
  gate?: { at: number; every: number; file: string; rules: Rule[] };
  lines: string[];
  model?: string;
  pullRequest: number;
  states: string[];
  station: Station;
  then?: [number, Station];
  tools?: string[];
  type: string;
}

const ImplementTools = ['Read', 'Grep', 'Read', 'Edit', 'Write', 'Bash', 'Edit', 'Read'];
const ReviewTools = ['Read', 'Grep', 'Read', 'Read', 'Bash', 'Read'];
const FixTools = ['Read', 'Edit', 'Bash', 'Edit', 'Read'];

const baseName = (path: string): string => path.split('/').pop() ?? path;

interface FindingShape {
  by: 'agent' | 'autofix' | 'formatter';
  message: string;
  rule: string;
  severity: 'error' | 'warning';
  tool: FindingTool;
}

const FormatShapes: FindingShape[] = [
  {
    by: 'formatter',
    message: 'a line runs past 100 columns',
    rule: 'format',
    severity: 'warning',
    tool: 'prettier',
  },
  {
    by: 'formatter',
    message: 'trailing commas and quotes out of style',
    rule: 'format',
    severity: 'warning',
    tool: 'prettier',
  },
  {
    by: 'formatter',
    message: 'an object literal not broken across lines',
    rule: 'format',
    severity: 'warning',
    tool: 'prettier',
  },
];

const StopShapes: FindingShape[] = [
  {
    by: 'autofix',
    message: "'total' is never reassigned; use const",
    rule: 'prefer-const',
    severity: 'warning',
    tool: 'eslint',
  },
  {
    by: 'autofix',
    message: "'../units' should come before './stock-level'",
    rule: 'perfectionist/sort-imports',
    severity: 'warning',
    tool: 'eslint',
  },
  {
    by: 'agent',
    message: "'previous' is assigned a value but never used",
    rule: 'no-unused-vars',
    severity: 'warning',
    tool: 'eslint',
  },
  {
    by: 'agent',
    message: 'unexpected any; name the type',
    rule: '@typescript-eslint/no-explicit-any',
    severity: 'error',
    tool: 'eslint',
  },
  {
    by: 'autofix',
    message: "expected '===' and saw '=='",
    rule: 'eqeqeq',
    severity: 'error',
    tool: 'eslint',
  },
  {
    by: 'agent',
    message: 'unknown word "reorderd"',
    rule: 'unknown-word',
    severity: 'warning',
    tool: 'cspell',
  },
  {
    by: 'agent',
    message: 'the block opens with a caption, not a predicate',
    rule: 'jsdoc/opener',
    severity: 'warning',
    tool: 'jsdoc',
  },
];

const TypeShapes: FindingShape[] = [
  {
    by: 'agent',
    message: "'number | undefined' is not assignable to 'number'",
    rule: 'TS2345',
    severity: 'error',
    tool: 'typescript',
  },
  {
    by: 'agent',
    message: "type 'string' is not assignable to type 'Unit'",
    rule: 'TS2322',
    severity: 'error',
    tool: 'typescript',
  },
];

/**
 * The trouble injector's catalogue id for each defect it can plant, by the rule that catches it.
 */
const PlantedDefect: Record<string, string> = {
  '@typescript-eslint/no-explicit-any': 'any-escape',
  eqeqeq: 'loose-equality',
  'no-unused-vars': 'dead-assignment',
  'prefer-const': 'let-never-reassigned',
  'rounds a partial unit up': 'rounding-off-by-one',
  'spec-placement': 'misplaced-spec',
  TS2345: 'unchecked-optional',
  'unknown-word': 'misspelled-identifier',
};

const CommitShapes: FindingShape[] = [
  {
    by: 'agent',
    message: 'a new spec sits beside its source instead of under tests/',
    rule: 'spec-placement',
    severity: 'error',
    tool: 'rules',
  },
  {
    by: 'agent',
    message: 'unknown word "quantites"',
    rule: 'unknown-word',
    severity: 'error',
    tool: 'cspell',
  },
  {
    by: 'agent',
    message: 'unknown word "expirey"',
    rule: 'unknown-word',
    severity: 'error',
    tool: 'cspell',
  },
];

const SlipShape: FindingShape = {
  by: 'agent',
  message: 'expected 2 and received 1.5 on the CI runner',
  rule: 'rounds a partial unit up',
  severity: 'error',
  tool: 'tests',
};

const EffortOfType: Record<string, 'high' | 'low' | 'medium'> = {
  'conflict-resolver': 'low',
  'pr-finding-refuter': 'low',
  'pr-reviewer': 'medium',
  'pr-rule-reviewer': 'low',
};

const LaunchSkill: Record<string, string> = {
  'conflict-resolver': 'pr-rebasing',
  'issue-implementer': 'issues-implementing',
  'pr-finding-refuter': 'pr-reviewing',
  'pr-reviewer': 'pr-reviewing',
  'pr-rule-reviewer': 'pr-reviewing',
  'pr-writer': 'pr-addressing',
  'test-writer': 'pr-fixing-ci',
};

const StationSkill: Partial<Record<Station, string>> = {
  ci: 'pr-watching-ci',
  draft: 'pr-self-reviewing',
  fix: 'pr-addressing',
  implement: 'issues-implementing',
  issues: 'backlog-working',
  merged: 'pr-merging',
  rebase: 'pr-rebasing',
  review: 'pr-reviewing',
};

/**
 * The spec beside a source file, as the repository places it.
 */
const specOf = (file: string): null | string =>
  file.includes('/src/') && !file.includes('test')
    ? file.replace('/src/', '/tests/').replace(/\.(m?ts)$/, '.test.$1')
    : null;

export const createLog = (options: { seed: number; session: string; you: string }) => {
  const { session } = options;
  let randomState = options.seed >>> 0;
  const random = (): number => {
    randomState = (randomState + 0x6d2b79f5) >>> 0;
    let mixed = randomState;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };

  const pending: { body: RunEventBody; log: number; order: number; source: Source }[] = [];
  const pullRequests = new Map<number, PullRequestBody>();
  const issues = new Map<number, IssueBody>();
  const plans: CorePlan[] = [];
  const ruleReads: number[] = [];
  const gateBeats: number[] = [];
  const gateWindows: { agentId: string; from: number; to: number }[] = [];
  const guardBeats: number[] = [];
  let ruleCursor = 0;

  const emit = (beat: number, body: RunEventBody, source: Source = 'scenario'): void => {
    pending.push({ body, log: beat * LogSecondsPerBeatSecond, order: pending.length, source });
  };

  const check = (
    beat: number,
    agentId: null | string,
    pullRequest: null | number,
    name: CheckName,
    state: 'failed' | 'passed' | 'started',
    detail?: string,
    stage?: CodeStage,
  ): void => {
    emit(
      beat,
      {
        agentId,
        check: name,
        kind: 'check.run',
        pullRequest,
        state,
        ...(detail === undefined ? {} : { detail }),
        ...(stage === undefined ? {} : { stage }),
      },
      'hook',
    );
  };

  let findingSeq = 0;
  let slipped = false;
  let codeAgents = 0;

  /**
   * A finding raised on a write and, `fixAfter` beats later, fixed by `by`; an agent's own fix is another edit of the file.
   */
  const finding = (
    beat: number,
    agentId: string,
    file: string,
    stage: CodeStage,
    shape: FindingShape,
    fixAfter: number,
    fixStage: Exclude<CodeStage, 'write-gate'> = stage === 'write-gate' ? 'after-write' : stage,
  ): void => {
    findingSeq += 1;
    const id = `f${findingSeq}`;
    const line = 12 + Math.floor(random() * 120);
    // About a third of the catchable defects are planted by the trouble injector; the rest are the agent's own.
    const defect = PlantedDefect[shape.rule];
    const planted =
      defect !== undefined && (shape === SlipShape || random() < 0.35)
        ? { defect, injected: true }
        : {};
    emit(
      beat,
      {
        agentId,
        file,
        id,
        kind: 'finding.raised',
        line,
        message: shape.message,
        rule: shape.rule,
        severity: shape.severity,
        stage,
        tool: shape.tool,
        ...planted,
      },
      'hook',
    );
    if (shape.by === 'agent') {
      emit(
        beat + fixAfter * 0.8,
        { agentId, kind: 'agent.activity', target: file, tool: 'Edit' },
        'hook',
      );
      emit(
        beat + fixAfter * 0.85,
        {
          agentId,
          file,
          kind: 'code.written',
          lines: 1 + Math.floor(random() * 6),
          stage: 'written',
          tool: 'Edit',
        },
        'hook',
      );
    }
    emit(
      beat + fixAfter,
      { agentId, by: shape.by, id, kind: 'finding.fixed', stage: fixStage, ...planted },
      'hook',
    );
  };

  /**
   * What happens around an agent's writes, after the gate lets the first one through: Prettier after each write,
   * ESLint, CSpell, the JSDoc check and TypeScript when the agent stops, and sometimes the commit hook. Each agent draws
   * its own mix, so no two look alike.
   */
  const codeTrail = (
    agentId: string,
    file: string,
    spec: null | string,
    written: number,
    stopAt: number,
    commitAt: number,
  ): void => {
    codeAgents += 1;
    const turn = codeAgents;
    emit(
      written,
      {
        agentId,
        file,
        kind: 'code.written',
        lines: 24 + Math.floor(random() * 90),
        stage: 'written',
        tool: 'Write',
      },
      'hook',
    );
    const gap = stopAt - written;
    if (turn % 3 !== 2) {
      finding(written + gap * 0.12, agentId, file, 'after-write', pick(FormatShapes), gap * 0.1);
    }
    if (spec !== null) {
      const specAt = written + gap * 0.45;
      emit(specAt, { agentId, kind: 'agent.activity', target: spec, tool: 'Write' }, 'hook');
      emit(
        specAt + 0.01,
        {
          agentId,
          file: spec,
          kind: 'code.written',
          lines: 30 + Math.floor(random() * 60),
          stage: 'written',
          tool: 'Write',
        },
        'hook',
      );
      if (turn % 2 === 0) {
        finding(specAt + gap * 0.08, agentId, spec, 'after-write', pick(FormatShapes), gap * 0.08);
      }
    }
    emit(
      stopAt - 0.02,
      {
        agentId,
        check: 'lint',
        file,
        kind: 'check.run',
        pullRequest: null,
        stage: 'stop',
        state: 'started',
      },
      'hook',
    );
    const count = [0, 1, 2, 3, 1, 2][turn % 6]!;
    const pool = [...StopShapes];
    for (let index = 0; index < count; index += 1) {
      const shape = pool.splice(Math.floor(random() * pool.length), 1)[0]!;
      const target = spec !== null && index === 1 && shape.tool !== 'jsdoc' ? spec : file;
      finding(
        stopAt + 0.04 + index * 0.06,
        agentId,
        target,
        'stop',
        shape,
        shape.by === 'autofix' ? 0.12 : 0.35 + random() * 0.2,
      );
    }
    // The typecheck runs only at push (checks.config.mts), so a type finding never shows before it.
    if (turn % 4 === 1) {
      finding(commitAt + 0.04, agentId, file, 'push', pick(TypeShapes), 0.04);
    }
    if (turn % 5 === 3) {
      emit(
        commitAt,
        {
          agentId,
          check: 'spelling',
          detail: 'the commit hook refused the commit',
          file,
          kind: 'check.run',
          pullRequest: null,
          stage: 'commit',
          state: 'failed',
        },
        'hook',
      );
      finding(commitAt + 0.01, agentId, file, 'commit', pick(CommitShapes), 0.18);
      emit(
        commitAt + 0.22,
        {
          agentId,
          check: 'spelling',
          detail: 'committed on the retry',
          file,
          kind: 'check.run',
          pullRequest: null,
          stage: 'commit',
          state: 'passed',
        },
        'hook',
      );
    } else {
      emit(
        commitAt,
        {
          agentId,
          check: 'lint',
          detail: 'committed',
          file,
          kind: 'check.run',
          pullRequest: null,
          stage: 'commit',
          state: 'passed',
        },
        'hook',
      );
    }
  };

  /**
   * The one finding of the run that every local stage missed, caught by CI and fixed by the agent waiting on it.
   */
  const slip = (agentId: string, file: string, at: number, fixAt: number): void => {
    if (slipped) {
      return;
    }
    slipped = true;
    finding(at, agentId, file, 'ci', SlipShape, fixAt - at);
  };

  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;

  const heads = new Map<number, string>();
  const attempts = new Map<string, number>();
  const openRuns = new Map<number, { attempt: number; beat: number; runId: string; sha: string }>();
  const shaOf = (number: number): string =>
    heads.get(number) ?? ((number * 2654435761) >>> 0).toString(16).padStart(8, '0').slice(0, 7);

  /**
   * A CI run starts on the pull request's head, as the simulated CI reports one: a run, then its jobs queued.
   */
  const startCi = (beat: number, number: number): void => {
    const sha = shaOf(number);
    const attempt = (attempts.get(sha) ?? 0) + 1;
    attempts.set(sha, attempt);
    const key = { attempt, pullRequest: number, runId: `${number}-${sha}-${attempt}`, sha };
    openRuns.set(number, { beat, ...key });
    emit(
      beat,
      {
        kind: 'ci.run',
        ...key,
        jobs: [
          { id: 'checks', name: 'checks', needs: [], steps: CheckSteps },
          {
            id: 'ci-success',
            name: 'ci-success',
            needs: ['checks'],
            steps: ['Require every needed job to have passed'],
          },
        ],
        state: 'started',
        workspaces: [],
      },
      'github',
    );
    emit(
      beat + 0.01,
      { kind: 'ci.job', ...key, durationMs: null, job: 'checks', needs: [], state: 'queued' },
      'github',
    );
    emit(
      beat + 0.01,
      {
        kind: 'ci.job',
        ...key,
        durationMs: null,
        job: 'ci-success',
        needs: ['checks'],
        state: 'queued',
      },
      'github',
    );
  };

  /**
   * The run started on the pull request ends at `beat`: every step of `checks` runs in turn, then `ci-success`.
   */
  const endCi = (beat: number, number: number, failed: boolean, detail: string): void => {
    if (!openRuns.has(number)) {
      startCi(Math.max(0.05, beat - 0.9), number);
    }
    const run = openRuns.get(number)!;
    openRuns.delete(number);
    const key = { attempt: run.attempt, pullRequest: number, runId: run.runId, sha: run.sha };
    const title = pullRequests.get(number)?.title ?? '';
    const subject = subjectOf(title);
    const failing = failed ? failuresFor(detail, title) : [];
    const span = Math.max(0.3, beat - run.beat - 0.12);
    const ms = (beats: number): number => Math.round(beats * LogSecondsPerBeatSecond * 1000);
    let at = run.beat + 0.04;
    emit(
      at,
      { kind: 'ci.job', ...key, durationMs: null, job: 'checks', needs: [], state: 'started' },
      'github',
    );
    const jobStart = at;
    CheckSteps.forEach((step, index) => {
      const took = span * 0.86 * StepShares[index]!;
      const failures: CiFailure[] = failing.find(entry => entry.step === step)?.failures ?? [];
      emit(
        at,
        {
          kind: 'ci.step',
          ...key,
          durationMs: null,
          failures: [],
          index,
          job: 'checks',
          output: [],
          state: 'started',
          step,
        },
        'github',
      );
      at += took;
      emit(
        at,
        {
          kind: 'ci.step',
          ...key,
          durationMs: ms(took),
          failures,
          index,
          job: 'checks',
          output:
            failures.length > 0
              ? failures.map(failureLine)
              : passOutput(step, 180 + number, subject.workspace),
          state: failures.length > 0 ? 'failed' : 'passed',
          step,
        },
        'github',
      );
    });
    const checksFailed = failing.length > 0;
    emit(
      at + 0.005,
      {
        kind: 'ci.job',
        ...key,
        durationMs: ms(at - jobStart),
        job: 'checks',
        needs: [],
        state: checksFailed ? 'failed' : 'passed',
      },
      'github',
    );
    const gate = at + 0.01;
    const gateTook = Math.min(0.06, Math.max(0.02, beat - gate - 0.01));
    emit(
      gate,
      {
        kind: 'ci.job',
        ...key,
        durationMs: null,
        job: 'ci-success',
        needs: ['checks'],
        state: 'started',
      },
      'github',
    );
    emit(
      gate,
      {
        kind: 'ci.step',
        ...key,
        durationMs: null,
        failures: [],
        index: 0,
        job: 'ci-success',
        output: [],
        state: 'started',
        step: 'Require every needed job to have passed',
      },
      'github',
    );
    emit(
      gate + gateTook,
      {
        kind: 'ci.step',
        ...key,
        durationMs: ms(gateTook),
        failures: checksFailed ? [{ kind: 'error', message: 'a needed job failed: checks' }] : [],
        index: 0,
        job: 'ci-success',
        output: [checksFailed ? 'checks: failure' : 'checks: success'],
        state: checksFailed ? 'failed' : 'passed',
        step: 'Require every needed job to have passed',
      },
      'github',
    );
    emit(
      gate + gateTook + 0.002,
      {
        kind: 'ci.job',
        ...key,
        durationMs: ms(gateTook),
        job: 'ci-success',
        needs: ['checks'],
        state: checksFailed ? 'failed' : 'passed',
      },
      'github',
    );
    emit(
      Math.max(beat, gate + gateTook + 0.004),
      {
        kind: 'ci.run',
        ...key,
        jobs: [],
        state: checksFailed ? 'failed' : 'passed',
        workspaces: [subject.workspace],
      },
      'github',
    );
  };

  const pr = (
    beat: number,
    number: number,
    patch: Partial<PullRequestBody>,
    ciDetail?: string,
  ): void => {
    const previous = pullRequests.get(number);
    const next = {
      ...(previous as PullRequestBody),
      ...patch,
      kind: 'pr.state',
      pullRequest: number,
    } as PullRequestBody;
    pullRequests.set(number, next);
    emit(beat, next, 'github');
    if (next.leftOpen && previous?.leftOpen !== true) {
      emit(
        beat + 0.05,
        {
          by: 'autopilot',
          kind: 'thread.replied',
          outcome: 'open',
          pullRequest: number,
          sha: null,
          text: 'a design decision: left open for people to settle',
        },
        'github',
      );
    }
    if (previous?.checks !== next.checks && next.base === 'main' && !next.merged) {
      if (next.checks === 'pending') {
        startCi(beat + 0.01, number);
      }
      if (next.checks === 'failing') {
        endCi(beat + 0.01, number, true, ciDetail ?? '1 failing spec');
      }
      if (next.checks === 'passing') {
        endCi(beat + 0.01, number, false, ciDetail ?? 'every job green');
      }
    }
    if (previous?.checks !== next.checks) {
      if (next.checks === 'pending') {
        check(beat + 0.02, null, number, 'ci', 'started');
      }
      if (next.checks === 'failing') {
        check(beat + 0.02, null, number, 'ci', 'failed', ciDetail ?? '1 failing spec');
      }
      if (next.checks === 'passing' && previous !== undefined) {
        check(beat + 0.02, null, number, 'ci', 'passed', ciDetail ?? 'every job green');
      }
    }
  };

  const openPr = (
    beat: number,
    number: number,
    title: string,
    author: string,
    head: string,
    issue: number,
    patch: Partial<PullRequestBody> = {},
    ciDetail?: string,
  ): void => {
    pr(
      beat,
      number,
      {
        author,
        base: 'main',
        behindBase: 0,
        checks: 'passing',
        children: [],
        conflict: '',
        head,
        isDraft: false,
        isOwn: author === options.you,
        issue,
        leftOpen: false,
        merged: false,
        review: 'none',
        title,
        unresolvedThreads: 0,
        ...patch,
      },
      ciDetail,
    );
  };

  const issue = (beat: number, number: number, patch: Partial<IssueBody>): void => {
    const previous = issues.get(number);
    const next = {
      ...(previous as IssueBody),
      ...patch,
      issue: number,
      kind: 'issue.state',
    } as IssueBody;
    issues.set(number, next);
    emit(beat, next, 'github');
  };

  const stage = (
    beat: number,
    number: number,
    operation: Stage,
    status: StageStatus,
    progress: number,
    actor: Actor,
    text: string,
    step = '',
  ): void => {
    emit(
      beat,
      {
        actor,
        kind: 'pr.stage',
        operation,
        progress,
        pullRequest: number,
        queuePosition: null,
        status,
        step,
        text,
        writer: actor === 'agent' ? 'pr-writer' : null,
      },
      'board',
    );
  };

  const pushed = (beat: number, number: number, sha: string, by: string, force = false): void => {
    heads.set(number, sha);
    const head = pullRequests.get(number)?.head ?? `pr-${number}`;
    emit(
      beat,
      {
        branch: head,
        detail: { by, force, pullRequest: number, sha },
        event: 'pushed',
        kind: 'ledger',
        session,
      },
      'ledger',
    );
  };

  const say = (beat: number, agentId: string, text: string): void => {
    emit(beat, { agentId, kind: 'agent.said', text }, 'hook');
  };

  const progress = (
    beat: number,
    agentId: string,
    state: string,
    step: number,
    steps: number,
  ): void => {
    emit(beat, { agentId, kind: 'agent.progress', state, step, steps }, 'hook');
  };

  const caption = (
    beat: number,
    text: string,
    tone: CaptionTone = 'info',
    developer: null | string = null,
  ): void => {
    emit(beat, { developer, kind: 'caption', text, tone });
  };

  const fix = (
    beat: number,
    agentId: null | string,
    pullRequest: null | number,
    what: string,
  ): void => {
    emit(beat, { agentId, kind: 'fix.applied', pullRequest, what }, 'hook');
  };

  const unattended = (beat: number, what: string, agentId: null | string = null): void => {
    emit(beat, { agentId, kind: 'unattended', what }, 'sessions');
  };

  const guard = (
    beat: number,
    hook: string,
    decision: 'deny' | 'hold',
    tool: string,
    summary: string,
    agentId: string,
  ): void => {
    guardBeats.push(beat);
    emit(beat, { agentId, decision, hook, kind: 'guard', summary, tool }, 'hook');
  };

  const pickRules = (count: number, file: string): Rule[] => {
    const pool = /test|spec/.test(file) ? SpecRules : SourceRules;
    const picked: Rule[] = [];
    for (let index = 0; index < count; index += 1) {
      picked.push(pool[(ruleCursor + index) % pool.length]!);
    }
    ruleCursor += count + 1;
    return picked;
  };

  /**
   * The write gate stops a write, the rules tick off one by one, and the write goes through.
   */
  const gate = (
    beat: number,
    agentId: string,
    file: string,
    rules: Rule[],
    every: number,
    tool: 'Edit' | 'Write' = 'Write',
  ): number => {
    gateBeats.push(beat);
    // The write the gate stops is the agent's latest tool call, and the same write goes through on release.
    emit(beat - 0.005, { agentId, kind: 'agent.activity', target: file, tool }, 'hook');
    guard(beat, 'write-scope', 'hold', tool, 'write held until rules read', agentId);
    emit(
      beat + 0.01,
      { agentId, file, kind: 'gate.held', rules: rules.map(rule => ({ ...rule })) },
      'hook',
    );
    rules.forEach((rule, index) => {
      const at = beat + every * (index + 1);
      ruleReads.push(at);
      emit(at, { agentId, kind: 'rule.read', rule: rule.id, title: rule.title }, 'hook');
      emit(
        at - every * 0.5,
        { agentId, kind: 'agent.activity', target: `.claude/rules/${rule.id}.md`, tool: 'Read' },
        'hook',
      );
    });
    const end = beat + every * rules.length + 0.25;
    emit(end, { agentId, file, kind: 'gate.released' }, 'hook');
    emit(end + 0.02, { agentId, kind: 'agent.activity', target: file, tool }, 'hook');
    gateWindows.push({ agentId, from: beat - 0.1, to: end + 0.3 });
    return end;
  };

  const agent = (plan: CorePlan): void => {
    plans.push(plan);
    emit(
      plan.from,
      {
        agentId: plan.id,
        agentType: plan.type,
        description: plan.description,
        developer: plan.dev,
        effort: EffortOfType[plan.type] ?? 'medium',
        issue: plan.issue,
        kind: 'agent.launched',
        model: plan.model,
        pullRequest: plan.pullRequest,
        skill: LaunchSkill[plan.type] ?? 'pr-managing',
      },
      'hook',
    );
    plan.path.forEach(([beat, station], index) => {
      emit(
        index === 0 ? plan.from + 0.001 : beat,
        {
          agentId: plan.id,
          issue: plan.issue,
          kind: 'agent.moved',
          pullRequest: plan.pullRequest,
          skill: StationSkill[station] ?? LaunchSkill[plan.type] ?? 'pr-managing',
          station,
        },
        'hook',
      );
    });
    emit(
      plan.to,
      {
        agentId: plan.id,
        kind: 'agent.finished',
        status: 'completed',
        tokensRead: plan.tokens,
        wallSeconds: Math.round((plan.to - plan.from) * LogSecondsPerBeatSecond),
      },
      'hook',
    );
  };

  interface CheckStep {
    fail?: { detail: string; fixed: string; repair: number; said: string };
    name: CheckName;
    pass?: string;
    took: number;
  }

  const dramaFailure: Record<Drama, (file: string) => NonNullable<CheckStep['fail']>> = {
    format: () => ({
      detail: '2 files not formatted',
      fixed: 'Reformatted 2 files on its own',
      repair: 0.3,
      said: 'Two files are not formatted: reformatting them',
    }),
    lint: file => ({
      detail: `2 problems in ${baseName(file)}`,
      fixed: 'Fixed 2 lint problems on its own',
      repair: 0.5,
      said: 'Lint found 2 problems: fixing them myself',
    }),
    spelling: () => ({
      detail: "1 unknown word, 'thresold'",
      fixed: 'Fixed a typo on its own',
      repair: 0.25,
      said: 'Spelling caught a typo in a comment: fixing it',
    }),
    tests: () => ({
      detail: '1 failing spec',
      fixed: 'Corrected the failing test',
      repair: 0.7,
      said: 'A spec fails at the boundary: fixing the code itself',
    }),
    types: file => ({
      detail: `1 type error in ${baseName(file)}`,
      fixed: 'Corrected a type error before anyone saw it',
      repair: 0.5,
      said: 'Type check caught a wrong return type: correcting it',
    }),
  };

  const runChecks = (
    agentId: string,
    pullRequest: null | number,
    start: number,
    budget: number,
    steps: CheckStep[],
  ): void => {
    const total = steps.reduce(
      (sum, step) =>
        sum + step.took + (step.fail === undefined ? 0 : step.fail.repair + step.took * 0.7),
      0,
    );
    const k = Math.min(1, budget / total);
    let beat = start;
    for (const step of steps) {
      check(beat, agentId, pullRequest, step.name, 'started', undefined, 'stop');
      beat += step.took * k;
      if (step.fail === undefined) {
        check(beat, agentId, pullRequest, step.name, 'passed', step.pass, 'stop');
        beat += 0.05 * k;
        continue;
      }
      check(beat, agentId, pullRequest, step.name, 'failed', step.fail.detail);
      say(beat + 0.05 * k, agentId, step.fail.said);
      beat += step.fail.repair * k;
      fix(beat, agentId, pullRequest, step.fail.fixed);
      check(beat + 0.03 * k, agentId, pullRequest, step.name, 'started');
      beat += step.took * 0.7 * k;
      check(beat, agentId, pullRequest, step.name, 'passed', step.pass);
      beat += 0.05 * k;
    }
  };

  const checkSteps = (
    names: CheckName[],
    drama: Drama[],
    file: string,
    specs: number,
  ): CheckStep[] =>
    names.map((name): CheckStep => {
      const took = {
        ci: 1,
        format: 0.35,
        lint: 0.5,
        rules: 1,
        spelling: 0.3,
        tests: 0.85,
        types: 0.55,
      }[name];
      const step: CheckStep = { name, took };
      if (name === 'tests') {
        step.pass = `${specs} specs`;
      }
      if ((drama as string[]).includes(name)) {
        step.fail = dramaFailure[name as Drama](file);
      }
      return step;
    });

  /**
   * An agent that takes an issue, is held by the write gate, writes the change, checks it and opens a draft.
   */
  const implementer = (plan: ImplementerPlan): void => {
    const { from, id, to } = plan;
    const length = to - from;
    const drama = plan.drama ?? [];
    agent({
      description: plan.description,
      dev: plan.dev,
      files: plan.files,
      from,
      id,
      issue: plan.issue,
      model: 'sonnet',
      path: [
        [from, 'issues'],
        [from + 0.6, 'implement'],
        [to - 0.55, 'draft'],
      ],
      pullRequest: null,
      rulesBase: 11,
      to,
      tokens: plan.tokens,
      tools: ImplementTools,
      type: 'issue-implementer',
    });
    const rules = pickRules(plan.rules ?? 3, plan.file);
    const every = 0.8;
    const gateAt = from + Math.max(1.3, length * 0.2);
    const testAt = from + length * 0.62;
    const pushAt = to - 0.7;
    progress(from + 0.02, id, 'reading', 1, 5);
    say(from + 0.3, id, plan.read);
    say(from + (gateAt - from) * 0.6, id, plan.insight);
    progress(gateAt, id, 'reading rules', 2, 5);
    say(gateAt + 0.12, id, `Must read ${rules.length} rules before writing ${baseName(plan.file)}`);
    const gateEnd = gate(gateAt, id, plan.file, rules, every);
    emit(
      gateAt + 0.02,
      {
        agentId: id,
        file: plan.file,
        kind: 'code.written',
        lines: 0,
        stage: 'held',
        tool: 'Write',
      },
      'hook',
    );
    codeTrail(id, plan.file, specOf(plan.file), gateEnd + 0.03, testAt - 0.04, pushAt - 0.12);
    progress(gateEnd, id, 'writing', 3, 5);
    say(gateEnd + 0.15, id, plan.build);
    progress(testAt, id, 'testing', 4, 5);
    say(testAt + 0.08, id, 'Running every check before anyone sees this');
    runChecks(
      id,
      null,
      testAt + 0.15,
      pushAt - testAt - 0.35,
      checkSteps(['format', 'lint', 'types', 'tests'], drama, plan.file, 180 + plan.issue * 7),
    );
    progress(pushAt, id, 'pushing', 5, 5);
    say(pushAt + 0.05, id, 'All green here: opening a draft for review');
  };

  /**
   * An agent that answers a review or a red check on a pull request: gate, fix, checks, push.
   */
  const writer = (plan: WriterPlan): void => {
    const { from, id, to } = plan;
    const pushAt = plan.pushAt === undefined ? to - 0.55 : plan.pushAt - 0.3;
    const ciAt = plan.pushAt === undefined ? to - 0.45 : plan.pushAt + 0.3;
    const length = pushAt + 0.55 - from;
    const drama = plan.drama ?? [];
    const station = plan.station ?? 'fix';
    agent({
      description: plan.description,
      dev: plan.dev,
      files: plan.files,
      from,
      id,
      issue: null,
      model: 'sonnet',
      path:
        plan.stay === true
          ? [[from, station]]
          : [
              [from, station],
              [ciAt, 'ci'],
            ],
      pullRequest: plan.pullRequest,
      rulesBase: 8,
      to,
      tokens: plan.tokens,
      tools: FixTools,
      type: plan.type ?? 'pr-writer',
    });
    const steps = plan.stay === true ? 5 : 6;
    const rules = pickRules(plan.rules ?? 2, plan.file);
    const every = 0.7;
    const gateAt = from + Math.max(0.6, length * 0.16);
    const testAt = from + length * 0.62;
    progress(from + 0.02, id, 'reading', 1, steps);
    say(from + 0.25, id, plan.read ?? `Reading the review comments on #${plan.pullRequest}`);
    progress(gateAt, id, 'reading rules', 2, steps);
    say(gateAt + 0.12, id, `Reading ${rules.length} rules before editing ${baseName(plan.file)}`);
    const gateEnd = gate(gateAt, id, plan.file, rules, every, 'Edit');
    emit(
      gateAt + 0.02,
      { agentId: id, file: plan.file, kind: 'code.written', lines: 0, stage: 'held', tool: 'Edit' },
      'hook',
    );
    if (plan.type === 'test-writer') {
      emit(
        gateEnd + 0.03,
        {
          agentId: id,
          file: plan.file,
          kind: 'code.written',
          lines: 40,
          stage: 'written',
          tool: 'Write',
        },
        'hook',
      );
    } else {
      codeTrail(id, plan.file, null, gateEnd + 0.03, testAt - 0.04, pushAt - 0.1);
      if (plan.stay !== true && to - ciAt > 0.9) {
        slip(id, plan.file, ciAt + 0.35, to - 0.15);
      }
    }
    progress(gateEnd, id, /test|spec/.test(plan.file) ? 'writing' : 'fixing', 3, steps);
    say(gateEnd + 0.15, id, plan.fix);
    if (plan.type === 'test-writer') {
      progress(pushAt, id, 'pushing', 4, steps);
      say(pushAt + 0.05, id, plan.push ?? 'Handing the spec back to be run');
      return;
    }
    progress(testAt, id, 'testing', 4, steps);
    say(testAt + 0.08, id, 'Running the checks on the fix');
    runChecks(
      id,
      plan.pullRequest,
      testAt + 0.15,
      pushAt - testAt - 0.3,
      checkSteps(['lint', 'tests'], drama, plan.file, 190 + plan.pullRequest),
    );
    progress(pushAt, id, 'pushing', 5, steps);
    say(pushAt + 0.05, id, plan.push ?? 'Pushing the fix and replying on each comment');
    if (plan.stay !== true) {
      progress(ciAt + 0.05, id, 'waiting on CI', 6, steps);
    }
  };

  /**
   * An agent that reads a change against the rule corpus and posts what it finds.
   */
  const reviewer = (plan: ReviewerPlan): void => {
    const { from, id, to } = plan;
    const length = to - from;
    const type = plan.type ?? 'pr-reviewer';
    agent({
      description: plan.description,
      dev: plan.dev,
      files: plan.files,
      from,
      id,
      issue: null,
      model: plan.model ?? (type === 'pr-reviewer' ? 'opus' : 'sonnet'),
      path: [[from, 'review']],
      pullRequest: plan.pullRequest,
      rulesBase: type === 'pr-reviewer' ? 34 : 18,
      to,
      tokens: plan.tokens,
      tools: ReviewTools,
      type,
    });
    progress(from + 0.02, id, 'reading', 1, 4);
    say(from + 0.3, id, plan.read ?? 'Reading the whole change and everything that calls it');
    progress(from + length * 0.3, id, 'checking rules', 2, 4);
    say(from + length * 0.34, id, plan.probe);
    if (length >= 2.5) {
      const corpus = 36 + (plan.pullRequest % 9);
      check(from + length * 0.3, id, plan.pullRequest, 'rules', 'started');
      check(
        from + length * 0.66,
        id,
        plan.pullRequest,
        'rules',
        plan.problems === 0 ? 'passed' : 'failed',
        plan.problems === 0
          ? `${corpus} rules, nothing found`
          : `${plan.problems} problem${plan.problems === 1 ? '' : 's'} against ${corpus} rules`,
      );
    }
    progress(from + length * 0.68, id, 'drafting', 3, 4);
    say(from + length * 0.7, id, plan.finding);
    progress(to - 0.45, id, 'posting', 4, 4);
    say(to - 0.4, id, plan.verdict);
  };

  /**
   * A short-lived agent with its own lines: a rebase, a conflict, a re-check.
   */
  const quick = (plan: QuickPlan): void => {
    const { from, id, to } = plan;
    const length = to - from;
    agent({
      description: plan.description,
      dev: plan.dev,
      files: plan.files,
      from,
      id,
      issue: null,
      model: plan.model ?? 'sonnet',
      path: plan.then === undefined ? [[from, plan.station]] : [[from, plan.station], plan.then],
      pullRequest: plan.pullRequest,
      rulesBase: 5,
      to,
      tokens: plan.tokens,
      tools: plan.tools ?? ['Bash', 'Read', 'Bash'],
      type: plan.type,
    });
    plan.states.forEach((state, index) =>
      progress(
        from + 0.02 + (length * index) / plan.states.length,
        id,
        state,
        index + 1,
        plan.states.length,
      ),
    );
    plan.lines.forEach((text, index) =>
      say(from + 0.12 + (length * (index + 0.1)) / plan.lines.length, id, text),
    );
    if (plan.gate !== undefined) {
      gate(plan.gate.at, id, plan.gate.file, plan.gate.rules, plan.gate.every);
    }
  };

  const review = (
    beat: number,
    number: number,
    reviewerLogin: string,
    verdict: 'APPROVE' | 'COMMENT' | 'REQUEST_CHANGES',
    findings: [Severity, string][],
  ): void => {
    emit(
      beat,
      {
        comments: findings.map(([severity, text], index) =>
          commentFor(
            `${number}-${beat.toFixed(2)}-${index}`,
            pullRequests.get(number)?.title ?? '',
            severity,
            text,
            index,
          ),
        ),
        findings: findings.map(([severity, text]) => ({ severity, text })),
        kind: 'review.posted',
        pullRequest: number,
        reviewer: reviewerLogin,
        reviewerKind: 'agent',
        verdict,
      },
      'github',
    );
  };

  /**
   * Puts the changes in the merge queue, in the order they will land: `queuePosition` 1 lands first.
   */
  const queue = (beat: number, numbers: number[]): void => {
    numbers.forEach((number, index) =>
      emit(
        beat + index * 0.04,
        {
          actor: 'agent',
          kind: 'pr.stage',
          operation: 'land',
          progress: 1,
          pullRequest: number,
          queuePosition: index + 1,
          status: 'active',
          step: 'queued',
          text: `queued to land, ${index + 1} of ${numbers.length}`,
          writer: 'pr-writer',
        },
        'board',
      ),
    );
  };

  const merge = (landAt: number, number: number, issueNumber: number): void => {
    stage(
      landAt - 0.5,
      number,
      'land',
      'active',
      2,
      'agent',
      'squash-merging, pinned to the head',
      'merging',
    );
    pr(landAt, number, { checks: 'passing', merged: true });
    issue(landAt + 0.2, issueNumber, { state: 'closed' });
  };

  const metricsAt = (beat: number): Extract<RunEventBody, { kind: 'metrics' }> => {
    let rulesRead = ruleReads.filter(at => at <= beat).length;
    let tokens = Math.round(38_000 * beat);
    let toolCalls = 0;
    plans.forEach((plan, index) => {
      const length = plan.to - plan.from;
      const elapsed = Math.min(length, Math.max(0, beat - plan.from));
      if (elapsed <= 0) {
        return;
      }
      const share = elapsed / length;
      const early = Math.min(1, elapsed / Math.max(0.6, length * 0.4));
      rulesRead += Math.round(plan.rulesBase * early * (2 - early));
      tokens += Math.round(plan.tokens * share);
      toolCalls += Math.floor(elapsed * (13 + (index % 5)));
    });
    const hooksFired =
      Math.round(toolCalls * 2.3) +
      gateBeats.filter(at => at <= beat).length * 3 +
      guardBeats.filter(at => at <= beat).length;
    return { agentId: null, hooksFired, kind: 'metrics', rulesRead, tokens, toolCalls };
  };

  /**
   * An agent's ordinary tool calls, written once every gate is known, so none lands inside a hold: while the gate
   * holds a write, the only calls the agent makes are that write and the rule reads.
   */
  const toolCallsOf = (plan: CorePlan): void => {
    const held = gateWindows.filter(window => window.agentId === plan.id);
    let beat = plan.from + 0.15 + random() * 0.2;
    let index = 0;
    while (beat < plan.to - 0.1) {
      const tool = plan.tools[index % plan.tools.length]!;
      const file = plan.files[Math.floor(random() * plan.files.length)]!;
      const target =
        tool === 'Bash'
          ? [
              'git status --short',
              'yarn workspace @larder/pantry test',
              'git log --oneline -3',
              'gh pr view --json headRefOid',
            ][Math.floor(random() * 4)]!
          : tool === 'Grep'
            ? `"${['reorderQuantityOf', 'stockLevelOf', 'formatMoney', 'expiresWithin', 'toOunces'][Math.floor(random() * 5)]}" ${file.split('/').slice(0, 2).join('/')}`
            : file;
      if (!held.some(window => beat >= window.from && beat <= window.to)) {
        emit(beat, { agentId: plan.id, kind: 'agent.activity', target, tool }, 'hook');
      }
      beat += 0.45 + random() * 0.4;
      index += 1;
    }
  };

  const finish = (output: string, endBeat: number): void => {
    plans.forEach(toolCallsOf);
    for (let beat = 0.4; beat <= endBeat; beat += 0.4) {
      emit(beat, metricsAt(beat), 'hook');
    }
    const events: RunEvent[] = pending
      .sort((a, b) => a.log - b.log || a.order - b.order)
      .map((entry, index) => ({
        at: new Date(StartMs + Math.round(entry.log * 1000)).toISOString(),
        seq: index + 1,
        source: entry.source,
        ...entry.body,
      }));
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, `${events.map(event => JSON.stringify(event)).join('\n')}\n`);
    const last = metricsAt(endBeat);
    process.stdout.write(
      `wrote ${events.length} events to ${output}\n  ${plans.length} agents · ${last.rulesRead} rules read · ${(last.tokens / 1e6).toFixed(1)}M tokens · ${last.toolCalls} tool calls · ${last.hooksFired} hooks\n`,
    );
  };

  const start = (
    scenario: string,
    teammate: string,
    agentCap: number,
    developers: Developer[],
  ): void => {
    emit(0, {
      agentCap,
      developers,
      kind: 'run.started',
      label: 'SIMULATED RUN',
      product: 'larder',
      runDate: '2026-12-11',
      scenario,
      session,
      teammate,
      you: options.you,
    });
  };
  return {
    caption,
    check,
    emit,
    finish,
    fix,
    gate,
    guard,
    head: (number: number): string => pullRequests.get(number)?.head ?? `pr-${number}`,
    implementer,
    issue,
    merge,
    openPr,
    pr,
    progress,
    pushed,
    queue,
    quick,
    review,
    reviewer,
    say,
    stage,
    start,
    unattended,
    writer,
  };
};

export type ScenarioLog = ReturnType<typeof createLog>;
