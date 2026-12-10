import { describe, expect, it, vi } from 'vitest';

import { Command } from '../../src/cli/command.mts';
import { exitStatusOf } from '../../src/cli/exit-status.mts';

const errorOf = (argv: readonly string[]) => {
  const result = Command.named('tool').version('1.2.3').parseArguments(argv);
  if (result.error === undefined) {
    throw new Error('the parse was expected to fail');
  }
  return result.error;
};

describe('exitStatusOf', () => {
  it.each<[string, readonly string[], 'error' | 'out', 'error' | 'out', 0 | 2]>([
    ['a help request', ['--version'], 'out', 'error', 0],
    ['invalid input', ['--bogus'], 'error', 'out', 2],
  ])(
    'writes the message of %s to its stream and returns its status',
    (_label, argv, stream, otherStream, status) => {
      const write = { error: vi.fn(), out: vi.fn() };
      const error = errorOf(argv);
      expect(exitStatusOf(error, write)).toBe(status);
      expect(write[stream].mock.calls).toStrictEqual([[error.message]]);
      expect(write[otherStream].mock.calls).toStrictEqual([]);
    },
  );
});
