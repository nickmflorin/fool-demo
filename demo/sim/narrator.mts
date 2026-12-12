import type { SimEventBody } from './events.mts';
import type { PrState, Sim } from './state.mts';
import type { DeveloperId } from './types.mts';

import { counted } from './flows/common.mts';

type BodyOf<Kind extends SimEventBody['kind']> = Extract<SimEventBody, { kind: Kind }>;

/**
 * Defines what each stage's checks are called where a conversation shows them, or null where the
 * stage is told another way.
 */
const HookText = {
  'after-write': 'After write',
  ci: null,
  commit: 'Commit hook',
  push: 'Push hook',
  stop: 'Stop hook',
  'write-gate': null,
} as const satisfies Record<BodyOf<'finding.raised'>['stage'], null | string>;

/**
 * Defines the tools a write goes through.
 */
const WriteTools = ['Edit', 'Write'] as const satisfies readonly string[];

/**
 * Defines what a line of a conversation says was called.
 */
type LineTool =
  | 'Agent'
  | 'Read'
  | 'Review'
  | 'Skill'
  | (typeof WriteTools)[number]
  | NonNullable<(typeof HookText)[keyof typeof HookText]>;

/**
 * Describes a line of a conversation that shows a skill or an agent at work.
 */
interface ToolLine {
  detail: string;
  developer: DeveloperId;
  tool: LineTool;
}

/**
 * Describes one step of an agent's work shown on a line of its own.
 */
interface StepLine extends ToolLine {
  id: string;
}

const FixerText = {
  agent: 'fixed by the agent',
  autofix: 'fixed automatically',
  formatter: 'fixed by the formatter',
} as const satisfies Record<BodyOf<'finding.fixed'>['by'], string>;

const VerdictText = {
  APPROVE: 'approved',
  COMMENT: 'commented on',
  REQUEST_CHANGES: 'requested changes on',
} as const satisfies Record<BodyOf<'review.posted'>['verdict'], string>;

/**
 * Tells each developer's conversation what their work does, as Claude's side of it: every skill
 * and top-level agent as a line that updates in place, each write, rule read and check of theirs
 * on a line of its own, and what happens on their pull requests as messages. The agents under an
 * agent only update its line.
 */
export class Narrator {
  /**
   * The line each node under an agent reports to.
   */
  readonly #ancestor = new Map<string, string>();
  /**
   * The steps waiting on an end, by the finding they show.
   */
  readonly #findings = new Map<string, { message: string; step: StepLine }>();
  readonly #lines = new Map<string, ToolLine>();
  /**
   * The pull request each top-level agent works on.
   */
  readonly #pullRequests = new Map<string, number>();
  /**
   * The agents at work under each line.
   */
  readonly #running = new Map<string, number>();
  readonly #sim: Sim;
  #stepCount = 0;
  /**
   * The writes under way, by agent and file.
   */
  readonly #writes = new Map<string, StepLine>();

  private constructor(sim: Sim) {
    this.#sim = sim;
  }

  public static of(sim: Sim): Narrator {
    return new Narrator(sim);
  }

  public hear(body: SimEventBody): void {
    switch (body.kind) {
      case 'agent.activity':
        for (const tool of WriteTools.filter(name => name === body.tool)) {
          this.#writing(body.agentId, body.target, tool);
        }
        break;
      case 'agent.finished':
      case 'agent.moved':
      case 'agent.said':
      case 'caption':
      case 'chat.answered':
      case 'chat.message':
      case 'chat.prompt':
      case 'chat.question':
      case 'chat.tool':
      case 'chat.turn':
      case 'ci.job':
      case 'ci.step':
      case 'decision':
      case 'developer.joined':
      case 'developer.left':
      case 'fix.applied':
      case 'guard':
      case 'human.input':
      case 'issue.state':
      case 'ledger':
      case 'metrics':
      case 'node.rules':
      case 'node.state':
      case 'pr.state':
      case 'run.finished':
      case 'run.paused':
      case 'run.started':
      case 'session.state':
      case 'thread.replied':
      case 'unattended':
        break;
      case 'agent.launched':
        this.#launched(body);
        break;
      case 'agent.progress':
        this.#update(body.agentId, 'running', body.state);
        break;
      case 'check.run':
        this.#checked(body);
        break;
      case 'ci.run':
        this.#ciRun(body);
        break;
      case 'code.written':
        this.#written(body);
        break;
      case 'finding.fixed':
        this.#fixed(body);
        break;
      case 'finding.raised':
        this.#raised(body);
        break;
      case 'gate.held':
        this.#waits(
          body,
          `write gate: read ${body.rules.map(({ title }) => title).join(' and ')} first`,
        );
        break;
      case 'gate.released':
        this.#waits(body, 'rules read, writing it now');
        break;
      case 'node.ended':
        this.#ended(body);
        break;
      case 'node.started':
        this.#started(body);
        break;
      case 'node.step':
        this.#reviewStage(body);
        break;
      case 'pr.stage':
        this.#staged(body);
        break;
      case 'review.posted':
        this.#reviewed(body);
        break;
      case 'rule.read':
        this.#show(body.agentId, {
          detail: `.rule-library/${body.rule}.md`,
          result: body.title,
          tool: 'Read',
        });
        break;
    }
  }

  #checked({ agentId, check, file, stage, state }: BodyOf<'check.run'>): void {
    const hook = stage === undefined ? null : HookText[stage];
    if (agentId === null || hook === null || file !== undefined) {
      return;
    }
    switch (state) {
      case 'failed':
      case 'started':
        break;
      case 'passed':
        this.#show(agentId, { detail: check, result: 'passed', tool: hook });
    }
  }

  #ciRun({ pullRequest, state }: BodyOf<'ci.run'>): void {
    const { author, planted } = this.#sim.pr(pullRequest);
    switch (state) {
      case 'cancelled':
        break;
      case 'failed':
        this.#sim.tell(
          author,
          [
            `CI failed on #${String(pullRequest)}:`,
            ...planted.map(
              ({ expected, name, received }) =>
                `  ${name}: expected ${expected}, received ${received}`,
            ),
          ].join('\n'),
        );
        break;
      case 'started':
        this.#sim.tell(author, `CI started on #${String(pullRequest)}.`);
        break;
      case 'passed':
        this.#sim.tell(author, `CI passed on #${String(pullRequest)}.`);
    }
  }

  #ended({ id, state, summary }: BodyOf<'node.ended'>): void {
    const line = this.#ancestor.get(id);
    if (line !== undefined) {
      const left = (this.#running.get(line) ?? 1) - 1;
      this.#running.set(line, left);
      this.#update(line, 'running', left === 0 ? 'all back' : `${counted(left, 'agent')} running`);
    }
    this.#update(id, state, summary);
    this.#lines.delete(id);
  }

  #finishWrite(key: string, result: string): void {
    const step = this.#writes.get(key);
    if (step !== undefined) {
      this.#writes.delete(key);
      this.#stepped(step, 'done', result);
    }
  }

  #fixed({ by, id }: BodyOf<'finding.fixed'>): void {
    const found = this.#findings.get(id);
    if (found !== undefined) {
      this.#findings.delete(id);
      this.#stepped(found.step, 'done', `${found.message}: ${FixerText[by]}`);
    }
  }

  #launched({
    agentId,
    agentType,
    description,
    developer,
    pullRequest,
  }: BodyOf<'agent.launched'>): void {
    if (developer === undefined || this.#ancestor.has(agentId)) {
      return;
    }
    if (pullRequest !== null) {
      this.#pullRequests.set(agentId, pullRequest);
    }
    this.#open(agentId, { detail: `${agentType}: ${description}`, developer, tool: 'Agent' });
  }

  #open(id: string, line: ToolLine): void {
    if (!this.#sim.talks(line.developer)) {
      return;
    }
    this.#lines.set(id, line);
    this.#update(id, 'running');
  }

  #openStep(agentId: string, tool: LineTool, detail: string): StepLine | undefined {
    const line = this.#lines.get(agentId);
    if (line === undefined) {
      return undefined;
    }
    this.#stepCount += 1;
    return {
      detail,
      developer: line.developer,
      id: `${agentId}:${String(this.#stepCount)}`,
      tool,
    };
  }

  #raised({ agentId, file, id, line, message, stage, tool }: BodyOf<'finding.raised'>): void {
    const hook = HookText[stage];
    if (agentId === null || hook === null) {
      return;
    }
    const step = this.#openStep(agentId, hook, `${tool} ${file}:${String(line)}`);
    if (step !== undefined) {
      this.#findings.set(id, { message, step });
      this.#stepped(step, 'running', message);
    }
  }

  #rebasing(pr: PrState, operation: BodyOf<'pr.stage'>['operation']): void {
    switch (operation) {
      case 'address':
      case 'ci':
      case 'land':
      case 'open':
      case 'review':
        break;
      case 'rebase':
        this.#sim.tell(
          pr.author,
          pr.conflictFiles.length === 0
            ? `Rebasing #${String(pr.number)} onto ${this.#sim.baseOf(pr)}.`
            : `#${String(pr.number)} conflicts with ${this.#sim.baseOf(pr)} on ` +
                `${pr.conflictFiles.join(' and ')}: resolving it.`,
        );
    }
  }

  #reviewed({ comments, findings, pullRequest, reviewer, verdict }: BodyOf<'review.posted'>): void {
    const { length } = findings;
    const found = findings.map(({ severity, text }, index) => {
      const comment = comments?.at(index);
      return (
        `\n  ${severity}: ${text}` +
        (comment === undefined ? '' : ` (${comment.file}:${String(comment.line)})`)
      );
    });
    const { author } = this.#sim.pr(pullRequest);
    if (author === reviewer) {
      this.#sim.tell(
        author,
        `My self-review of #${String(pullRequest)} left ` +
          `${counted(length, 'comment')}.${found.join('')}`,
      );
      return;
    }
    const what = `${VerdictText[verdict]} #${String(pullRequest)}${
      length === 0 ? '' : ` with ${counted(length, 'comment')}`
    }`;
    this.#sim.tell(reviewer, `I ${what}.${found.join('')}`);
    this.#sim.tell(author, `${this.#sim.nameOf(reviewer)} ${what}.${found.join('')}`);
  }

  #reviewStage({ id, step, text }: BodyOf<'node.step'>): void {
    switch (step) {
      case 'check':
      case 'ci':
      case 'gate':
      case 'merge':
      case 'note':
      case 'push':
      case 'rebase':
        break;
      case 'review':
        // The posted review is told by its own message.
        if (!text.startsWith('posted')) {
          this.#show(id, {
            detail: `#${String(this.#pullRequests.get(id) ?? '')} ${text}`,
            tool: 'Review',
          });
        }
    }
  }

  /**
   * Shows a step that is over as soon as it is told.
   */
  #show(
    agentId: string,
    { detail, result, tool }: Pick<StepLine, 'detail' | 'tool'> & { result?: string },
  ): void {
    const step = this.#openStep(agentId, tool, detail);
    if (step !== undefined) {
      this.#stepped(step, 'done', result);
    }
  }

  #staged({ operation, pullRequest, status }: BodyOf<'pr.stage'>): void {
    const pr = this.#sim.pr(pullRequest);
    switch (status) {
      case 'active':
        this.#rebasing(pr, operation);
        return;
      case 'done':
        break;
      case 'failed':
      case 'fixed':
      case 'skipped':
        return;
    }
    switch (operation) {
      case 'address':
      case 'ci':
      case 'review':
        break;
      case 'land':
        this.#sim.tell(pr.author, `#${String(pullRequest)} is merged into main.`);
        break;
      case 'rebase':
        this.#sim.tell(
          pr.author,
          `#${String(pullRequest)} is rebased onto ${this.#sim.baseOf(pr)} and pushed.`,
        );
        break;
      case 'open':
        this.#sim.tell(
          pr.author,
          `Opened ${pr.draft ? 'draft ' : ''}PR #${String(pullRequest)}: ${pr.title}${
            pr.stackedOn === null ? '' : `, stacked on #${String(pr.stackedOn)}`
          }`,
        );
    }
  }

  #started({ developer, id, label, name, node, parent }: BodyOf<'node.started'>): void {
    const above = parent === null ? undefined : (this.#ancestor.get(parent) ?? parent);
    switch (node) {
      case 'agent':
        switch (above === undefined ? undefined : this.#lines.get(above)?.tool) {
          case 'Agent':
            if (above !== undefined) {
              this.#ancestor.set(id, above);
              const running = (this.#running.get(above) ?? 0) + 1;
              this.#running.set(above, running);
              this.#update(above, 'running', `${counted(running, 'agent')} running`);
            }
            break;
          case 'Skill':
          case undefined:
            break;
        }
        break;
      case 'session':
        break;
      case 'skill':
        this.#open(id, {
          detail: label === undefined ? name : `${name} ${label}`,
          developer,
          tool: 'Skill',
        });
    }
  }

  #stepped(step: StepLine, state: 'done' | 'running', result?: string): void {
    this.#sim.emit('sessions', {
      ...step,
      kind: 'chat.tool',
      state,
      ...(result === undefined ? {} : { result }),
    });
  }

  #update(id: string, state: 'done' | 'failed' | 'running', result?: string): void {
    const line = this.#lines.get(id);
    if (line !== undefined) {
      this.#sim.emit('sessions', {
        ...line,
        id,
        kind: 'chat.tool',
        state,
        ...(result === undefined ? {} : { result }),
      });
    }
  }

  /**
   * Says what a write under way waits on.
   */
  #waits({ agentId, file }: { agentId: string; file: string }, result: string): void {
    const step = this.#writes.get(`${agentId}:${file}`);
    if (step !== undefined) {
      this.#stepped(step, 'running', result);
    }
  }

  /**
   * Opens the line of a write, unless the write gate already held it on one.
   */
  #writing(agentId: string, file: string, tool: (typeof WriteTools)[number]): void {
    const key = `${agentId}:${file}`;
    const step = this.#writes.has(key) ? undefined : this.#openStep(agentId, tool, file);
    if (step !== undefined) {
      this.#writes.set(key, step);
      this.#stepped(step, 'running');
    }
  }

  #written({ agentId, file, lines, stage, tool }: BodyOf<'code.written'>): void {
    switch (stage) {
      case 'held':
        this.#writing(agentId, file, tool);
        break;
      case 'written':
        this.#finishWrite(`${agentId}:${file}`, counted(lines, 'line'));
    }
  }
}
