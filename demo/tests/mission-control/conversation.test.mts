import { describe, expect, it } from 'vitest';

import type { Chat } from '../../mission-control/src/entry/conversation.ts';
import type { RunEvent } from '../../mission-control/src/events.ts';

import {
  foldChat,
  initialChat,
  openQuestions,
  plansInReview,
} from '../../mission-control/src/entry/conversation.ts';
import { runningLines } from '../../mission-control/src/render/running.ts';
import { transcriptOf } from '../../mission-control/src/render/transcript.ts';

type Body = RunEvent extends infer Event
  ? Event extends RunEvent
    ? Omit<Event, 'at' | 'seq' | 'source'>
    : never
  : never;

const timed = (bodies: readonly Body[]) =>
  bodies.map((body, seq) => ({
    displayAt: seq,
    event: { ...body, at: '', seq, source: 'sessions' } as RunEvent,
    logAt: seq * 10,
  }));

const Empty = initialChat([
  { id: 'nick', name: 'Nick' },
  { id: 'mate', name: 'Teammate' },
] as never);

const said = (bodies: readonly Body[]): Chat => foldChat(Empty, timed(bodies));

const conversationOf = (chat: Chat, login: string) =>
  chat.conversations.find(conversation => conversation.login === login);

const entriesOf = (chat: Chat, login: string) => conversationOf(chat, login)?.entries;

type BodyOf<Kind extends Body['kind']> = Extract<Body, { kind: Kind }>;

const File = 'packages/pantry/src/reorder.mts';

const Rules = [
  { id: 'typescript/custom-errors', title: 'Custom Errors' },
  { id: 'typescript/result-pattern', title: 'Result Pattern' },
];

/**
 * Starts an agent of Nick's, launched by the session unless another agent is named.
 */
const started = (id: string, parent = 'nick/orchestrator'): BodyOf<'node.started'> => ({
  depth: 1,
  developer: 'nick',
  id,
  kind: 'node.started',
  label: 'Implement #1',
  name: 'issue-implementer',
  node: 'agent',
  parent,
});

const Session = {
  depth: 0,
  developer: 'nick',
  id: 'nick/orchestrator',
  kind: 'node.started',
  name: 'Nick',
  node: 'session',
  parent: null,
} as const satisfies Body;

const call = (id: string, more: Partial<BodyOf<'chat.tool'>> = {}): BodyOf<'chat.tool'> => ({
  detail: File,
  developer: 'nick',
  id,
  kind: 'chat.tool',
  tool: 'Edit',
  ...more,
});

const read = (id: string, rule: string, title: string): BodyOf<'chat.tool'> =>
  call(id, { detail: `.rule-library/${rule}.md`, result: title, tool: 'Read' });

const Held = { agentId: 'n3', file: File, kind: 'gate.held', rules: Rules } as const satisfies Body;
const Released = { agentId: 'n3', file: File, kind: 'gate.released' } as const satisfies Body;

const stepsOf = (bodies: readonly Body[], agent = 'n3') =>
  conversationOf(said([Session, started('n3'), ...bodies]), 'nick')?.agents.get(agent)?.steps;

const linesOf = (bodies: readonly Body[], room = 40): string[] => {
  const conversation = conversationOf(said(bodies), 'nick');
  return conversation === undefined
    ? []
    : transcriptOf(conversation, { room, size: 80, spinner: '*' }).lines.map(line =>
        line.map(({ text }) => text).join(''),
      );
};

describe('a write a live session has held', () => {
  const held = {
    agentId: 'n3',
    file: File,
    kind: 'gate.held',
    rules: [
      { id: 'code-quality/testing/spec-placement', title: 'spec placement' },
      { id: 'code-quality/testing/spec-structure', title: 'spec structure' },
    ],
    text: `WRITE GATE: this write to ${File} is held on 29 rule(s) whose cards follow.`,
  } as const satisfies Body;

  it('is one hold where a second edit made with it is held on the same rules', () => {
    expect(stepsOf([held, held, Released])).toMatchObject([{ isReleased: true, kind: 'hold' }]);
  });

  it("counts every rule its hook counts, past those it names, by the rules' own titles", () => {
    expect(stepsOf([held])?.at(-1)).toMatchObject({
      count: 29,
      rules: [{ title: 'Spec Placement' }, { title: 'Spec Structure' }],
    });
  });

  it.each([
    [29, '29 cards handed over, write made again'],
    [27, '27 cards handed over, 2 read in full, write made again'],
  ])('says what released it with %i cards handed over', (cards, words) => {
    expect(
      linesOf([Session, started('n3'), held, { ...Released, cards }])
        .join(' ')
        .replaceAll(/\s+/g, ' '),
    ).toContain(`+27 more · ${words}`);
  });
});

describe('a held write whose hook advises more rules', () => {
  const advised = (text: string, rules: { id: string; title: string }[]): Body => ({
    agentId: 'n3',
    file: File,
    id: 'advice',
    kind: 'gate.advised',
    rules,
    text,
  });

  it.each([
    [
      advised(`WRITE ADVISORY: 1 rule(s) attach on write for ${File}`, [
        { id: 'code-quality/reuse-before-creating', title: 'Reuse Before Creating' },
      ]),
      'WRITE ADVISORY: 1 rule(s) attach on write §\u00a0Reuse\u00a0Before\u00a0Creating',
    ],
    [
      advised(`WRITE SCOPE: 14 further rule(s) attach on write for ${File}, and the part`, []),
      'WRITE SCOPE: 14 further rule(s) attach on write',
    ],
  ])("says so in its hook's words, once the write is made again too", (advice, words) => {
    expect(linesOf([Session, started('n3'), Held, advice, Released]).join('\n')).toContain(words);
  });
});

describe('a stop that finds more while its first finding is fixed', () => {
  const found = (id: string, line: number): Body => ({
    agentId: 'nick/orchestrator',
    file: File,
    id,
    kind: 'finding.raised',
    line,
    message: 'Unexpected any',
    rule: 'no-explicit-any',
    severity: 'error',
    stage: 'stop',
    tool: 'eslint',
  });

  const lines = linesOf([
    Session,
    {
      agentId: 'nick/orchestrator',
      findings: 2,
      id: 'stop',
      kind: 'stop.run',
      scope: 'turn',
      state: 'held',
      text: 'check-runner (at-stop) holds the turn on 2 finding(s).',
    },
    found('f1', 3),
    started('n3'),
    { agentId: 'nick/orchestrator', by: 'agent', id: 'f1', kind: 'finding.fixed', stage: 'stop' },
    found('f2', 9),
  ]);

  it("is told once, in its hook's own words, with both findings under it", () => {
    const notice = lines.findIndex(line => line.includes('holds the turn on 2 finding(s).'));
    expect(lines.filter(line => line.includes('holds the turn'))).toHaveLength(1);
    expect(lines.slice(notice + 1, notice + 3)).toStrictEqual([
      expect.stringContaining('reorder.mts:3'),
      expect.stringContaining('reorder.mts:9'),
    ]);
  });
});

describe('the agents running now', () => {
  const agents = [Session, started('n3'), call('n3:c1')];

  it.each([55, 105])('says in full the file each writes in %i columns', size => {
    const conversation = conversationOf(said(agents), 'nick');
    const lines =
      conversation === undefined
        ? []
        : runningLines(conversation, { limit: 8, runClock: 9, size, spinner: '*', stopped: null });
    expect(lines.map(line => line.map(({ text }) => text).join(''))).toContainEqual(
      expect.stringContaining('Edit(reorder.mts)'),
    );
  });
});

describe('a conversation folded from a run', () => {
  it("keeps each developer's lines in their own conversation", () => {
    const chat = said([
      { developer: 'nick', kind: 'chat.prompt', text: 'pick up issue 1' },
      { developer: 'mate', kind: 'chat.message', text: 'On it.' },
    ]);
    expect(entriesOf(chat, 'nick')).toStrictEqual([{ kind: 'prompt', text: 'pick up issue 1' }]);
    expect(entriesOf(chat, 'mate')).toStrictEqual([{ kind: 'message', text: 'On it.' }]);
  });

  it('updates a call in place when its result arrives', () => {
    const chat = said([
      { detail: 'reorder.mts', developer: 'nick', id: 'c1', kind: 'chat.tool', tool: 'Edit' },
      { developer: 'nick', kind: 'chat.message', text: 'Meanwhile.' },
      {
        detail: 'reorder.mts',
        developer: 'nick',
        id: 'c1',
        kind: 'chat.tool',
        result: '133 lines',
        tool: 'Edit',
      },
    ]);
    expect(entriesOf(chat, 'nick')).toStrictEqual([
      { from: 0, kind: 'work', to: 1 },
      { kind: 'message', text: 'Meanwhile.' },
    ]);
    expect(conversationOf(chat, 'nick')?.steps).toStrictEqual([
      {
        change: null,
        detail: 'reorder.mts',
        id: 'c1',
        kind: 'call',
        result: '133 lines',
        state: 'done',
        tool: 'Edit',
      },
    ]);
  });

  it('takes in only the events it has not yet read', () => {
    const events = timed([
      { developer: 'nick', kind: 'chat.message', text: 'one' },
      { developer: 'nick', kind: 'chat.message', text: 'two' },
    ]);
    const halfway = foldChat(Empty, events.slice(0, 1));
    expect(foldChat(halfway, events)).toStrictEqual(foldChat(Empty, events));
  });

  it('holds a question open until its answer', () => {
    const question: Body = {
      developer: 'nick',
      id: 'q1',
      kind: 'chat.question',
      prompt: 'Approve the plan?',
    };
    const open = said([question]).conversations.flatMap(openQuestions);
    expect(open.map(({ id }) => id)).toStrictEqual(['q1']);
    const answered = said([
      question,
      { answer: 'yes', developer: 'nick', id: 'q1', kind: 'chat.answered' },
    ]);
    expect(answered.conversations.flatMap(openQuestions)).toStrictEqual([]);
  });

  it("is Claude's turn from a prompt until the run hands it back", () => {
    const prompt: Body = { developer: 'nick', kind: 'chat.prompt', text: 'plan issue 3' };
    const turnOf = (chat: Chat) => chat.conversations.at(0)?.isYourMove;
    expect(turnOf(said([prompt]))).toBe(false);
    expect(turnOf(said([prompt, { developer: 'nick', kind: 'chat.turn', state: 'yours' }]))).toBe(
      true,
    );
  });
});

describe("an agent's work", () => {
  it('stands under the agent, in the conversation that launched it', () => {
    const chat = said([Session, started('n3'), call('n3:1')]);
    expect(entriesOf(chat, 'nick')).toStrictEqual([{ id: 'n3', kind: 'agent' }]);
    expect(conversationOf(chat, 'nick')?.agents.get('n3')?.steps).toHaveLength(1);
    expect(conversationOf(chat, 'nick')?.steps).toStrictEqual([]);
  });

  it('puts an agent that an agent launched under its launcher', () => {
    const chat = said([Session, started('n3'), started('n4', 'n3')]);
    expect(entriesOf(chat, 'nick')).toHaveLength(1);
    expect(conversationOf(chat, 'nick')?.agents.get('n4')?.parent).toBe('n3');
    expect(stepsOf([started('n4', 'n3')])).toStrictEqual([
      { agent: 'n4', id: 'n4', kind: 'agent' },
    ]);
  });

  it('ends with what it did and when', () => {
    expect(
      conversationOf(
        said([
          Session,
          started('n3'),
          { id: 'n3', kind: 'node.ended', state: 'done', summary: '1 PR opened' },
        ]),
        'nick',
      )?.agents.get('n3'),
    ).toMatchObject({
      endedAt: 20,
      startedAt: 10,
      state: 'done',
      summary: '1 PR opened',
    });
  });

  it('tells rules read one after another as one step', () => {
    expect(
      stepsOf([
        read('n3:1', 'typescript/exhaustiveness', 'Exhaustiveness'),
        read('n3:2', 'typescript/signatures', 'Signatures'),
      ]),
    ).toMatchObject([{ kind: 'rules', titles: ['Exhaustiveness', 'Signatures'] }]);
  });
});

describe('a write the write gate holds', () => {
  it("names a rule by its page's title, with nothing the page says only of its own code", () => {
    const rule = {
      id: 'code-quality/style/commenting/jsdoc/applications/classes',
      title: 'Classes (code = `classes`, path = `classes`)',
    };
    expect(stepsOf([call('n3:1'), { ...Held, rules: [rule] }])).toMatchObject([
      { rules: [{ title: 'Classes' }] },
    ]);
  });

  it('names its rules, and marks each as it is read', () => {
    expect(
      stepsOf([call('n3:1'), Held, read('n3:2', 'typescript/custom-errors', 'Custom Errors')]),
    ).toMatchObject([
      {
        file: File,
        isReleased: false,
        kind: 'hold',
        rules: [
          { isRead: true, title: 'Custom Errors' },
          { isRead: false, title: 'Result Pattern' },
        ],
      },
    ]);
  });

  it.each<[string, readonly Body[]]>([
    ['the same call goes on', [call('n3:1'), Held, Released, call('n3:1', { result: '71 lines' })]],
    [
      'a second call makes it',
      [
        call('n3:1'),
        Held,
        call('n3:1', { result: 'held by the write gate', state: 'failed' }),
        Released,
        call('n3:2', { result: '71 lines' }),
      ],
    ],
  ])('stays told as held once it is made again, where %s', (_label, bodies) => {
    expect(stepsOf(bodies)).toMatchObject([
      { isReleased: true, kind: 'hold' },
      { kind: 'call', result: '71 lines', state: 'done' },
    ]);
  });

  it('is over once the write it held is made again and held on more rules', () => {
    const again: readonly Body[] = [
      call('n3:1'),
      Held,
      call('n3:2'),
      { ...Held, rules: [...Rules, { id: 'typescript/enums', title: 'Enums' }] },
      Released,
    ];
    expect(stepsOf(again)).toMatchObject([
      { isReleased: true, kind: 'hold' },
      { isReleased: true, kind: 'hold' },
    ]);
    expect(stepsOf(again.slice(0, -1))).toMatchObject([
      { isReleased: true, kind: 'hold' },
      { isReleased: false, kind: 'hold' },
    ]);
  });

  it('is told once where the call says it is held too', () => {
    expect(stepsOf([call('n3:1'), Held, call('n3:1', { state: 'held' })])).toMatchObject([
      { isReleased: false, kind: 'hold' },
    ]);
  });
});

describe('an agent whose report says nothing a viewer can use', () => {
  it.each(['{', 'Implement #1'])('is told by its task alone: "%s"', summary => {
    expect(
      linesOf([started('a'), { id: 'a', kind: 'node.ended', state: 'done', summary }]),
    ).toContain('● Agent(issue-implementer) ✓ Implement #1 (10s)');
  });
});

describe('a call a hook denied once', () => {
  it.each(['Agent', 'Bash'])('stays held beside the one made again, for %s', tool => {
    expect(
      stepsOf([
        call('n3:1', { detail: 'a step', tool }),
        call('n3:1', { detail: 'a step', result: 'one rule to read', state: 'held', tool }),
        call('n3:2', { detail: 'git status', result: 'clean', tool: 'Bash' }),
      ]),
    ).toMatchObject([
      { id: 'n3:1', kind: 'call', result: 'one rule to read', state: 'held' },
      { id: 'n3:2', kind: 'call', state: 'done' },
    ]);
  });
});

describe('a check that steps in', () => {
  const raised = {
    agentId: 'n3',
    file: File,
    id: 'f1',
    kind: 'finding.raised',
    line: 58,
    message: "Expected '==='",
    rule: 'eqeqeq',
    severity: 'error',
    stage: 'stop',
    tool: 'eslint',
  } as const satisfies Body;

  const ran = (state: 'failed' | 'passed', detail?: string): BodyOf<'check.run'> => ({
    agentId: 'n3',
    check: 'lint',
    ...(detail === undefined ? {} : { detail }),
    kind: 'check.run',
    pullRequest: null,
    stage: 'stop',
    state,
  });

  it('tells a finding once, with who fixed it', () => {
    expect(
      stepsOf([
        raised,
        ran('failed', '1 to fix'),
        { agentId: 'n3', by: 'agent', id: 'f1', kind: 'finding.fixed', stage: 'stop' },
        ran('passed'),
      ]),
    ).toMatchObject([
      { fixedBy: 'agent', id: 'f1', kind: 'finding' },
      { checks: ['lint'], kind: 'checks' },
    ]);
  });

  it('keeps when each finding was raised, so two stops are never told as one', () => {
    expect(stepsOf([raised, { ...raised, id: 'f2' }])).toMatchObject([
      { id: 'f1', raisedAt: 20 },
      { id: 'f2', raisedAt: 30 },
    ]);
  });

  const stop = (state: BodyOf<'stop.run'>['state'], text?: string): BodyOf<'stop.run'> => ({
    agentId: 'n3',
    findings: 1,
    id: 'n3-stop',
    kind: 'stop.run',
    scope: 'agent',
    state,
    ...(text === undefined ? {} : { text }),
  });

  it('hands a finding back by the stop that holds the turn, and each stop only its own', () => {
    const steps = stepsOf([
      stop('started'),
      stop('held', 'holds the turn on 1 finding(s).'),
      raised,
      stop('passed'),
      stop('held', 'holds the turn on 1 finding(s).'),
      { ...raised, id: 'f2' },
    ]);
    const stops = steps?.filter(({ kind }) => kind === 'stop');
    expect(stops).toMatchObject([{ isSettled: true }, { isSettled: false }]);
    expect(steps?.filter(({ kind }) => kind === 'finding')).toMatchObject(
      stops?.map(({ id }) => ({ notice: id })) ?? [],
    );
  });

  const commit = (
    state: BodyOf<'commit.run'>['state'],
    more: Partial<BodyOf<'commit.run'>> = {},
  ): BodyOf<'commit.run'> => ({
    agentId: 'n3',
    files: [File],
    findings: 0,
    id: 'k1',
    kind: 'commit.run',
    restaged: [],
    sha: null,
    state,
    ...more,
  });

  it('is told once, and not as the command that made it too', () => {
    const made = { detail: `git commit -m "fix" -- ${File}`, tool: 'Bash' };
    expect(
      stepsOf([
        call('n3:1', made),
        commit('started'),
        commit('committed', { sha: '82e67de' }),
        call('n3:1', { ...made, state: 'done' }),
      ]),
    ).toMatchObject([{ kind: 'commit', state: 'done' }]);
  });

  it('is told once where its command goes by what it is for', () => {
    const made = { detail: 'Commit the review fixes', tool: 'Bash' };
    const push = call('n3:2', { detail: 'Push the commit', state: 'done', tool: 'Bash' });
    expect(
      stepsOf([
        commit('started'),
        call('n3:1', made),
        commit('refused'),
        call('n3:1', { ...made, result: 'the checks ran', state: 'failed' }),
        { ...push, state: 'running' },
        push,
      ]),
    ).toMatchObject([{ kind: 'commit' }, { detail: 'Push the commit', kind: 'call' }]);
  });

  it('keeps a finding with the commit it refused when the next commit is refused too', () => {
    expect(
      stepsOf([
        commit('started'),
        { ...raised, stage: 'commit' },
        commit('refused', { text: 'refuses the commit on 1 finding(s).' }),
        commit('started', { id: 'k2' }),
        commit('refused', { id: 'k2', text: 'DOC DEBT: this commit carries 1 file(s)' }),
      ])?.filter(step => step.kind === 'finding'),
    ).toMatchObject([{ notice: 'k1' }]);
  });

  it('never counts a finding that was dismissed or left open as fixed', () => {
    const lines = linesOf([
      started('n3'),
      raised,
      { ...raised, id: 'f2' },
      { ...raised, id: 'f3', tool: 'validators' },
      { agentId: 'n3', by: 'agent', id: 'f1', kind: 'finding.fixed', stage: 'stop' },
      { agentId: 'n3', id: 'f2', kind: 'finding.dismissed', reason: null, stage: 'stop' },
      { id: 'n3', kind: 'node.ended', state: 'done', summary: '' },
    ])
      .join(' ')
      .replaceAll(/\s+/g, ' ');
    expect(lines).toContain('1 finding fixed · 1 finding dismissed · 1 finding left open');
  });

  it('names the check that found a finding, and says when it was dismissed', () => {
    const lines = linesOf([
      started('n3'),
      { ...raised, tool: 'validators' },
      { agentId: 'n3', id: 'f1', kind: 'finding.dismissed', reason: null, stage: 'stop' },
    ]).join(' ');
    expect(lines).toContain('documentation check ');
    expect(lines).toContain('· dismissed');
  });

  it('hands a finding to the commit being made, and not to one refused before it', () => {
    const found = { ...raised, by: 'judge', stage: 'commit' } as const;
    const bodies: readonly Body[] = [
      commit('started'),
      commit('refused'),
      commit('started', { id: 'k2' }),
      { ...ran('failed', '1 to fix'), stage: 'commit' },
      found,
      commit('refused', { id: 'k2' }),
    ];
    expect(stepsOf(bodies)?.filter(step => step.kind === 'finding')).toMatchObject([
      { notice: 'k2' },
      { id: found.id, notice: 'k2' },
    ]);
    const lines = linesOf([started('n3'), ...bodies]);
    expect(lines).not.toContainEqual(expect.stringContaining('1 to fix'));
    expect(lines).toContainEqual(expect.stringContaining('being fixed'));
  });

  it('tells a refused commit and the one that lands as one commit', () => {
    expect(
      stepsOf([
        commit('started'),
        { ...raised, stage: 'commit' },
        commit('refused', { text: 'refuses the commit on 1 finding(s).' }),
        { agentId: 'n3', by: 'agent', id: 'f1', kind: 'finding.fixed', stage: 'commit' },
        { ...ran('passed'), stage: 'commit' },
        commit('restaged', { restaged: [File] }),
        commit('committed', { sha: '82e67de' }),
      ]),
    ).toMatchObject([
      {
        checks: ['lint'],
        kind: 'commit',
        refusal: 'refuses the commit on 1 finding(s).',
        restaged: [File],
        sha: '82e67de',
        state: 'done',
      },
      { fixedBy: 'agent', kind: 'finding', notice: 'k1' },
    ]);
  });

  it('settles a failed check that named no finding when the check passes', () => {
    expect(stepsOf([ran('failed', '1 to fix'), ran('passed')])).toMatchObject([
      { check: 'lint', fixedBy: 'agent', kind: 'finding' },
    ]);
  });
});

describe('what runs and runs up beside the agents', () => {
  const judge = (state: BodyOf<'judge.run'>['state'], id = 'j1'): BodyOf<'judge.run'> => ({
    agentId: 'n3',
    file: File,
    findings: [],
    id,
    kind: 'judge.run',
    rules: 5,
    stage: 'after-write',
    state,
  });

  const beside = (bodies: readonly Body[]) =>
    conversationOf(said([Session, started('n3'), ...bodies]), 'nick');

  it('holds a file the judge reads until its verdict, and takes one that never started', () => {
    expect(beside([judge('started'), judge('passed', 'j2')])?.judges.size).toBe(1);
    expect(beside([judge('started'), judge('failed')])?.judges.size).toBe(0);
  });

  it('keeps the last total of what is owed', () => {
    const owed = (now: number): BodyOf<'owed.changed'> => ({
      agentId: 'n3',
      developer: 'nick',
      files: 1,
      kind: 'owed.changed',
      now,
      what: 'doc-blocks',
    });

    expect(beside([owed(3), owed(1)])?.owed).toMatchObject({
      'doc-blocks': { files: 1, now: 1 },
      findings: { now: 0 },
    });
  });

  it('keeps what a write changed on its line', () => {
    expect(
      stepsOf([
        call('n3:1'),
        {
          added: 2,
          agentId: 'n3',
          excerpt: ['+ a', '- b'],
          file: File,
          kind: 'code.written',
          lines: 3,
          removed: 1,
          stage: 'written',
          tool: 'Edit',
        },
        call('n3:1', { result: '3 lines' }),
      ]),
    ).toMatchObject([{ change: { added: 2, removed: 1 }, kind: 'call', state: 'done' }]);
  });
});

describe('a plan', () => {
  const plan = (revision: number, text: string): BodyOf<'chat.plan'> => ({
    developer: 'nick',
    id: 'plan-1',
    issue: 1,
    kind: 'chat.plan',
    lines: [
      { isChanged: false, text: 'Plan for #1: The boundary' },
      { isChanged: revision > 0, text },
    ],
    revision,
  });

  const prompt = { developer: 'nick', kind: 'chat.prompt', text: 'proceed' } as const;
  const message = { developer: 'nick', kind: 'chat.message', text: 'Meanwhile.' } as const;

  it('stays last while it is read, and takes its place once the developer answers', () => {
    expect(linesOf([plan(0, 'Change the bound.'), message]).at(-1)).toBe('  Change the bound.');
    expect(linesOf([plan(0, 'Change the bound.'), message, prompt]).at(-1)).toBe('> proceed');
  });

  it('is not kept last where Claude goes on without waiting for an answer', () => {
    const lines = linesOf([
      Session,
      {
        depth: 1,
        developer: 'nick',
        id: 'plan-1',
        kind: 'node.started',
        name: 'issue-planning',
        node: 'skill',
        parent: 'nick/orchestrator',
      },
      plan(0, 'Change the bound.'),
      { id: 'plan-1', kind: 'node.ended', state: 'done' },
      message,
    ]);
    expect(lines.at(-1)).toContain('Meanwhile.');
  });

  it.each([20, 12])('keeps its title, its change and its end in sight in %i rows', room => {
    const long = 'a line of the plan that is too long for one row of this tile, so it wraps';
    const lines = linesOf(
      [
        { ...prompt, text: 'plan it' },
        {
          ...plan(1, ''),
          lines: [
            { isChanged: false, text: 'Plan for #1: The boundary' },
            { isChanged: true, text: 'Changed: cover zero' },
            ...Array.from({ length: 10 }, () => ({ isChanged: false, text: `${long} ${long}` })),
            { isChanged: false, text: 'Agents' },
            { isChanged: false, text: '- test-writer: the specs' },
            { isChanged: false, text: 'Say what to change, or say proceed.' },
          ],
        },
      ],
      room,
    );
    // The prompt it answers is held over the first two rows.
    const shown = lines.slice(-room).slice(2);
    expect(shown.at(-1)).toContain('say proceed');
    expect(shown).toContainEqual(expect.stringContaining('Plan for #1: The boundary'));
    expect(shown).toContain('+ Changed: cover zero');
    expect(shown).toContainEqual(expect.stringContaining('test-writer'));
  });

  it('is read from the message a live session gives it in, with what its revision changed', () => {
    const given = (change: string): BodyOf<'chat.message' | 'chat.prompt'> => ({
      developer: 'nick',
      kind: 'chat.message',
      text: `**Plan for #1: The boundary**\n\n**Tests**\n\n- \`a.test.mts\`: ${change}`,
    });

    expect(
      entriesOf(said([given('at the bound'), prompt, given('at zero')]), 'nick')?.at(-1),
    ).toStrictEqual({
      id: 'message/1',
      issue: 1,
      kind: 'plan',
      lines: [
        { isChanged: false, text: 'Plan for #1: The boundary' },
        { isChanged: false, text: 'Tests' },
        { isChanged: true, text: '- a.test.mts: at zero' },
      ],
      revision: 1,
    });
  });

  it('is read from a message that opens in a sentence of its own, with what it says first', () => {
    const steps = 'Change the bound.\n\n## Tests\n\n- Cover zero.';

    const given = (text: string) =>
      entriesOf(said([{ developer: 'nick', kind: 'chat.message', text }]), 'nick')?.map(entry =>
        entry.kind === 'plan' ? [entry.issue, entry.lines.at(0)?.text] : entry.kind,
      );

    expect(
      given(`Here's the plan for issue #1. Nothing is written yet.\n\n${steps}`),
    ).toStrictEqual([[1, "Here's the plan for issue #1. Nothing is written yet."]]);
    expect(given(`I read the issue.\n\n## Plan for #7: The shelf\n\n${steps}`)).toStrictEqual([
      'message',
      [7, 'Plan for #7: The shelf'],
    ]);
    expect(given('The plan for issue #7 is on draft pull request #11.')).toStrictEqual(['message']);
  });

  describe('on a draft pull request', () => {
    const asked = (text: string): Body => ({ developer: 'nick', kind: 'chat.prompt', text });
    const report = (text: string): Body => ({ developer: 'nick', kind: 'chat.message', text });

    const skill = (name: string): Body => ({
      depth: 1,
      developer: 'nick',
      id: name,
      kind: 'node.started',
      name,
      node: 'skill',
      parent: Session.id,
    });

    const link = 'https://github.com/larder/larder/pull/8';
    const opened = report(
      `The draft PR for issue 3 is open: ${link}\n\n- **Change:** a query\n- **Phase:** one`,
    );

    const plans = (bodies: readonly Body[]) =>
      entriesOf(said([Session, ...bodies]), 'nick')?.flatMap(entry =>
        entry.kind === 'plan'
          ? [[entry.issue, entry.revision, ...entry.lines.map(line => line.text)]]
          : [],
      );

    it('is read from the report the planning skill closes with', () => {
      expect(
        plans([asked('open a draft PR with a plan'), skill('docs-writing-plan'), opened]),
      ).toStrictEqual([
        [
          3,
          0,
          'Plan for #3 on draft PR #8',
          'The draft PR for issue 3 is open: #8',
          '- **Change:** a query',
          '- **Phase:** one',
        ],
      ]);
    });

    it('stays in full above the report of its revision', () => {
      const revised = report('I added it and pushed to PR 8.\n\nThe Design says so.\n\nDone.');
      const bodies = [
        asked('open a draft PR with a plan'),
        skill('docs-writing-plan'),
        opened,
        asked('cover an item with no date'),
        skill('docs-revising-plan'),
        revised,
      ];
      expect(plans(bodies)?.map(told => told.slice(0, 3))).toStrictEqual([
        [3, 0, 'Plan for #3 on draft PR #8'],
        [3, 1, 'Plan for #3 on draft PR #8'],
      ]);
      const lines = linesOf([Session, ...bodies]);
      expect(lines).toContainEqual(expect.stringContaining('Change: a query'));
      expect(lines).toContainEqual(expect.stringContaining('draft PR #8 · revised'));
    });

    it('is not read from a report of other work', () => {
      expect(plans([asked('fix issue 3'), skill('pr-addressing'), opened])).toStrictEqual([]);
      expect(
        plans([asked('plan it'), skill('docs-writing-plan'), asked('start'), opened]),
      ).toStrictEqual([]);
    });
  });

  it('waits on nobody once the session that gave it has worked on', () => {
    const given: readonly Body[] = [
      { developer: 'nick', kind: 'chat.message', text: 'Plan for #1: The boundary\n- One\n- Two' },
    ];
    const yours: Body = { developer: 'nick', kind: 'chat.turn', state: 'yours' };
    const work: Body = {
      detail: File,
      developer: 'nick',
      id: 'call-1',
      kind: 'chat.tool',
      state: 'done',
      tool: 'Edit',
    };

    const waiting = (bodies: readonly Body[]) => {
      const conversation = conversationOf(said(bodies), 'nick');
      return conversation === undefined ? [] : plansInReview(conversation);
    };

    expect(waiting([...given, yours])).toHaveLength(1);
    expect(waiting([...given, work, yours])).toHaveLength(0);
  });

  it('gives a revised plan in full and the one before it in a line', () => {
    const lines = linesOf([plan(0, 'Change the bound.'), prompt, plan(1, 'Cover zero.')]);
    expect(lines.filter(line => line.includes('Plan for #1'))).toStrictEqual([
      expect.stringContaining('revised below'),
      expect.stringContaining('The boundary · revised'),
    ]);
    expect(lines).not.toContain('  Change the bound.');
    expect(lines).toContain('+ Cover zero.');
  });
});
