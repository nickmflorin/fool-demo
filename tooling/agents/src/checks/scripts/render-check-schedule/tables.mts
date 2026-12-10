import { code, table } from '@tooling/lib/markdown';
import type { CheckPosture, CheckTrigger } from '@tooling/monorepo/config/checks';
import {
  AdmittedSelections,
  AdmittedTriggers,
  CheckDescriptions,
  CheckPostures,
  CheckReads,
  CheckTools,
  CheckTriggers,
  CommandChecks,
} from '@tooling/monorepo/config/checks';
import type { CheckSchedule, CheckScopes } from '@tooling/monorepo/model/checks';
import { checksOn } from '@tooling/monorepo/model/checks';

const codes = (names: readonly string[]): string => names.map(name => code(name)).join(', ');

const listOf = (names: readonly string[]): string => {
  const quoted = names.map(name => code(name));
  const last = quoted.at(-1);
  return quoted.length < 2 ? quoted.join('') : `${quoted.slice(0, -1).join(', ')} and ${last}`;
};

export const renderChecksTable = (): string =>
  table(
    ['Check', 'What it runs', 'Admits'],
    CheckTools.map(tool => [code(tool), CheckDescriptions[tool], codes(AdmittedTriggers[tool])]),
  );

/**
 * Renders the table of command checks, the scopes each admits, the scope the committed settings
 * give it and what it reads.
 */
export const renderScopesTable = (scopes: CheckScopes): string =>
  table(
    ['Check', 'Admits', 'Committed default', 'What it reads'],
    CommandChecks.map(tool => [
      code(tool),
      codes(AdmittedSelections[tool]),
      code(scopes[tool]),
      CheckReads[tool],
    ]),
  );

const postureGroupsOf = (schedule: CheckSchedule, trigger: CheckTrigger): string[] =>
  CheckPostures.filter((posture): posture is Exclude<CheckPosture, 'off'> => posture !== 'off')
    .map(posture => ({
      posture,
      tools: checksOn(schedule[trigger]).filter(tool => schedule[trigger][tool] === posture),
    }))
    .filter(group => group.tools.length > 0)
    .map(group => `${listOf(group.tools)} at ${code(group.posture)}`);

/**
 * Renders the table of triggers and the checks the committed settings turn on at each, with the
 * posture each takes.
 */
export const renderDefaultsTable = (schedule: CheckSchedule): string =>
  table(
    ['Trigger', 'On by default'],
    CheckTriggers.map(trigger => {
      const groups = postureGroupsOf(schedule, trigger);
      return [code(trigger), groups.length === 0 ? 'Nothing' : groups.join('; ')];
    }),
  );
