import { describe, expect, it } from 'vitest';

import { ruleCard } from '../../mission-control/src/rule-cards.ts';

describe('the card of a rule', () => {
  it('says what the rule is and what it requires, in the card’s words', () => {
    const card = ruleCard('code-quality/error-handling/custom-errors');
    expect(card?.title).toBe('Custom Errors');
    expect(card?.summary).toContain('A module reports an expected failure');
    expect(card?.bullets).toContain(
      'There is one class per thing a caller would do differently, no more.',
    );
  });

  it('comes from the full rule where it has no card', () => {
    const card = ruleCard('code-quality/testing/spec-placement');
    expect(card?.title).toBe('Spec Placement');
    expect(card?.bullets.length).toBeGreaterThan(0);
  });

  it('shows no markdown and no path to another page', () => {
    const { bullets = [] } = ruleCard('code-quality/error-handling/result-pattern') ?? {};
    expect(bullets.length).toBeGreaterThan(2);
    expect(bullets.filter(text => /`|\*\*|docs\//.test(text))).toStrictEqual([]);
  });

  it('is undefined for a rule the repository does not have', () => {
    expect(ruleCard('code-quality/no-such-rule')).toBeUndefined();
  });
});
