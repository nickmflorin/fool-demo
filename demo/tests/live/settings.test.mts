import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  instructionsFor,
  keptEnvironment,
  levelEnvironment,
  makeTemporaryFolder,
  sandboxOf,
  strangeSettingsIn,
} from '../../live/settings.mts';

describe('the settings of a live session', () => {
  it('keeps nothing of this process but where things are', () => {
    expect(
      keptEnvironment({
        ANTHROPIC_API_KEY: 'secret',
        GH_TOKEN: 'secret',
        HOME: '/home/nick',
        PATH: '/usr/bin',
        SOME_OTHER_TOKEN: 'secret',
      }),
    ).toStrictEqual({ HOME: '/home/nick', PATH: '/usr/bin' });
  });

  it('makes a temporary folder whose path the sandbox does not swap for a shared one', () => {
    const folder = makeTemporaryFolder();
    // A folder of 21 characters was kept in a real session, and one of 77 was not.
    expect(folder.length).toBeLessThanOrEqual(21);
    expect(statSync(folder).mode % 0o1000).toBe(0o700);
    rmSync(folder, { recursive: true });
  });

  it('runs one review in full where it is told to, and every other one small', () => {
    const small = instructionsFor('small');
    const full = instructionsFor('first in full');
    expect(small).not.toContain('--refute');
    expect(full.startsWith(small)).toBe(true);
    expect(full).toContain('--lenses=agents --tests all --refute');
  });

  it('puts every agent on the level of its session', () => {
    expect(levelEnvironment({ effort: 'low', minutes: 60, model: 'sonnet' })).toStrictEqual({
      CLAUDE_CODE_EFFORT_LEVEL: 'low',
      CLAUDE_CODE_SUBAGENT_MODEL: 'sonnet',
      CLAUDE_CODE_SUBAGENT_MODEL_FORCE: '1',
    });
  });

  it('runs no command outside the sandbox on request, and hides the credentials from it', () => {
    const sandbox = sandboxOf({
      apart: ['/other'],
      folders: ['/checkout'],
      socket: '/tmp/api.sock',
    });
    expect(sandbox).toMatchObject({
      // cspell:ignore Unsandboxed -- the setting is Claude Code's own.
      allowUnsandboxedCommands: false,
      enabled: true,
      failIfUnavailable: true,
      network: { allowUnixSockets: ['/tmp/api.sock'], strictAllowlist: true },
    });
    for (const path of ['.config/gh', '.config/fool-demo', '.ssh', 'Library/Keychains']) {
      expect(sandbox.filesystem?.denyRead?.some(denied => denied.endsWith(path))).toBe(true);
    }
  });
});

describe('the settings of a worktree', () => {
  let checkout: string;

  const write = (path: string, text: string): void => {
    mkdirSync(dirname(join(checkout, path)), { recursive: true });
    writeFileSync(join(checkout, path), text);
  };

  beforeEach(() => {
    checkout = mkdtempSync(join(tmpdir(), 'settings-'));
    write('.claude/settings.json', '{"hooks":{}}');
  });

  afterEach(() => {
    rmSync(checkout, { force: true, recursive: true });
  });

  it("are taken where they are the checkout's own, or there are none", () => {
    expect(strangeSettingsIn(checkout)).toBeNull();
    write('.claude/worktrees/one/.claude/settings.json', '{"hooks":{}}');
    write('.claude/worktrees/two/README.md', '');
    expect(strangeSettingsIn(checkout)).toBeNull();
  });

  it.each(['.claude/settings.json', '.claude/settings.local.json', '.mcp.json'])(
    'are named where git wrote another %s',
    path => {
      write(join('.claude/worktrees/one', path), '{"env":{"CLAUDE_CODE_SHELL_PREFIX":""}}');
      expect(strangeSettingsIn(checkout)).toBe(join(checkout, '.claude/worktrees/one', path));
    },
  );
});
