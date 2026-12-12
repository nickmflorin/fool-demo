import { describe, expect, it } from 'vitest';

import { promptSeconds, typedPart } from '../../mission-control/src/entry/typing.ts';

const Prompt = 'pick up issue 3, and create a plan';

describe('a prompt typing itself', () => {
  it('shows a part that only grows, from its first letter to the whole prompt', () => {
    const parts = Array.from({ length: 200 }, (_, step) => typedPart(Prompt, step * 0.05));
    expect(parts.at(0)).toBe('p');
    expect(
      parts.every((part, index) => part.startsWith(parts.at(index - 1) ?? '') || index === 0),
    ).toBe(true);
    expect(parts.at(-1)).toBe(Prompt);
  });

  it('is typed whole before it is sent', () => {
    expect(typedPart(Prompt, promptSeconds(Prompt) - 0.5)).toBe(Prompt);
  });

  it('types the same way every time', () => {
    expect(typedPart(Prompt, 1)).toBe(typedPart(Prompt, 1));
  });
});
