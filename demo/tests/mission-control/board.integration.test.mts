import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { workTreeRootOf } from '@tooling/github/checkouts';

import { boardPreparer } from '../../mission-control/src/agents/board.ts';

describe('putting the board back before the agents open', () => {
  let root = '';

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'board-'));
    vi.stubEnv('FAKE_GITHUB_ROOT', root);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(root, { force: true, recursive: true });
  });

  it('says why it could not, and that nothing changed, where no board is there', async () => {
    expect.hasAssertions();

    const prepare = boardPreparer(workTreeRootOf(import.meta.dirname), ['--github', 'fake']);
    await expect(prepare(() => undefined, new AbortController().signal)).rejects.toThrow(
      /the fake is not up.*Nothing on the board was changed\.$/,
    );
  });
});
