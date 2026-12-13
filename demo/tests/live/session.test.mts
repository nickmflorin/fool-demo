import { describe, expect, it, vi } from 'vitest';

import type { Launch } from '../../live/session.mts';
import type { RunEventBody } from '../../mission-control/src/events.ts';
import type { CanUseTool, Options } from '@anthropic-ai/claude-agent-sdk';

import { Masker } from '../../live/mask.mts';
import { LiveSession } from '../../live/session.mts';

const Token = 'fake:nicksfriend-ai-token';

/**
 * Starts a session over a launcher that keeps what it was started with and says nothing itself.
 */
const started = () => {
  const told: RunEventBody[] = [];
  const given: { options: Options } = { options: {} };

  const launch: Launch = ({ options }) => {
    given.options = options ?? {};

    const silent = async function* (): AsyncGenerator<never> {
      await new Promise(() => undefined);
    };
    return silent() as ReturnType<Launch>;
  };

  const session = LiveSession.start({
    apart: ['/other'],
    checkout: { path: '/checkout', ready: Promise.resolve() },
    confinement: {},
    developer: { id: 'nick', name: 'Nick' },
    environment: { GH_TOKEN: 'held-by-the-demo' },
    folders: ['/tmp'],
    launch,
    level: { effort: 'low', minutes: 60, model: 'sonnet' },
    masker: Masker.of([Token]),
    onTold: events => told.push(...events.map(({ body }) => body)),
    repository: 'nickmflorin/fool-demo',
    reviews: 'small',
    socket: '/tmp/api.sock',
  });

  const use = async (tool: string, input: Record<string, unknown>) => {
    await vi.waitFor(() => {
      expect(given.options.canUseTool).toBeDefined();
    });
    return (given.options.canUseTool as CanUseTool)(tool, input, {
      signal: new AbortController().signal,
      toolUseID: 't1',
    } as Parameters<CanUseTool>[2]);
  };
  return { given, session, told, use };
};

const question = {
  questions: [
    {
      header: 'CI',
      multiSelect: false,
      options: [
        { description: '', label: 'Not now' },
        { description: '', label: 'Fix it (Recommended)' },
      ],
      question: 'CI failed on #11. Fix it?',
    },
  ],
};

describe('a live session', () => {
  it('waits on a question until the developer answers it', async () => {
    expect.hasAssertions();
    const { session, told, use } = started();
    const asked = use('AskUserQuestion', question);
    await vi.waitFor(() => {
      expect(session.questions).toHaveLength(1);
    });
    const { id = '', text = '' } = session.questions.at(0) ?? {};
    expect(text).toBe('CI failed on #11. Fix it?\n1. Not now\n2. Fix it (Recommended)');
    expect(told.at(-1)).toMatchObject({ choices: ['y', 'n'], id, kind: 'chat.question' });
    session.answer(id, true);
    await expect(asked).resolves.toMatchObject({
      behavior: 'allow',
      updatedInput: { answers: { 'CI failed on #11. Fix it?': 'Fix it (Recommended)' } },
    });
    expect(told.at(-1)).toMatchObject({ answer: 'Fix it', id, kind: 'chat.answered' });
  });

  it.each([
    ['', 'Not now'],
    ['only the first one', 'only the first one'],
  ])('answers no with "%s" as "%s"', async (words, answer) => {
    expect.hasAssertions();
    const { session, use } = started();
    const asked = use('AskUserQuestion', question);
    await vi.waitFor(() => {
      expect(session.questions).toHaveLength(1);
    });
    session.answer(session.questions.at(0)?.id ?? '', false, words);
    await expect(asked).resolves.toMatchObject({
      updatedInput: { answers: { 'CI failed on #11. Fix it?': answer } },
    });
  });

  it('refuses a tool call the guard refuses, and lets the others run', async () => {
    expect.hasAssertions();
    const { use } = started();
    await expect(use('Bash', { command: 'gh issue view 1' })).resolves.toMatchObject({
      behavior: 'allow',
    });
    await expect(use('Bash', { command: 'gh auth token' })).resolves.toMatchObject({
      behavior: 'deny',
    });
  });

  it('masks a token in everything it tells', () => {
    const { session, told } = started();
    session.say(`use ${Token} to sign in`);
    expect(JSON.stringify(told)).not.toContain(Token);
    expect(told.at(0)).toMatchObject({ text: 'use [hidden] to sign in' });
  });

  it('starts with no key of its own, in a sandbox', async () => {
    expect.hasAssertions();
    const { given } = started();
    await vi.waitFor(() => {
      expect(given.options.env).toBeDefined();
    });
    expect(given.options.env).toMatchObject({ GH_TOKEN: 'held-by-the-demo' });
    expect(given.options.sandbox?.enabled).toBe(true);
    expect(given.options.settingSources).toStrictEqual(['project', 'local']);
  });
});
