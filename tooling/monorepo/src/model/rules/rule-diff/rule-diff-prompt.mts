import type { RuleDiffFileInput, RuleDiffPromptResult, RuleDiffRuleInput } from './types.mts';

import { RuleDiffMaxDeprecatedNames, RuleDiffMaxDiffCharacters } from '../../../config/checks.mts';
import { RuleId } from '../../../config/generated/rule-ids.mts';

import { RuleDiffPromptKind } from './types.mts';

/**
 * Defines what {@link buildRuleDiffPrompt} takes besides the rules and files: the deprecated names
 * the prompt lists.
 */
export interface BuildRuleDiffPromptOptions {
  readonly deprecatedNames: readonly string[];
}

const DeprecatedStatement = [
  'Each name below is declared with a JSDoc block carrying @deprecated, a member written as',
  'Owner.member. A changed line that adds a call, a render, an extension or a re-export of one of',
  `them breaches the ${RuleId.DeprecatedApis} rule.`,
].join('\n');

const deprecatedSectionOf = (names: readonly string[]): string[] => {
  if (names.length === 0) {
    return [];
  }
  const listed = names.slice(0, RuleDiffMaxDeprecatedNames);
  const unlisted = names.length - listed.length;
  return [
    '## Deprecated declarations',
    [
      DeprecatedStatement,
      ...listed.map(name => `- ${name}`),
      ...(unlisted > 0 ? [`${unlisted} more deprecated names are not listed.`] : []),
    ].join('\n'),
  ];
};

const TaskStatement = [
  'You review a code diff against written rules.',
  'Judge only the changed lines, those starting with + or -.',
  'Report a violation only when a changed line clearly breaches a quoted requirement of a rule',
  'listed below. Never report a style preference, and never a requirement of an unlisted rule.',
  'For each violation give the file, the rule stem, the requirement line quoted verbatim from',
  'the card, and a one-sentence reason.',
  'Reply with JSON only, no prose and no code fence, in this shape:',
  '{"violations":[{"file":"","reason":"","requirement":"","rule":""}]}',
  'An empty list means the diff complies.',
].join('\n');

export const buildRuleDiffPrompt = (
  rules: readonly RuleDiffRuleInput[],
  files: readonly RuleDiffFileInput[],
  { deprecatedNames }: BuildRuleDiffPromptOptions,
): RuleDiffPromptResult => {
  const oversized = files.filter(file => file.diff.length > RuleDiffMaxDiffCharacters);
  if (oversized.length > 0) {
    return { kind: RuleDiffPromptKind.Skipped, skipped: oversized.map(file => file.path) };
  }
  const ruleSections = rules.map(
    rule => `### Rule ${rule.stem} (governs: ${rule.paths.join(', ')})\n${rule.card}`,
  );
  return {
    kind: RuleDiffPromptKind.Prompt,
    prompt: [
      TaskStatement,
      '## Rules',
      ...ruleSections,
      ...deprecatedSectionOf(deprecatedNames),
      '## Diffs',
      ...files.map(file => `### ${file.path}\n${file.diff}`),
    ].join('\n\n'),
  };
};
