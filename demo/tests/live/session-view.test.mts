import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { StreamMessage } from '../../live/stream.mts';
import type { RunEventBody } from '../../mission-control/src/events.ts';

import { LiveDirectory } from '../../live/checkout.mts';
import { SessionView, withoutPaths } from '../../live/session-view.mts';

type BodyOf<Kind extends RunEventBody['kind']> = Extract<RunEventBody, { kind: Kind }>;

const Recordings = {
  issue: '../../live/recordings/issue.jsonl',
  nested: 'fixtures/nested.jsonl',
} as const satisfies Record<string, string>;

/**
 * Reads messages a real session streamed on 2026-12-12, cut down to the fields that are read and
 * with this machine's paths taken out.
 */
const recorded = (name: 'issue' | 'nested'): StreamMessage[] =>
  readFileSync(join(import.meta.dirname, Recordings[name]), 'utf8')
    .trim()
    .split('\n')
    .map(line => JSON.parse(line) as StreamMessage);

const open = (): { body: RunEventBody[]; view: SessionView } => {
  const view = SessionView.of(
    { id: 'nick', name: 'Nick' },
    { checkout: '/checkout', model: 'sonnet' },
  );
  return { body: view.open().map(({ body }) => body), view };
};

/**
 * Plays a recording from its developer's first words, replying once where the turn first ends.
 */
const played = (name: 'issue' | 'nested'): RunEventBody[] => {
  const { body, view } = open();
  body.push(...view.prompt('go').map(told => told.body));
  let replied = false;
  for (const message of recorded(name)) {
    body.push(...view.take(message).map(told => told.body));
    if (!replied && turnsOf(body).at(-1) === 'yours') {
      replied = true;
      body.push(...view.prompt('yes, go ahead').map(told => told.body));
    }
  }
  return body;
};

const of = <Kind extends RunEventBody['kind']>(
  bodies: readonly RunEventBody[],
  kind: Kind,
): BodyOf<Kind>[] => bodies.filter((body): body is BodyOf<Kind> => body.kind === kind);

const turnsOf = (bodies: readonly RunEventBody[]): string[] =>
  of(bodies, 'chat.turn').map(({ state }) => state);

const said = (text: string) => ({
  message: { content: [{ text, type: 'text' }] },
  type: 'assistant',
});

const Ended = { is_error: false, subtype: 'success', type: 'result' };

describe('the work tree of a live session', () => {
  it('puts each agent under the skill that launched it, and a later one too', () => {
    const nodes = of(played('issue'), 'node.started');
    const nameOf = new Map(nodes.map(({ id, name }) => [id, name]));
    expect(
      nodes.map(({ depth, name, parent }) => [depth, name, nameOf.get(parent ?? '') ?? null]),
    ).toStrictEqual([
      [0, 'Nick · orchestrator', null],
      [1, 'test-writer', 'Nick · orchestrator'],
      [1, 'pr-self-reviewing', 'Nick · orchestrator'],
      [2, 'pr-reviewer', 'pr-self-reviewing'],
      [2, 'pr-rule-reviewer', 'pr-self-reviewing'],
      [2, 'code-review', 'pr-self-reviewing'],
      [3, 'general-purpose', 'code-review'],
      [2, 'feedback-triager', 'pr-self-reviewing'],
      [2, 'feedback-triager', 'pr-self-reviewing'],
    ]);
  });

  it('puts the writers of a plan under the session, though it is all one turn', () => {
    const { body, view } = open();

    const skill = (name: string) => ({
      message: { content: [{ id: name, input: { skill: name }, name: 'Skill', type: 'tool_use' }] },
      type: 'assistant',
    });

    const agent = (name: string) => ({
      description: 'Work on issue 2',
      subagent_type: name,
      subtype: 'task_started',
      task_id: name,
      type: 'system',
    });

    for (const message of [
      skill('issue-planning'),
      agent('planned-code-writer'),
      agent('test-writer'),
      skill('ai-sweeping-doc-debt'),
      agent('prose-writer'),
      agent('code-fixer'),
      skill('docs-writing-plan'),
      agent('design-writer'),
    ]) {
      body.push(...view.take(message).map(told => told.body));
    }
    expect(of(body, 'node.started').map(({ name, parent }) => [name, parent])).toStrictEqual([
      ['Nick · orchestrator', null],
      ['issue-planning', 'nick/orchestrator'],
      ['planned-code-writer', 'nick/orchestrator'],
      ['test-writer', 'nick/orchestrator'],
      ['ai-sweeping-doc-debt', 'nick/orchestrator'],
      ['prose-writer', 'skill:ai-sweeping-doc-debt'],
      ['code-fixer', 'nick/orchestrator'],
      ['docs-writing-plan', 'nick/orchestrator'],
      ['design-writer', 'skill:docs-writing-plan'],
    ]);
    expect(of(body, 'node.ended').map(({ id }) => id)).toStrictEqual([
      'skill:issue-planning',
      'skill:ai-sweeping-doc-debt',
    ]);
  });

  it('has no path of this machine in anything it tells', () => {
    const clone = join(LiveDirectory, 'nickmflorin', 'fool-demo');
    const worktree = join(clone, '.claude', 'worktrees', 'one');
    expect(
      [
        `git -C ${worktree} status --short`,
        `git -C "${clone}" log`,
        `changed ${worktree}/packages/units/src/money.mts and ${clone}/README.md`,
        `this session works in ${clone}, and reaches ${worktree}`,
        `cat ${homedir()}/notes.md`,
      ].map(withoutPaths),
    ).toStrictEqual([
      'git status --short',
      'git log',
      'changed packages/units/src/money.mts and README.md',
      'this session works in the repository, and reaches the repository',
      'cat ~/notes.md',
    ]);
  });

  it.each([
    ['Issue 97: write the code', '', 97, null],
    ['Write the code', 'You own reorder.mts, for issue 97.', 97, null],
    ['PR 107: fix the comment', 'On pull request #107.', null, 107],
    ['Write the code', 'Issue 98 is stacked on issue 97.', null, null],
  ])('says what an agent is for where that is certain: %s', (description, prompt, issue, pull) => {
    const { view } = open();
    view.take({
      message: {
        content: [{ id: 'call', input: { description, prompt }, name: 'Agent', type: 'tool_use' }],
      },
      type: 'assistant',
    });
    const told = view.take({
      description,
      subagent_type: 'planned-code-writer',
      subtype: 'task_started',
      task_id: 'one',
      tool_use_id: 'call',
      type: 'system',
    });
    expect(
      of(
        told.map(({ body }) => body),
        'agent.launched',
      ),
    ).toMatchObject([{ issue, pullRequest: pull }]);
  });

  it('names a file whole, however deep the checkout is', () => {
    const view = SessionView.of(
      { id: 'nick', name: 'Nick' },
      { checkout: `/${'deep/'.repeat(30)}checkout`, model: 'sonnet' },
    );
    const path = '.rule-cards/code-quality/typescript/exhaustiveness/validated-finite-dispatch.md';
    const bodies = view
      .take({
        message: {
          content: [
            {
              id: 'a',
              input: {
                file_path: `/${'deep/'.repeat(30)}checkout/.claude/worktrees/one/${path}`,
              },
              name: 'Read',
              type: 'tool_use',
            },
          ],
        },
        type: 'assistant',
      })
      .map(({ body }) => body);
    expect(of(bodies, 'chat.tool').map(({ detail }) => detail)).toStrictEqual([path]);
  });

  it('puts an agent another agent launched under that agent', () => {
    expect(
      of(played('nested'), 'node.started').map(({ depth, name }) => [depth, name]),
    ).toStrictEqual([
      [0, 'Nick · orchestrator'],
      [1, 'worker'],
      [2, 'Explore'],
    ]);
  });

  it('ends every node but the session, and leaves shell commands out', () => {
    const bodies = played('issue');
    const ended = new Set(of(bodies, 'node.ended').map(({ id }) => id));
    const started = of(bodies, 'node.started');
    expect(started.filter(({ id }) => !ended.has(id)).map(({ name }) => name)).toStrictEqual([
      'Nick · orchestrator',
    ]);
    expect(started.some(({ label }) => label === 'Commit the fix and specs')).toBe(false);
  });

  it('tells the held write, the commit, the push and the pull request', () => {
    expect(of(played('issue'), 'node.step').map(({ state, text }) => [state, text])).toStrictEqual([
      ['held', 'write held: quantity.mts → 29 rules'],
      ['done', 'released: quantity.mts'],
      ['done', 'committed: fix/1-reorder-at-threshold'],
      ['done', 'pushed fix/1-reorder-at-threshold'],
      ['done', 'created pull request #11'],
    ]);
  });

  it('counts a rule once, however it was read', () => {
    const { view } = open();

    const read = (id: string, path: string) => ({
      message: { content: [{ id, input: { file_path: path }, name: 'Read', type: 'tool_use' }] },
      type: 'assistant',
    });

    const bodies = [
      read('a', '/checkout/.rule-library/code-quality/typescript/exhaustiveness.md'),
      read('b', '/checkout/.rule-cards/code-quality/typescript/exhaustiveness.md'),
    ].flatMap(message => view.take(message).map(({ body }) => body));
    expect(of(bodies, 'node.rules')).toMatchObject([{ topics: { TypeScript: 1 } }]);
  });
});

describe('the conversation of a live session', () => {
  it('ends every line it opens, and gives a nested agent none of its own', () => {
    for (const name of ['issue', 'nested'] as const) {
      const lines = of(played(name), 'chat.tool');
      const last = new Map(lines.map(({ id, state }) => [id, state]));
      expect([...last.values()]).not.toContain('running');
      expect(lines.some(({ detail }) => detail.startsWith('Explore'))).toBe(false);
    }
  });

  it('shows what an agent under an agent does, under the id of that agent', () => {
    const agents = of(played('nested'), 'agent.launched').map(({ agentId }) => agentId);
    const nested = of(played('nested'), 'node.started').filter(
      ({ id, parent }) => agents.includes(id) && agents.includes(parent ?? ''),
    );
    const calls = of(played('nested'), 'chat.tool').map(({ id }) => id.split(':', 1).join(''));
    expect(nested.length).toBeGreaterThan(0);
    expect(nested.filter(({ id }) => !calls.includes(id))).toStrictEqual([]);
  });

  it('names files as the repository does, not where this machine keeps them', () => {
    const details = of(played('issue'), 'chat.tool').map(({ detail }) => detail);
    expect(details).toContain('packages/units/src/quantity.mts');
    expect(details.filter(detail => detail.includes('/checkout'))).toStrictEqual([]);
  });

  it('says what a call is held for, where it is to be made again', () => {
    const held = of(played('issue'), 'chat.tool').filter(({ state }) => state === 'held');
    expect(held.map(({ result }) => result)).toStrictEqual([
      'held by the write gate: 29 rules to meet first',
      expect.stringMatching(/^held to meet \S+\.md.* first$/),
    ]);
  });

  it('says it stopped where the session ends on an error', () => {
    const { view } = open();
    view.prompt('go');
    const bodies = view
      .take({ is_error: true, subtype: 'error_max_budget_usd', type: 'result' })
      .map(({ body }) => body);
    expect(of(bodies, 'chat.message' as 'chat.message' & 'chat.prompt')).toMatchObject([
      { text: 'I had to stop: I reached the limit set for this session.' },
    ]);
  });

  it('tells nothing from a message it does not know', () => {
    const { view } = open();
    expect(
      [{ type: 'new_kind' }, null, 'text', { type: 'system' }].flatMap(m => view.take(m)),
    ).toStrictEqual([]);
  });
});

describe('whose move it is in a live session', () => {
  it('is handed over after the plan and at the end, and at no other time', () => {
    expect(turnsOf(played('issue'))).toStrictEqual([
      'yours',
      'working',
      'yours',
      'working',
      'yours',
    ]);
  });

  it('stays with Claude where its turn ends while an agent still runs', () => {
    const { view } = open();
    view.prompt('go');
    const started = {
      description: 'Review',
      subagent_type: 'pr-reviewer',
      subtype: 'task_started',
      task_id: 'a1',
      type: 'system',
    };
    const report = {
      status: 'completed',
      subtype: 'task_notification',
      task_id: 'a1',
      type: 'system',
    };

    const turns = (messages: unknown[]): string[] =>
      turnsOf(messages.flatMap(message => view.take(message).map(({ body }) => body)));

    expect(turns([started, Ended, report])).toStrictEqual([]);
    expect(turns([said('The review is in.'), Ended])).toStrictEqual(['yours']);
  });

  it('tells the code a session writes, held first where the write gate stops it', () => {
    const bodies = played('issue');
    const [held] = of(bodies, 'gate.held');
    expect(held.rules.length).toBeGreaterThan(0);
    expect(of(bodies, 'code.written').find(({ file }) => file === held.file)?.stage).toBe('held');
    expect(of(bodies, 'gate.released').map(({ file }) => file)).toContain(held.file);
  });

  it('names the model agents run on, whatever their launch asked for', () => {
    expect(new Set(of(played('issue'), 'agent.launched').map(({ model }) => model))).toStrictEqual(
      new Set(['sonnet']),
    );
  });

  it('tells the checks a commit ran, and which found problems', () => {
    const { view } = open();
    view.prompt('commit it');
    view.take({
      message: {
        content: [
          { id: 'c1', input: { command: 'git commit -m x' }, name: 'Bash', type: 'tool_use' },
        ],
      },
      type: 'assistant',
    });
    const told = view
      .take({
        message: {
          content: [
            {
              content:
                'check-runner timings: eslint-typed 1.4s, cspell 0.7s, validators 1.3s.\n' +
                'eslint-typed: 2 finding(s).',
              is_error: true,
              tool_use_id: 'c1',
              type: 'tool_result',
            },
          ],
        },
        type: 'user',
      })
      .map(({ body }) => body);
    expect(
      of(told, 'check.run').map(({ check, stage, state }) => [check, stage, state]),
    ).toStrictEqual([
      ['lint', 'commit', 'failed'],
      ['spelling', 'commit', 'passed'],
    ]);
  });

  it('tells the checks at the end of a turn that wrote code, and of no other turn', () => {
    const { view } = open();

    const ends = (stdout: string) =>
      of(
        view
          .take({ hook_event: 'Stop', stdout, subtype: 'hook_response', type: 'system' })
          .map(({ body }) => body),
        'check.run',
      ).map(({ check, stage, state }) => [check, stage, state]);

    const write = (id: string): void => {
      view.take({
        message: {
          content: [
            { id, input: { content: 'x', file_path: 'a.mts' }, name: 'Write', type: 'tool_use' },
          ],
        },
        type: 'assistant',
      });
      view.take({
        message: { content: [{ content: 'ok', tool_use_id: id, type: 'tool_result' }] },
        type: 'user',
      });
    };

    expect(ends('')).toStrictEqual([]);
    write('w1');
    expect(ends('')).toStrictEqual([
      ['lint', 'stop', 'passed'],
      ['spelling', 'stop', 'passed'],
    ]);
    write('w2');
    expect(ends('eslint: 2 finding(s).')).toStrictEqual([
      ['lint', 'stop', 'failed'],
      ['spelling', 'stop', 'passed'],
    ]);
  });

  it('counts an agent as running from its launch to its end', () => {
    const bodies = played('nested');
    const launched = of(bodies, 'agent.launched').map(({ agentId }) => agentId);
    expect(launched).toHaveLength(2);
    expect(
      of(bodies, 'agent.finished')
        .map(({ agentId }) => agentId)
        .toSorted(),
    ).toStrictEqual(launched.toSorted());
  });

  it('ends one step of a pull request where the next begins', () => {
    const { view } = open();
    view.prompt('review it and answer the review');

    const use = (id: string, skill: string): RunEventBody[] =>
      view
        .take({
          message: { content: [{ id, input: { skill }, name: 'Skill', type: 'tool_use' }] },
          type: 'assistant',
        })
        .map(({ body }) => body);

    use('s1', 'pr-self-reviewing');
    expect(of(use('s2', 'code-review'), 'node.ended')).toStrictEqual([]);
    expect(of(use('s3', 'pr-addressing'), 'node.ended').map(({ id }) => id)).toStrictEqual([
      'skill:s1',
    ]);
  });
});
