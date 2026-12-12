import { describe, expect, it } from 'vitest';

import { keptEnvironment, levelEnvironment, sandboxOf } from '../../live/settings.mts';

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

  it('puts every agent on the level of its session', () => {
    expect(levelEnvironment({ effort: 'low', minutes: 60, model: 'sonnet' })).toStrictEqual({
      CLAUDE_CODE_EFFORT_LEVEL: 'low',
      CLAUDE_CODE_SUBAGENT_MODEL: 'sonnet',
      CLAUDE_CODE_SUBAGENT_MODEL_FORCE: '1',
    });
  });

  it('runs no command outside the sandbox on request, and hides the credentials from it', () => {
    const sandbox = sandboxOf({ folders: ['/checkout'], socket: '/tmp/api.sock' });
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
