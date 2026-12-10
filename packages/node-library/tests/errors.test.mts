import { describe, expect, it } from 'vitest';

import { errorCodeOf, messageOf } from '../src/errors.mts';

describe('errors', () => {
  it("reads an Error's own message", () => {
    expect(messageOf(new TypeError('the ledger is malformed'))).toBe('the ledger is malformed');
  });

  it('renders a thrown value that is not an Error as a string', () => {
    expect(messageOf('a bare string')).toBe('a bare string');
  });

  it.each<[string, unknown, unknown]>([
    [
      'a system error',
      Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }),
      'ECONNREFUSED',
    ],
    ['an error without a code', new Error('refused'), undefined],
    ['a thrown string', 'refused', undefined],
  ])('reads the code of %s', (_label, error, code) => {
    expect(errorCodeOf(error)).toStrictEqual(code);
  });
});
