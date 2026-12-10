import { describe, expect, it } from 'vitest';

import { invocationDir } from '../../src/cli/invocation.mts';

describe('cli', () => {
  it('resolves arguments against the directory yarn was launched from', () => {
    expect(invocationDir({ INIT_CWD: '/repo/packages/auth/scripts' }, '/repo/packages/auth')).toBe(
      '/repo/packages/auth/scripts',
    );
  });

  it('falls back to the working directory when yarn did not launch the process', () => {
    expect(invocationDir({}, '/repo/packages/auth')).toBe('/repo/packages/auth');
  });
});
