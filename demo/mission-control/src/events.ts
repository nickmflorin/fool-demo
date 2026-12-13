export type Source = 'board' | 'github' | 'hook' | 'ledger' | 'scenario' | 'sessions';

export type Stage = 'address' | 'ci' | 'land' | 'open' | 'rebase' | 'review';

export const Stages: readonly Stage[] = ['open', 'review', 'address', 'ci', 'rebase', 'land'];

export type StageStatus = 'active' | 'done' | 'failed' | 'fixed' | 'skipped';

export type Actor = 'agent' | 'teammate' | 'you';

export type Severity = 'high' | 'low' | 'medium';

export type RunLabel = 'LIVE RUN' | 'REHEARSAL' | 'SIMULATED RUN' | 'TIME-LAPSE OF A RECORDED RUN';

/**
 * Defines what was real in a run, in the words its profile uses.
 */
export interface RunReality {
  /**
   * Who played the agents: live sessions, a recording of them, or the engine.
   */
  agents: 'live' | 'recorded' | 'scripted';
  ci: 'actions' | 'simulated';
  github: 'real' | 'simulated';
  /**
   * The name of the profile it ran under.
   */
  profile: string;
}

/**
 * The stops of the flow map, in reading order. Typed as the control contract types them.
 */
export type Station =
  | 'ci'
  | 'draft'
  | 'fix'
  | 'implement'
  | 'issues'
  | 'merged'
  | 'rebase'
  | 'review';

export const Stations: readonly Station[] = [
  'issues',
  'implement',
  'draft',
  'review',
  'fix',
  'ci',
  'rebase',
  'merged',
];

export type CheckName = 'ci' | 'format' | 'lint' | 'rules' | 'spelling' | 'tests' | 'types';

export type CaptionTone = 'bad' | 'good' | 'info' | 'warn';

/**
 * Defines the kinds of node a work tree holds, as the control contract's work tree events type
 * them.
 */
export type NodeKind = 'agent' | 'session' | 'skill';

export type NodeState = 'done' | 'failed' | 'held' | 'queued' | 'retrying' | 'running';

export type NodeStepKind =
  | 'check'
  | 'ci'
  | 'gate'
  | 'merge'
  | 'note'
  | 'push'
  | 'rebase'
  | 'review';

export interface Developer {
  login: string;
  name: string;
}

/**
 * One failure a CI step found, typed as the simulated CI reports it.
 */
export type CiFailure =
  | {
      expected: null | string;
      file: string;
      kind: 'test';
      message: string;
      name: string;
      received: null | string;
    }
  | { file: string; kind: 'format' }
  | { file: string; kind: 'lint'; line: number; message: string; rule: null | string }
  | { file: string; kind: 'spelling'; line: number; word: string }
  | { file: string; kind: 'type'; line: number; message: string }
  | { kind: 'error'; message: string }
  | { kind: 'forced'; message: string };

/**
 * Defines the single keys that answer a question: yes, always and no.
 */
export type ChatChoice = 'a' | 'n' | 'y';

/**
 * The fields every CI line carries: which run of which head of which pull request.
 */
export interface CiRunKey {
  attempt: number;
  pullRequest: number;
  runId: string;
  sha: string;
}

export interface CiJobPlan {
  id: string;
  name: string;
  needs: string[];
  steps: string[];
}

/**
 * One comment of a posted review, on a file and line.
 */
export interface ReviewComment {
  body: string;
  /**
   * A few lines of the code the comment is on, the commented line among them.
   */
  excerpt: string[];
  file: string;
  id: string;
  line: number;
  severity: Severity;
}

/**
 * Where a write meets a check, in the order it meets them.
 */
export type CodeStage = 'after-write' | 'ci' | 'commit' | 'push' | 'stop' | 'write-gate';

export const CodeStages: readonly CodeStage[] = [
  'write-gate',
  'after-write',
  'stop',
  'commit',
  'push',
  'ci',
];

export type FindingTool =
  | 'cspell'
  | 'eslint'
  | 'jsdoc'
  | 'prettier'
  | 'rules'
  | 'tests'
  | 'typescript'
  | 'validators';

export type RunEventBody =
  | (CiRunKey & {
      durationMs: null | number;
      failures: CiFailure[];
      index: number;
      job: string;
      kind: 'ci.step';
      output: string[];
      state: 'failed' | 'passed' | 'skipped' | 'started';
      step: string;
    })
  | (CiRunKey & {
      durationMs: null | number;
      job: string;
      kind: 'ci.job';
      needs: string[];
      state: 'cancelled' | 'failed' | 'passed' | 'queued' | 'started';
    })
  | (CiRunKey & {
      jobs: CiJobPlan[];
      kind: 'ci.run';
      state: 'cancelled' | 'failed' | 'passed' | 'started';
      workspaces: string[];
    })
  | {
      /**
       * The findings as comments on files and lines, in the same order. Absent in older logs.
       */
      comments?: ReviewComment[];
      findings: { severity: Severity; text: string }[];
      kind: 'review.posted';
      pullRequest: number;
      reviewer: string;
      reviewerKind?: 'agent' | 'teammate';
      /**
       * The review's body, as it reads on GitHub. Absent in older logs.
       */
      summary?: string;
      verdict: 'APPROVE' | 'COMMENT' | 'REQUEST_CHANGES';
    }
  | {
      /**
       * The lines the write added and removed. Absent in older logs.
       */
      added?: number;
      agentId: string;
      /**
       * At most four of the changed lines, each starting with +, - or a space.
       */
      excerpt?: string[];
      file: string;
      kind: 'code.written';
      lines: number;
      removed?: number;
      stage: 'held' | 'written';
      tool: 'Edit' | 'Write';
    }
  | {
      /**
       * The single keys that answer it: yes, always and no. Absent, all three do.
       */
      choices?: ChatChoice[];
      developer: string;
      /**
       * The id of the prompt the world waits on, so a tile and the queue answer the same one.
       */
      id: string;
      kind: 'chat.question';
      prompt: string;
    }
  | {
      /**
       * What the developer said, as the tile shows it under the question.
       */
      answer: string;
      developer: string;
      /**
       * The question it closes, wherever it was answered.
       */
      id: string;
      kind: 'chat.answered';
    }
  | {
      /**
       * Whoever caused the change.
       */
      agentId: string;
      developer: string;
      /**
       * The files what is owed is spread over.
       */
      files: number;
      kind: 'owed.changed';
      /**
       * The new total for the developer, not the difference.
       */
      now: number;
      what: 'doc-blocks' | 'findings';
    }
  | {
      actor: Actor;
      kind: 'pr.stage';
      operation: Stage;
      progress: number;
      pullRequest: number;
      queuePosition: null | number;
      status: StageStatus;
      step: string;
      text: string;
      writer: null | string;
    }
  | {
      agentCap: number;
      /**
       * Every developer in the run, in the order their colors are dealt. Absent in older logs.
       */
      developers?: Developer[];
      kind: 'run.started';
      label: RunLabel;
      product: string;
      /**
       * What was real in the run. Absent in older logs, which are never shown as real.
       */
      reality?: RunReality;
      /**
       * The GitHub repository the run works on, as owner/name, where GitHub is real. Absent in
       * older logs.
       */
      repo?: string;
      runDate: string;
      scenario: string;
      session: string;
      teammate: string;
      you: string;
    }
  | {
      agentId: null | string;
      /**
       * Set where the background judge found it, rather than a tool.
       */
      by?: 'judge';
      /**
       * The injector's catalogue id for a planted defect.
       */
      defect?: string;
      file: string;
      id: string;
      /**
       * True where the trouble injector planted the defect, rather than the agent making it.
       */
      injected?: boolean;
      kind: 'finding.raised';
      line: number;
      message: string;
      rule: string;
      severity: 'error' | 'warning';
      stage: CodeStage;
      tool: FindingTool;
    }
  | {
      agentId: null | string;
      /**
       * The id of the finding it ends in place of a fix: the session judged it wrong.
       */
      id: string;
      kind: 'finding.dismissed';
      /**
       * Why, in the session's words, or null where the log has none.
       */
      reason: null | string;
      stage: Exclude<CodeStage, 'write-gate'>;
    }
  | {
      agentId: null | string;
      by: 'agent' | 'autofix' | 'formatter';
      defect?: string;
      /**
       * A few words on what was done. Absent in older logs.
       */
      fix?: string;
      id: string;
      injected?: boolean;
      kind: 'finding.fixed';
      stage: Exclude<CodeStage, 'write-gate'>;
    }
  | {
      agentId: null | string;
      check: CheckName;
      detail?: string;
      file?: string;
      kind: 'check.run';
      pullRequest: null | number;
      stage?: CodeStage;
      state: 'failed' | 'passed' | 'started';
    }
  | {
      agentId: null | string;
      decision: 'advise' | 'deny' | 'hold';
      hook: string;
      kind: 'guard';
      summary: string;
      tool: string;
    }
  | {
      agentId: null | string;
      hooksFired: number;
      /**
       * Cumulative counts. `agentId` null means the whole run.
       */
      kind: 'metrics';
      rulesRead: number;
      tokens: number;
      toolCalls: number;
    }
  | { agentId: null | string; kind: 'fix.applied'; pullRequest: null | number; what: string }
  | { agentId: null | string; kind: 'unattended'; what: string }
  | {
      agentId: string;
      /**
       * How many findings hold the turn.
       */
      findings: number;
      id: string;
      kind: 'stop.run';
      scope: 'agent' | 'turn';
      state: 'held' | 'passed' | 'started';
      text?: string;
    }
  | {
      agentId: string;
      /**
       * How many of the hold's rules a requirements card released, and how many a full read did.
       * Absent in older logs.
       */
      cards?: number;
      file: string;
      /**
       * The hold it ends. Absent in older logs.
       */
      id?: string;
      kind: 'gate.released';
      reads?: number;
    }
  | {
      agentId: string;
      agentType: string;
      description: string;
      /**
       * The login of the developer whose fleet this agent belongs to. Absent in older logs.
       */
      developer?: string;
      /**
       * The reasoning effort it runs at, and the skill that launched it. Absent in older logs.
       */
      effort?: 'high' | 'low' | 'medium';
      issue: null | number;
      kind: 'agent.launched';
      model: string;
      pullRequest: null | number;
      skill?: string;
    }
  | {
      agentId: string;
      file: string;
      /**
       * The hold's name, which the release that ends it repeats. Absent in older logs.
       */
      id?: string;
      kind: 'gate.held';
      rules: { id: string; title: string }[];
      /**
       * The hook's own opening words. Absent in older logs.
       */
      text?: string;
    }
  | {
      agentId: string;
      file: string;
      /**
       * The ids of the findings the judge raised, once it has ended.
       */
      findings: string[];
      id: string;
      kind: 'judge.run';
      /**
       * How many rules the change is judged against.
       */
      rules: number;
      stage: 'after-write' | 'commit';
      state: 'failed' | 'passed' | 'started';
    }
  | {
      agentId: string;
      file: string;
      id: string;
      kind: 'gate.advised';
      /**
       * The rules that attach to the write without holding it: none where the hook gives only their
       * number, which its `text` then carries.
       */
      rules: { id: string; title: string }[];
      text: string;
    }
  | {
      agentId: string;
      file: string;
      id: string;
      kind: 'prose.deferred';
      text: string;
    }
  | {
      agentId: string;
      files: string[];
      /**
       * How many findings refuse the commit.
       */
      findings: number;
      id: string;
      kind: 'commit.run';
      /**
       * The files the commit hook rewrote and staged again.
       */
      restaged: string[];
      /**
       * The commit's hash, once it has landed.
       */
      sha: null | string;
      state: 'committed' | 'refused' | 'restaged' | 'started';
      text?: string;
    }
  | {
      agentId: string;
      issue: null | number;
      kind: 'agent.moved';
      pullRequest: null | number;
      /**
       * The skill whose step the agent is now on. Absent in older logs.
       */
      skill?: string;
      station: Station;
    }
  | { agentId: string; kind: 'agent.activity'; target: string; tool: string }
  | {
      agentId: string;
      kind: 'agent.finished';
      status: 'completed' | 'failed' | 'stopped';
      tokensRead: null | number;
      wallSeconds: number;
    }
  | { agentId: string; kind: 'agent.progress'; state: string; step: number; steps: number }
  | { agentId: string; kind: 'agent.said'; text: string }
  | { agentId: string; kind: 'rule.read'; rule: string; title: string }
  | {
      author: string;
      base: string;
      behindBase: null | number;
      checks: 'failing' | 'none' | 'passing' | 'pending';
      children: number[];
      conflict: string;
      head: string;
      isDraft: boolean;
      isOwn: boolean;
      issue: null | number;
      kind: 'pr.state';
      leftOpen: boolean;
      merged: boolean;
      pullRequest: number;
      review: 'approved' | 'changes-requested' | 'commented' | 'none';
      title: string;
      unresolvedThreads: number;
    }
  | {
      author: string;
      issue: number;
      kind: 'issue.state';
      labels: string[];
      pullRequest: null | number;
      state: 'closed' | 'open';
      title: string;
    }
  | { author: string; kind: 'human.input'; text: string }
  | {
      branch: string;
      detail: Record<string, unknown>;
      event: 'checkpoint-requested' | 'owned' | 'pushed' | 'released' | 'rescued';
      kind: 'ledger';
      session: string;
    }
  | { by: 'autopilot'; chosen: string; kind: 'decision'; question: string }
  | {
      by?: string;
      /**
       * The review comment the reply answers, and the reply itself. Absent in older logs.
       */
      commentId?: string;
      kind: 'thread.replied';
      outcome: 'declined' | 'fixed' | 'open';
      pullRequest: number;
      reply?: string;
      sha: null | string;
      text: string;
    }
  | {
      depth: number;
      developer: string;
      id: string;
      kind: 'node.started';
      label?: string;
      model?: 'haiku' | 'opus' | 'sonnet';
      name: string;
      node: NodeKind;
      parent: null | string;
    }
  | {
      detail: string;
      developer: string;
      /**
       * The call this line is about: a later event with the same id updates it.
       */
      id: string;
      kind: 'chat.tool';
      result?: string;
      /**
       * A `held` call was denied by a hook and passes when it is made again: the second call is a
       * line of its own, so this one stays held.
       */
      state?: 'done' | 'failed' | 'held' | 'running';
      tool: string;
    }
  | { detail?: string; id: string; kind: 'node.state'; state: NodeState }
  | {
      developer: null | string;
      /**
       * One plain sentence for a viewer who does not know what a pull request is.
       */
      kind: 'caption';
      text: string;
      tone: CaptionTone;
    }
  | {
      developer: string;
      /**
       * The plan's name, which each revision of it repeats.
       */
      id: string;
      issue: number;
      kind: 'chat.plan';
      /**
       * The plan line by line, each with whether this revision changed it.
       */
      lines: { isChanged: boolean; text: string }[];
      /**
       * How many times it was revised, zero for the first.
       */
      revision: number;
    }
  | { developer: string; kind: 'chat.message' | 'chat.prompt'; text: string }
  | {
      developer: string;
      kind: 'chat.turn';
      /**
       * Whose move it is: Claude's while it or an agent it launched is at work, and the developer's
       * once nothing of theirs runs. CI on its own is nobody's work.
       */
      state: 'working' | 'yours';
    }
  | { developer: string; kind: 'developer.joined'; name: string }
  | { developer: string; kind: 'developer.left' }
  | { id: string; kind: 'node.ended'; state: 'done' | 'failed'; summary?: string }
  | {
      id: string;
      kind: 'node.rules';
      /**
       * The ids of the rules read, by topic, so a rule read twice counts once.
       */
      rules?: Record<string, string[]>;
      topics: Record<string, number>;
    }
  | {
      id: string;
      kind: 'node.step';
      state: 'done' | 'failed' | 'held' | 'running';
      step: NodeStepKind;
      text: string;
    }
  | { kind: 'run.finished' }
  | {
      kind: 'run.paused';
      /**
       * The pull request the moment is about, to show on GitHub, or null.
       */
      pr: null | number;
      /**
       * What just happened, as the footer says it, such as a review posted.
       */
      reason: string;
    }
  | {
      kind: 'session.state';
      name: string;
      session: string;
      state: 'blocked' | 'done' | 'failed' | 'stopped' | 'working';
    };

export type RunEvent = RunEventBody & { at: string; seq: number; source: Source };

export type RunEventKind = RunEvent['kind'];

export const parseRunEvent = (line: string): RunEvent => {
  const value: unknown = JSON.parse(line);
  if (
    typeof value !== 'object' ||
    value === null ||
    typeof (value as { kind?: unknown }).kind !== 'string' ||
    typeof (value as { at?: unknown }).at !== 'string'
  ) {
    throw new Error(`Not a run event: ${line.slice(0, 120)}`);
  }
  return value as RunEvent;
};
