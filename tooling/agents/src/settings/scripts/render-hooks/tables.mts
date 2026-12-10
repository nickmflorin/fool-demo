import { code, table } from '@tooling/lib/markdown';
import { ClaudeHooks } from '@tooling/monorepo/config/hooks';
import type { Override } from '@tooling/monorepo/config/settings';
import { Overrides } from '@tooling/monorepo/config/settings';
import type { IHookRegistration } from '@tooling/monorepo/model';

const unique = <T,>(values: readonly T[]): T[] => [...new Set(values)];

const namedHookOf = (registration: IHookRegistration): string => {
  if (registration.script === null) {
    throw new TypeError(
      `The hook command "${registration.command}" does not name its script as "$r/<path>".`,
    );
  }
  if (registration.hook === null || registration.label === null) {
    throw new TypeError(
      `The hook command "${registration.command}" runs the hook runner and names no hook.`,
    );
  }
  return registration.hook;
};

const matcherTextOf = (registration: IHookRegistration): string => {
  const matcher = registration.matcher === undefined ? 'Any' : code(registration.matcher);
  return registration.condition === undefined
    ? matcher
    : `${matcher} (${code(`if: ${registration.condition}`)})`;
};

const matchersTextOf = (registrations: readonly IHookRegistration[]): string =>
  unique(registrations.map(matcherTextOf)).join(', ');

const timeoutsTextOf = (registrations: readonly IHookRegistration[]): string => {
  const timeouts = unique(registrations.flatMap(({ timeout }) => timeout ?? []));
  return timeouts.length === 0
    ? 'Harness default'
    : timeouts.map(timeout => `${timeout}s`).join(', ');
};

type HookGroup = readonly [IHookRegistration, ...IHookRegistration[]];

const groupsOf = (registrations: readonly IHookRegistration[]): HookGroup[] => {
  registrations.forEach(namedHookOf);
  return [
    ...registrations
      .reduce((groups, registration) => {
        const group = groups.get(registration.key);
        return groups.set(
          registration.key,
          group === undefined ? [registration] : [...group, registration],
        );
      }, new Map<string, HookGroup>())
      .values(),
  ];
};

const descriptionKeyOf = ({ event, hook }: IHookRegistration): string => `${event} ${hook}`;

const RegisteredDescriptions: Readonly<Partial<Record<string, string>>> = Object.fromEntries(
  ClaudeHooks.all.flatMap(hook =>
    hook.registeredIn === 'settings'
      ? Object.entries(hook.descriptions).map(([event, text]): readonly [string, string] => [
          `${event} ${hook.id}`,
          text,
        ])
      : [],
  ),
);

const variablesOf = (hook: string, overrides: readonly Override[]): string => {
  const names = overrides
    .filter(entry => entry.hook === `${hook}.mts`)
    .map(entry => code(entry.name));
  return names.length === 0 ? 'None' : names.join(', ');
};

/**
 * Renders the table of hooks the settings file registers.
 *
 * @throws {TypeError}
 *   If a row has no entry in the descriptions, or an entry describes a hook that no row registers,
 *   which is how a hook added to or removed from the settings file fails the check until the
 *   descriptions follow.
 */
export const renderRegistrationsTable = (
  registrations: readonly IHookRegistration[],
  descriptions: Readonly<Partial<Record<string, string>>> = RegisteredDescriptions,
  overrides: readonly Override[] = Overrides,
): string => {
  const groups = groupsOf(registrations);
  const registered = new Set(groups.map(group => descriptionKeyOf(group[0])));
  const described = groups.flatMap(group => {
    const description = descriptions[descriptionKeyOf(group[0])];
    return description === undefined ? [] : [{ description, group }];
  });
  const missing = groups
    .filter(group => descriptions[descriptionKeyOf(group[0])] === undefined)
    .map(group => group[0].key);
  const extra = Object.keys(descriptions).filter(key => !registered.has(key));
  if (missing.length > 0 || extra.length > 0) {
    throw new TypeError(
      [
        'The registrations and tooling/monorepo/src/config/hooks.mts disagree.',
        ...missing.map(key => `  registered with no description: ${key}`),
        ...extra.map(key => `  described and not registered: ${key}`),
      ].join('\n'),
    );
  }
  return table(
    ['Registration', 'Matcher', 'Timeout', 'Variable', 'Checks'],
    described.map(({ description, group }) => [
      code(group[0].key),
      matchersTextOf(group),
      timeoutsTextOf(group),
      variablesOf(namedHookOf(group[0]), overrides),
      description,
    ]),
  );
};

/**
 * Renders the table of hooks the agents' frontmatter declares.
 */
export const renderAgentHooksTable = (registrations: readonly IHookRegistration[]): string =>
  table(
    ['Registration', 'Matcher'],
    groupsOf(registrations).map(group => [code(group[0].key), matchersTextOf(group)]),
  );
