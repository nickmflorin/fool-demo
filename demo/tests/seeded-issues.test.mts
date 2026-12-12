import { describe, expect, it } from 'vitest';

import type { LockData } from '../scenario/lock.mts';

import { seededIssuesOf, withIssueNumbers } from '../scenario/seeded-issues.mts';

const lockWith = (items: LockData['items']): LockData => ({
  base: 'base',
  items,
  preserved: { branches: [], issues: [], pullRequests: [] },
  repository: 'presenter/fool-demo',
  seededAt: '2026-12-12T12:00:00.000Z',
  skipped: [],
  version: 1,
});

describe('seededIssuesOf', () => {
  it('keeps each key while the number follows the last seed', () => {
    const numberOf = (lock: LockData | null) =>
      seededIssuesOf(lock).find(({ key }) => key === 'grams-to-ounces')?.number;

    expect(numberOf(lockWith({ 'issue:grams-to-ounces': { number: 4 } }))).toBe(4);
    expect(numberOf(lockWith({ 'issue:grams-to-ounces': { number: 84 } }))).toBe(84);
    expect(numberOf(null)).toBeNull();
  });

  it('names the keys presets use, who each issue is for and what it depends on', () => {
    expect(
      seededIssuesOf(null).map(({ assignee, dependsOn, key }) => [key, assignee, dependsOn]),
    ).toStrictEqual([
      ['low-stock-boundary', 'presenter', null],
      ['reorder-case-size', 'presenter', null],
      ['shopping-list-endpoint', 'presenter', null],
      ['grams-to-ounces', 'peer', null],
      ['multi-household', null, null],
      ['money-minor-units', 'peer', null],
      ['expiry-window', 'peer', null],
      ['money-format-parts', 'peer', null],
      ['extract-stock-level', 'presenter', null],
      ['api-stock-level', 'presenter', 'extract-stock-level'],
    ]);
  });
});

describe('withIssueNumbers', () => {
  it('names each developer as given, and fails where no name was', () => {
    const text = '{{teammate}} is working on it, and {{presenter}} reviews it';
    expect(withIssueNumbers(text, [], { presenter: '@nick', teammate: '@friend' })).toStrictEqual({
      data: '@friend is working on it, and @nick reviews it',
    });
    expect(withIssueNumbers(text, []).error?.message).toBe(
      'The prompt names the teammate, and no name was given.',
    );
  });

  const issues = [
    { key: 'extract-stock-level', number: 89 },
    { key: 'api-stock-level', number: 90 },
    { key: 'grams-to-ounces', number: null },
  ];

  it('fills every placeholder with the bare number, a repeated one included', () => {
    expect(
      withIssueNumbers(
        'pick up issues {{extract-stock-level}} and {{api-stock-level}}, ' +
          'and stack #{{api-stock-level}} on #{{extract-stock-level}}',
        issues,
      ),
    ).toStrictEqual({ data: 'pick up issues 89 and 90, and stack #90 on #89' });
  });

  it('leaves a text with no placeholder as it is', () => {
    expect(withIssueNumbers('address the feedback', issues)).toStrictEqual({
      data: 'address the feedback',
    });
  });

  it.each([
    ['an unknown key', '{{grams}}', 'No seeded issue has the key "grams".'],
    [
      'an issue that was not filed',
      '{{grams-to-ounces}}',
      'The issue "grams-to-ounces" has no number. Seed the scenario first.',
    ],
  ])('refuses %s rather than leaving the prompt half filled', (_case, text, message) => {
    expect(withIssueNumbers(`pick up issue ${text}`, issues).error?.message).toBe(message);
  });
});
