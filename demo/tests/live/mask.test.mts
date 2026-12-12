import { describe, expect, it } from 'vitest';

import { Masked, Masker } from '../../live/mask.mts';

const Secret = 'not-a-real-secret-value/1';
/**
 * Defines text with a token's shape, put together here so no scanner takes it for one.
 */
const TokenShaped = ['ghp', 'a1B2'.repeat(9)].join('_');

const masker = Masker.of([Secret, 'short', '']);

describe('masking', () => {
  it('hides a known secret in every form it can take', () => {
    const forms = [
      Secret,
      encodeURIComponent(Secret),
      Buffer.from(Secret).toString('base64'),
      Buffer.from(`x-access-token:${Secret}`).toString('base64'),
    ];
    for (const form of forms) {
      const masked = masker.text(`git push https://x-access-token:${form}@github.com/a/b`);
      expect(masked).toContain(Masked);
      expect(masked).not.toContain(form.replace(/=+$/, ''));
    }
  });

  it('hides anything shaped like a token, whether or not it is known', () => {
    expect(Masker.of([]).text(`found ${TokenShaped} here`)).toBe(`found ${Masked} here`);
  });

  it('masks every string of an event and leaves the rest alone', () => {
    const event = {
      detail: `echo ${Secret}`,
      kind: 'chat.tool',
      rules: { topic: [Secret, 'short'] },
      seq: 4,
    };
    expect(masker.value(event)).toStrictEqual({
      detail: `echo ${Masked}`,
      kind: 'chat.tool',
      rules: { topic: [Masked, 'short'] },
      seq: 4,
    });
  });
});
