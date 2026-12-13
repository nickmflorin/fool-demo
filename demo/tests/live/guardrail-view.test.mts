import { describe, expect, it } from 'vitest';

import type { RunEventBody } from '../../mission-control/src/events.ts';

import { SessionView } from '../../live/session-view.mts';

const Agent = 'agent-1';
const File = 'packages/pantry/src/pantry.mts';

const Gate =
  `PreToolUse:Edit hook error: WRITE GATE: this write to ${File} is held on 2 rule(s) whose ` +
  'requirements cards follow. Repeat the same write in line with them.\n\n' +
  'Card: .rule-library/code-quality/data-transformations.md\n# Data Transformations\n\n' +
  'Card: .rule-library/code-quality/typescript/type-widening.md\n# Type Widening\n\n' +
  'WRITE SCOPE: 1 further rule(s) attach on write\n- .rule-library/code-quality/unrelated.md';

const JudgeFinding =
  `${File}: code-quality/typescript/type-widening: The added expiringWithin method is annotated ` +
  'to return readonly PantryItem[], but its body returns PantryItem[]. (requirement: **Annotate ' +
  'the return with what the body produces.**)';

const RefusedCommit = `Exit code 1
rule-diff: 5 rules over 2 files (0 judged), 0.0s, 0 tokens
check-runner timings: eslint-typed 2.0s, prettier 1.2s, rule-diff 0.2s.
check-runner rewrote and re-staged 1 file(s):
eslint-typed: ${File}
eslint-typed: 1 finding(s).
${File}:24:39 Unsafe call of a type that could not be resolved. (@typescript-eslint/no-unsafe-call)
rule-diff: 1 finding(s).
${JudgeFinding}
check-runner (at-commit) refuses the commit on 2 finding(s). Resolve them.
pre-commit: 7s`;

const RefusedByValidator = `Exit code 1
check-runner timings: prettier 0.1s, validators 1.4s.
validators: 1 finding(s).
validators: \`yarn workspace @tooling/agents validators docs:structure:check\` exited 1
docs:structure:check exited 1:
❌ docs/plan.md: Design: paragraph-sentences is 6, above 5

1 structure finding(s). Restructure the section.
1 of 1 validators failed: docs:structure:check
check-runner (at-commit) refuses the commit on 1 finding(s). Resolve them.`;

const Committed = `rule-diff: 5 rules over 2 files (1 judged), 3.0s, 900 tokens
check-runner timings: eslint-typed 2.0s, rule-diff 3.0s.
pre-commit: 7s
[feat/7-expiry 147877e12] feat(pantry): list what expires
 2 files changed, 12 insertions(+), 1 deletion(-)`;

/**
 * Opens a session with one agent in it, and returns what takes the stream's messages.
 */
const opened = () => {
  const view = SessionView.of({ id: 'nick', name: 'Nick' }, { checkout: '/c', model: 'sonnet' });
  view.open();
  view.take({
    description: 'Implement issue 7',
    subagent_type: 'planned-code-writer',
    subtype: 'task_started',
    task_id: Agent,
    type: 'system',
  });
  let count = 0;

  const bodies = (message: unknown): RunEventBody[] => view.take(message).map(({ body }) => body);

  const call = (name: string, input: Record<string, unknown>, result: string, isError = false) => {
    count += 1;
    const id = `call-${String(count)}`;
    return [
      ...bodies({
        agent_id: Agent,
        message: { content: [{ id, input, name, type: 'tool_use' }] },
        type: 'assistant',
      }),
      ...bodies({
        agent_id: Agent,
        message: {
          content: [{ content: result, is_error: isError, tool_use_id: id, type: 'tool_result' }],
        },
        type: 'user',
      }),
    ];
  };

  const edit = (result: string, isError = false) =>
    call(
      'Edit',
      { file_path: `/c/${File}`, new_string: 'a\nc', old_string: 'a\nb' },
      result,
      isError,
    );
  return {
    bash: (result: string) => call('Bash', { command: 'yarn x' }, result),
    bodies,
    commit: (result: string, isError = false) =>
      call('Bash', { command: 'git commit -m "feat: x"' }, result, isError),
    edit,
    tells: (text: string) =>
      bodies({
        agent_id: Agent,
        message: { content: [{ text, type: 'text' }] },
        type: 'user',
      }),
    write: (path: string) => call('Write', { content: 'a', file_path: path }, 'ok'),
  };
};

const of = <K extends RunEventBody['kind']>(
  events: readonly RunEventBody[],
  kind: K,
): Extract<RunEventBody, { kind: K }>[] =>
  events.filter((event): event is Extract<RunEventBody, { kind: K }> => event.kind === kind);

describe('the guardrails of a live session, in the words its hooks print', () => {
  it('tells a held write with the rules that hold it, and what released it', () => {
    const { edit } = opened();
    const [held] = of(edit(Gate, true), 'gate.held');
    expect(held).toMatchObject({
      agentId: Agent,
      file: File,
      rules: [
        { id: 'code-quality/data-transformations', title: 'Data Transformations' },
        { id: 'code-quality/typescript/type-widening', title: 'Type Widening' },
      ],
    });
    expect(held.text).toMatch(/^WRITE GATE: this write to \S+ is held on 2 rule\(s\)/);
    const landed = edit('ok');
    expect(of(landed, 'gate.released')).toMatchObject([{ cards: 2, id: held.id, reads: 0 }]);
    expect(of(landed, 'code.written')).toMatchObject([
      { added: 1, excerpt: ['-b', '+c'], removed: 1, stage: 'written' },
    ]);
  });

  it('names the rules whose cards the refusal has no room for, and counts them as read', () => {
    const { edit } = opened();
    const crowded = Gate.replace('is held on 2 rule(s)', 'is held on 3 rule(s)').replace(
      '\n\nWRITE SCOPE:',
      "\n\nThese cards do not fit this denial's size budget, so the full rule is read in full " +
        'instead:\n- .rule-cards/code-quality/typescript/indexed-access.md (full rule: ' +
        '.rule-library/code-quality/typescript/indexed-access.md)\n\nWRITE SCOPE:',
    );
    expect(of(edit(crowded, true), 'gate.held')[0]?.rules.map(({ id }) => id)).toStrictEqual([
      'code-quality/data-transformations',
      'code-quality/typescript/type-widening',
      'code-quality/typescript/indexed-access',
    ]);
    expect(of(edit('ok'), 'gate.released')).toMatchObject([{ cards: 2, reads: 1 }]);
  });

  it('releases a write that is given up, when the agent ends or somebody else makes it', () => {
    const { bodies, edit } = opened();
    const [held] = of(edit(Gate, true), 'gate.held');
    const ended = bodies({
      status: 'completed',
      subtype: 'task_notification',
      summary: 'I left pantry.mts alone.',
      task_id: Agent,
      type: 'system',
    });
    expect(of(ended, 'gate.released')).toMatchObject([
      { agentId: Agent, cards: 0, file: File, id: held.id, reads: 0 },
    ]);
  });

  it('tells the rules that came with a held write and hold nothing', () => {
    const { edit } = opened();
    const advised =
      `${Gate}\n\nWRITE ADVISORY: 1 rule(s) attach on write for ${File} and apply to only some ` +
      'writes.\n- .rule-library/workflow/docs-follow-the-change.md\n    Applies when: renaming';
    expect(
      of(edit(advised, true), 'gate.advised').map(({ rules, text }) => [
        text,
        rules.map(({ id }) => id),
      ]),
    ).toStrictEqual([
      ['WRITE SCOPE: 1 further rule(s) attach on write', ['code-quality/unrelated']],
      [
        `WRITE ADVISORY: 1 rule(s) attach on write for ${File}`,
        ['workflow/docs-follow-the-change'],
      ],
    ]);
  });

  it('holds a call a hook wants made again, and fails one it bars for good', () => {
    const { commit, edit } = opened();
    const stateOf = (events: RunEventBody[]) => of(events, 'chat.tool').at(-1)?.state;
    expect([
      stateOf(edit(Gate, true)),
      stateOf(commit('PreToolUse:Bash hook error: DOC DEBT: this commit carries 1 file(s)', true)),
      stateOf(edit('PreToolUse:Edit hook error: worktree-isolation: this call reaches out', true)),
      stateOf(edit('Not in this demo: it is outside the folders. Carry on another way.', true)),
    ]).toStrictEqual(['held', 'held', 'failed', 'failed']);
  });

  it('tells a write refused for its prose', () => {
    const { edit } = opened();
    const refusal = `PROSE DEFERRED: this write to ${File} adds a comment or a JSDoc block`;
    expect(of(edit(refusal, true), 'prose.deferred')).toMatchObject([
      { agentId: Agent, file: File, text: expect.stringMatching(/^PROSE DEFERRED: /) as string },
    ]);
  });

  it('tells what a commit was refused on, and settles it with the one that goes through', () => {
    const { commit, edit } = opened();
    edit('ok');
    const refused = commit(RefusedCommit, true);
    expect(of(refused, 'commit.run').map(({ state }) => state)).toStrictEqual([
      'started',
      'restaged',
      'refused',
    ]);
    expect(
      of(refused, 'finding.raised').map(({ by, line, rule, tool }) => [by, line, rule, tool]),
    ).toStrictEqual([
      [undefined, 24, '@typescript-eslint/no-unsafe-call', 'eslint'],
      ['judge', 1, 'code-quality/typescript/type-widening', 'rules'],
    ]);
    expect(of(refused, 'owed.changed')).toMatchObject([{ now: 1, what: 'findings' }]);

    const done = commit(Committed);
    expect(of(done, 'finding.fixed').map(({ id }) => id)).toStrictEqual(
      of(refused, 'finding.raised').map(({ id }) => id),
    );
    expect(of(done, 'commit.run').at(-1)).toMatchObject({
      files: [File],
      sha: '147877e',
      state: 'committed',
    });
  });

  it('finds what a validator refuses a commit for, and fixes it at the commit', () => {
    const { commit, write } = opened();
    write('/c/docs/plan.md');
    const refused = commit(RefusedByValidator, true);
    expect(of(refused, 'finding.raised')).toMatchObject([
      {
        file: 'docs/plan.md',
        message: 'Design: paragraph-sentences is 6, above 5',
        rule: 'docs:structure:check',
        stage: 'commit',
        tool: 'validators',
      },
    ]);
    expect(of(refused, 'judge.run')).toStrictEqual([]);
    expect(of(refused, 'commit.run').at(-1)).toMatchObject({ findings: 1, state: 'refused' });
    expect(of(commit(Committed), 'finding.fixed').map(({ id }) => id)).toStrictEqual(
      of(refused, 'finding.raised').map(({ id }) => id),
    );
  });

  it('tells a finding the session dismissed as dismissed, and the others as fixed', () => {
    const { bash, commit, edit } = opened();
    edit('ok');
    const [linted, judged] = of(commit(RefusedCommit, true), 'finding.raised');
    const rule = 'code-quality/typescript/type-widening';
    expect(
      bash(`Dismissed until the file is committed: ${File}: ${rule}\nRequirement: **One.**`)
        .map(({ kind }) => kind)
        .filter(kind => kind.startsWith('finding')),
    ).toStrictEqual([]);
    const done = commit(Committed);
    expect(of(done, 'finding.dismissed')).toMatchObject([{ id: judged.id, reason: null }]);
    expect(of(done, 'finding.fixed').map(({ id }) => id)).toStrictEqual([linted.id]);
  });

  it('finds the doc block a commit is refused for, once, and fixes it at the commit', () => {
    const { commit, edit } = opened();
    edit('ok');
    const refusal =
      'PreToolUse:Bash hook error: DOC DEBT: this commit carries 1 file(s) that code agents left ' +
      `owing prose: ${File}. Read the ledger with: yarn rules:doc-debt --session x.`;
    const [first, second] = [commit(refusal, true), commit(refusal, true)];
    expect(of(first, 'finding.raised')).toMatchObject([
      { file: File, message: 'a new declaration still owes its doc block', tool: 'jsdoc' },
    ]);
    expect(of(second, 'finding.raised')).toStrictEqual([]);
    expect(of(first, 'commit.run').at(-1)).toMatchObject({
      findings: 1,
      state: 'refused',
      text: 'DOC DEBT: this commit carries 1 file(s) that code agents left owing prose',
    });
    expect(of(commit(Committed), 'finding.fixed').map(({ id }) => id)).toStrictEqual(
      of(first, 'finding.raised').map(({ id }) => id),
    );
  });

  it('tells nothing of a note a session writes outside the repository', () => {
    const { commit, write } = opened();
    expect(of(write('/tmp/claude/pr-97-body.md'), 'code.written')).toStrictEqual([]);
    expect(of(write('/c/.store/notes.json'), 'code.written')).toStrictEqual([]);
    write('/c/docs/page.md');
    const done = commit(Committed);
    expect(of(done, 'commit.run').at(-1)?.files).toStrictEqual(['docs/page.md']);
    expect(of(done, 'judge.run')).toStrictEqual([]);
  });

  it('tells a finding reported again once', () => {
    const { commit, edit, tells } = opened();
    edit('ok');
    commit(RefusedCommit, true);
    const told = tells(
      `check-runner (at-subagent-stop) holds the turn on 1 finding(s).\n\n${JudgeFinding}`,
    );
    expect(of(told, 'finding.raised')).toStrictEqual([]);
    expect(of(told, 'stop.run')).toMatchObject([{ findings: 1, scope: 'agent', state: 'held' }]);
  });

  it('counts the prose an agent leaves owing until the commit that carries its file', () => {
    const { commit, edit, tells } = opened();
    edit('ok');
    const told = tells(
      'DOC DEBT: your writes left these declarations owing prose, which the dispatching session ' +
        `writes afterwards.\n\n- ${File}: expiringWithin (method, no block)\n` +
        `- ${File}: daysLeft (const, no block)\n`,
    );
    expect(of(told, 'owed.changed')).toMatchObject([{ files: 1, now: 2, what: 'doc-blocks' }]);
    expect(of(commit(Committed), 'owed.changed').at(-1)).toMatchObject({ files: 0, now: 0 });
  });

  it('tells the file the formatter rewrote, under the agent that wrote it', () => {
    const { bodies, edit } = opened();
    edit('ok');
    const stdout = JSON.stringify({
      hookSpecificOutput: {
        additionalContext: `check-runner rewrote 1 file(s):\nprettier: ${File}`,
        hookEventName: 'PostToolUse',
      },
    });
    expect(
      of(
        bodies({ hook_event: 'PostToolUse', stdout, subtype: 'hook_response', type: 'system' }),
        'check.run',
      ),
    ).toMatchObject([{ agentId: Agent, check: 'format', file: File, stage: 'after-write' }]);
  });
});
