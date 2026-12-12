import type { SimEventBody } from './events.mts';
import type { Sim } from './state.mts';
import type { DeveloperId } from './types.mts';

import { baseName, counted } from './flows/common.mts';

type BodyOf<Kind extends SimEventBody['kind']> = Extract<SimEventBody, { kind: Kind }>;

/**
 * Describes a line of a conversation that shows a skill or an agent at work.
 */
interface ToolLine {
  detail: string;
  developer: DeveloperId;
  tool: 'Agent' | 'Skill';
}

const VerdictText = {
  APPROVE: 'approved',
  COMMENT: 'commented on',
  REQUEST_CHANGES: 'requested changes on',
} as const satisfies Record<BodyOf<'review.posted'>['verdict'], string>;

/**
 * Tells each developer's conversation what their work does, as Claude's side of it: every skill
 * and top-level agent as a line that updates in place, and what happens on their pull requests as
 * messages. The agents under an agent only update its line.
 */
export class Narrator {
  /**
   * The line each node under an agent reports to.
   */
  readonly #ancestor = new Map<string, string>();
  readonly #lines = new Map<string, ToolLine>();
  /**
   * The agents at work under each line.
   */
  readonly #running = new Map<string, number>();
  readonly #sim: Sim;

  private constructor(sim: Sim) {
    this.#sim = sim;
  }

  public static of(sim: Sim): Narrator {
    return new Narrator(sim);
  }

  public hear(body: SimEventBody): void {
    switch (body.kind) {
      case 'agent.activity':
      case 'agent.finished':
      case 'agent.moved':
      case 'agent.said':
      case 'caption':
      case 'chat.answered':
      case 'chat.message':
      case 'chat.prompt':
      case 'chat.question':
      case 'chat.tool':
      case 'check.run':
      case 'ci.job':
      case 'ci.step':
      case 'code.written':
      case 'decision':
      case 'developer.joined':
      case 'developer.left':
      case 'finding.fixed':
      case 'finding.raised':
      case 'fix.applied':
      case 'guard':
      case 'human.input':
      case 'issue.state':
      case 'ledger':
      case 'metrics':
      case 'node.rules':
      case 'node.state':
      case 'node.step':
      case 'pr.state':
      case 'rule.read':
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
      case 'ci.run':
        this.#ciRun(body);
        break;
      case 'gate.held':
        this.#update(
          body.agentId,
          'running',
          `write held on ${baseName(body.file)}: ` +
            `${counted(body.rules.length, 'rule')} to read first`,
        );
        break;
      case 'gate.released':
        this.#update(body.agentId, 'running', `rules read, writing ${baseName(body.file)}`);
        break;
      case 'node.ended':
        this.#ended(body);
        break;
      case 'node.started':
        this.#started(body);
        break;
      case 'pr.stage':
        this.#staged(body);
        break;
      case 'review.posted':
        this.#reviewed(body);
        break;
    }
  }

  #ciRun({ pullRequest, state }: BodyOf<'ci.run'>): void {
    const { author, planted } = this.#sim.pr(pullRequest);
    switch (state) {
      case 'cancelled':
      case 'started':
        break;
      case 'failed':
        this.#sim.tell(
          author,
          `CI failed on #${String(pullRequest)}: ${planted.map(({ name }) => name).join(', ')}`,
        );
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

  #launched({ agentId, agentType, description, developer }: BodyOf<'agent.launched'>): void {
    if (developer === undefined || this.#ancestor.has(agentId)) {
      return;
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

  #reviewed({ comments, findings, pullRequest, reviewer, verdict }: BodyOf<'review.posted'>): void {
    const { length } = comments ?? findings;
    const { author } = this.#sim.pr(pullRequest);
    if (author === reviewer) {
      this.#sim.tell(
        author,
        `My self-review of #${String(pullRequest)} left ${counted(length, 'comment')}.`,
      );
      return;
    }
    const what = `${VerdictText[verdict]} #${String(pullRequest)}${
      length === 0 ? '' : ` with ${counted(length, 'comment')}`
    }`;
    this.#sim.tell(reviewer, `I ${what}.`);
    this.#sim.tell(author, `${this.#sim.nameOf(reviewer)} ${what}.`);
  }

  #staged({ operation, pullRequest, status }: BodyOf<'pr.stage'>): void {
    switch (status) {
      case 'active':
      case 'failed':
      case 'fixed':
      case 'skipped':
        return;
      case 'done':
        break;
    }
    const pr = this.#sim.pr(pullRequest);
    switch (operation) {
      case 'address':
      case 'ci':
      case 'rebase':
      case 'review':
        break;
      case 'land':
        this.#sim.tell(pr.author, `#${String(pullRequest)} is merged into main.`);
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
}
