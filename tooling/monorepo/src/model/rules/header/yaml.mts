import yaml from 'js-yaml';

import type { RuleHeaderInput } from './schemas.mts';

import {
  RuleEnforcementEntryType,
  RuleFrontMatterKey,
  RuleHoldSeverity,
} from '../../../config/rules.mts';

const HeaderKeyOrder: readonly string[] = [
  RuleFrontMatterKey.Select,
  RuleFrontMatterKey.Binds,
  RuleFrontMatterKey.Enforcement,
  'type',
  'by',
  'covers',
  'on',
  'reviewers',
  'classifications',
  'severity',
  'when',
  'min',
  'max',
  RuleFrontMatterKey.GroundedIn,
  'acts',
  'exclude',
  'anticipates',
  'text',
  'content',
  RuleFrontMatterKey.DesignUnits,
  RuleFrontMatterKey.Triggers,
  'contexts',
];

const DefaultedSelectKeys: ReadonlySet<string> = new Set([
  'acts',
  'anticipates',
  'content',
  'exclude',
  'text',
]);

const rankOf = (key: string): number => {
  const rank = HeaderKeyOrder.indexOf(key);
  return rank === -1 ? HeaderKeyOrder.length : rank;
};

const isEmptyList = (value: unknown): boolean => Array.isArray(value) && value.length === 0;

const DumpOptions = {
  forceQuotes: true,
  lineWidth: -1,
  quotingType: "'",
} as const;

const FlowMarker = '@@flow-';

const FlowLinePattern = /^(\s*)((?:- )?)(\S+): '@@flow-(\d+)'$/;

const MaxLineWidth = 100;

const isScalarList = (value: unknown): value is readonly unknown[] =>
  Array.isArray(value) && value.every(item => typeof item !== 'object' || item === null);

const isBlockHold = (entry: object): boolean =>
  'type' in entry &&
  entry.type === RuleEnforcementEntryType.Hold &&
  'severity' in entry &&
  entry.severity === RuleHoldSeverity.Block;

const withoutDefaultSeverity = (entry: object): object =>
  isBlockHold(entry)
    ? Object.fromEntries(Object.entries(entry).filter(([key]) => key !== 'severity'))
    : entry;

const markFlowLists = (value: unknown, flows: (readonly unknown[])[]): unknown => {
  if (isScalarList(value)) {
    flows.push(value);
    return `${FlowMarker}${flows.length - 1}`;
  }
  if (Array.isArray(value)) {
    return value.map(item => markFlowLists(item, flows));
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, member]) => [key, markFlowLists(member, flows)]),
    );
  }
  return value;
};

/**
 * Renders a rule header as the lines of its nested YAML frontmatter, with each list of scalars on
 * one line where that line fits within 100 characters and one item per line where it does not, and
 * with a blocking hold's severity left out, since the schema reads its absence as blocking.
 *
 * A session that reads a rule pays for every byte of its frontmatter, and Prettier wraps an
 * overlong one-line list into a bracketed block larger than the plain list it would replace.
 */
export const ruleHeaderLinesOf = ({
  binds,
  enforcement = [],
  select,
}: RuleHeaderInput): string[] => {
  const flows: (readonly unknown[])[] = [];
  const marked = markFlowLists(
    {
      [RuleFrontMatterKey.Select]: Object.fromEntries(
        Object.entries(select).filter(
          ([key, value]) => !(DefaultedSelectKeys.has(key) && isEmptyList(value)),
        ),
      ),
      ...(binds?.contexts === undefined ? {} : { [RuleFrontMatterKey.Binds]: binds }),
      [RuleFrontMatterKey.Enforcement]: enforcement.map(withoutDefaultSeverity),
    },
    flows,
  );
  return yaml
    .dump(marked, {
      ...DumpOptions,
      sortKeys: (first: string, second: string) => rankOf(first) - rankOf(second),
    })
    .trimEnd()
    .split('\n')
    .flatMap(line => {
      const [, indent = '', bullet = '', key = '', index = ''] = FlowLinePattern.exec(line) ?? [];
      const list = index === '' ? undefined : flows.at(Number(index));
      if (list === undefined) {
        return [line];
      }
      const flowLine = `${indent}${bullet}${key}: ${yaml
        .dump(list, { ...DumpOptions, flowLevel: 0 })
        .trimEnd()}`;
      if (flowLine.length <= MaxLineWidth) {
        return [flowLine];
      }
      const itemIndent = ' '.repeat(indent.length + bullet.length + 2);
      return [
        `${indent}${bullet}${key}:`,
        ...list.map(item => `${itemIndent}- ${yaml.dump(item, DumpOptions).trimEnd()}`),
      ];
    });
};
