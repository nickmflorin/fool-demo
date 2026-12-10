import type { GateProposalSource } from './schemas.mts';
import type { GateTable } from './selection/gates/index.mts';

const DefaultFlags = 'm';
const StatefulFlags = /[gy]/g;

const compiledPattern = (pattern: string, flags?: string): RegExp => {
  try {
    return new RegExp(pattern, flags);
  } catch (error) {
    throw new RangeError(`The proposed pattern \`${pattern}\` is not a valid regular expression.`, {
      cause: error,
    });
  }
};

/**
 * Owns one proposed detector for a gated rule.
 */
export class GateProposal {
  readonly #source: GateProposalSource;

  public constructor(source: GateProposalSource) {
    this.#source = source;
  }

  public get id(): string {
    return this.#source.id;
  }

  public get stem(): string {
    return this.#source.stem;
  }

  /**
   * Replaces the rule's test in a gate table with this proposal's detector.
   *
   * The `g` and `y` flags are stripped from the proposed pattern, because `.test` with either keeps
   * its position between calls.
   */
  public appliedTo(gates: GateTable): GateTable {
    const pattern =
      this.#source.pattern === ''
        ? null
        : compiledPattern(
            this.#source.pattern,
            (this.#source.flags ?? DefaultFlags).replaceAll(StatefulFlags, ''),
          );
    const path =
      this.#source.pathPattern === undefined ? null : compiledPattern(this.#source.pathPattern);
    const holdsWholeFile = this.#source.writeIsCreate === true;
    return gates.replacing(
      this.#source.stem,
      probe =>
        (path === null || path.test(probe.repoPath)) &&
        (pattern === null || pattern.test(probe.text) || (holdsWholeFile && probe.isWholeFile)),
    );
  }
}
