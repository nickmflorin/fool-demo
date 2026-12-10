import {
  BoundableFields,
  ConfigKeys,
  MeasurementField,
} from '@tooling/monorepo/config/context-budget';
import type { IRepository } from '@tooling/monorepo/model';
import { Repository } from '@tooling/monorepo/model';

import type { Config } from './load-config.mts';
import type { Measurement } from './measure.mts';

import { ConfigFileName, readConfig } from './load-config.mts';
import { measure } from './measure.mts';

/**
 * Defines what a run measured, and every limit a measurement passed.
 */
export interface Evaluation {
  /**
   * One line per bounded measurement that passed its limit, which the report prints and nothing
   * fails on.
   */
  readonly breaches: string[];
  readonly measured: Measurement;
}

/**
 * Compares each bounded measurement against its limit, and reports the ones a measurement passed.
 *
 * A measurement the configuration does not bound is skipped rather than defaulted to some generous
 * ceiling, since a default would be a number nobody chose.
 */
export const evaluate = (repository: IRepository, conf?: Config): Evaluation => {
  const config = conf ?? readConfig(repository.root);
  const measured = measure(repository);
  const breaches = BoundableFields.flatMap(field => {
    const key = ConfigKeys[field];
    const bound = config.limits[key];
    return bound !== undefined && measured.tokens[field] > bound.limit
      ? [
          `${key}: ~${measured.tokens[field]} tokens passes the limit of ${bound.limit} set in ` +
            `${ConfigFileName}.`,
        ]
      : [];
  });
  return { breaches, measured };
};

/**
 * Reports the plan tier passing its limit, as a failure `yarn rules:check` holds.
 *
 * The budget otherwise only reports a limit passed. The plan tier is the exception because every
 * rule naming `plan` is loaded at the start of each design document, so a rule added to the tier
 * must be a visible cost: raising the limit is the edit that says the addition earns its place.
 * Nothing is reported where the policy bounds no `plan-tier` or switches the budget off.
 *
 * @param {string} repoRoot The repository root the policy and the library sit under.
 * @param {Config} [conf] The policy, read from the repository where omitted.
 *
 * @returns {string[]} The finding, or none while the tier is within its limit.
 */
export const planTierCapErrors = (repoRoot: string, conf?: Config): string[] => {
  const config = conf ?? readConfig(repoRoot);
  const key = ConfigKeys[MeasurementField.PlanTier];
  const bound = config.limits[key];
  if (!config.isEnabled || bound === undefined) {
    return [];
  }
  const { tokens } = measure(Repository.at(repoRoot));
  const planTier = tokens[MeasurementField.PlanTier];
  return planTier > bound.limit
    ? [
        `${ConfigFileName}: the rules naming "plan" total ~${planTier} tokens, which passes the ` +
          `${key} limit of ${bound.limit} — remove "plan" from a rule that does not bind a ` +
          'design decision wherever it lands, or raise the limit and say what the addition buys',
      ]
    : [];
};
