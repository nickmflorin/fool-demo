import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';

import type { Result } from '@tooling/lib/errors';

import type {
  RuleDiffCheckoutReader,
  RuleDiffDismissal,
  RuleDiffDismissalKey,
  RuleDiffDismissalsOptions,
  RuleDiffDismissOptions,
} from './types.mts';

import { RequirementsCard } from '../requirements-card.mts';

import {
  RuleDiffCacheFolder,
  RuleDiffDismissalsInForceFile,
  RuleDiffStoreFolder,
} from './constants.mts';
import {
  RuleDiffDismissalSchema,
  RuleDiffDismissedFileMissingError,
  RuleDiffRequirementUnmatchedError,
} from './types.mts';

const LogFile = 'dismissals.jsonl';

const AbsentBlob = '';

const WhitespaceRun = /\s+/gu;

const collapsedText = (text: string): string => text.trim().replaceAll(WhitespaceRun, ' ');

const matchKeyOf = ({ headBlob, path, requirement, rule }: RuleDiffDismissalKey): string =>
  JSON.stringify([path, headBlob, collapsedText(rule), collapsedText(requirement)]);

const jsonOfLine = (line: string): unknown => {
  try {
    return JSON.parse(line);
  } catch (error: unknown) {
    /* istanbul ignore else -- JSON.parse of a string throws only a SyntaxError, so the other path
       is unreachable by construction. */
    if (error instanceof SyntaxError) {
      /* eslint-disable-next-line no-console -- no structured logger is available in the tooling. */
      console.warn('Skipping a line of the rule-diff dismissal log that is not JSON', error);
      return null;
    }
    /* istanbul ignore next -- JSON.parse of a string throws a SyntaxError and nothing else, so this
       rethrow is unreachable by construction; it stays for as long as the catch narrows to it. */
    throw error;
  }
};

/**
 * Records the findings a developer has dismissed as false positives, in an append-only log under
 * the store folder, answers which of them still hold, and writes the list of those in force to a
 * file in the cache folder, overwritten each time.
 *
 * Three behaviors follow from how a dismissal is made and kept:
 *
 * 1. It is pinned to the file's blob at `HEAD`, so it lapses once the file is committed.
 * 2. Its rule and requirement are compared with their whitespace collapsed, because shell quoting
 *    and copying alter whitespace, and the requirement is first resolved against the lines of the
 *    rule's card and recorded as the card's own line, a requirement matching no line being refused.
 * 3. A last line left torn by a writer killed mid-append is skipped.
 *
 * Claude Code prints each note of a Stop hook's system message as a line in the developer's session
 * thread, so the list in force is held in a file and the note that reports it names the file.
 */
export class RuleDiffDismissals {
  readonly #directory: string;
  readonly #root: string;

  private constructor(root: string) {
    this.#root = root;
    this.#directory = join(root, RuleDiffStoreFolder);
  }

  #pathInCheckout(path: string): null | string {
    const fromRoot = relative(this.#root, resolve(this.#root, path));
    if (fromRoot === '' || fromRoot.startsWith('..') || isAbsolute(fromRoot)) {
      return null;
    }
    return statSync(join(this.#root, fromRoot), { throwIfNoEntry: false })?.isFile() === true
      ? fromRoot
      : null;
  }

  #recorded(): readonly RuleDiffDismissal[] {
    const log = join(this.#directory, LogFile);
    if (!existsSync(log)) {
      return [];
    }
    return readFileSync(log, 'utf8')
      .split('\n')
      .flatMap(line => {
        const parsed = RuleDiffDismissalSchema.safeParse(line === '' ? null : jsonOfLine(line));
        return parsed.success ? [parsed.data] : [];
      });
  }

  public static at({ root }: RuleDiffDismissalsOptions): RuleDiffDismissals {
    return new RuleDiffDismissals(root);
  }

  public static describe({ at, path, requirement, rule }: RuleDiffDismissal): string {
    return `${path}: ${rule} (requirement: ${requirement}), dismissed at ${at}`;
  }

  public active(heads: Pick<RuleDiffCheckoutReader, 'headBlobsOf'>): readonly RuleDiffDismissal[] {
    const recorded = this.#recorded();
    if (recorded.length === 0) {
      return [];
    }
    const headBlobs = heads.headBlobsOf([...new Set(recorded.map(dismissal => dismissal.path))]);
    const inForce = recorded.filter(
      dismissal => (headBlobs.get(dismissal.path) ?? AbsentBlob) === dismissal.headBlob,
    );
    return [...new Map(inForce.map(dismissal => [matchKeyOf(dismissal), dismissal])).values()];
  }

  public dismiss({
    at,
    heads,
    path,
    requirement,
    requirements,
    rule,
  }: RuleDiffDismissOptions): Result<
    RuleDiffDismissal,
    RuleDiffDismissedFileMissingError | RuleDiffRequirementUnmatchedError
  > {
    const fromRoot = this.#pathInCheckout(path);
    if (fromRoot === null) {
      return { error: new RuleDiffDismissedFileMissingError({ path }) };
    }
    const cardRequirement = RequirementsCard.matching(requirement, requirements);
    if (cardRequirement === null) {
      return { error: new RuleDiffRequirementUnmatchedError({ requirement, rule }) };
    }
    const dismissal: RuleDiffDismissal = {
      at,
      headBlob: heads.headBlobsOf([fromRoot]).get(fromRoot) ?? AbsentBlob,
      path: fromRoot,
      requirement: collapsedText(cardRequirement),
      rule: collapsedText(rule),
    };
    mkdirSync(this.#directory, { recursive: true });
    appendFileSync(join(this.#directory, LogFile), `${JSON.stringify(dismissal)}\n`);
    return { data: dismissal };
  }

  public dismissalsOf<Key extends RuleDiffDismissalKey>(
    keys: readonly Key[],
  ): ReadonlyMap<Key, RuleDiffDismissal> {
    const recorded = this.#recorded();
    if (recorded.length === 0) {
      return new Map();
    }
    const byMatchKey = new Map(recorded.map(dismissal => [matchKeyOf(dismissal), dismissal]));
    return new Map(
      keys.flatMap(key => {
        const dismissal = byMatchKey.get(matchKeyOf(key));
        return dismissal === undefined ? [] : [[key, dismissal] as const];
      }),
    );
  }

  public listInForce(inForce: readonly RuleDiffDismissal[]): null | string {
    const folder = join(this.#root, RuleDiffCacheFolder);
    const file = join(folder, RuleDiffDismissalsInForceFile);
    try {
      mkdirSync(folder, { recursive: true });
      writeFileSync(
        file,
        inForce.map(dismissal => `- ${RuleDiffDismissals.describe(dismissal)}\n`).join(''),
      );
      return join(RuleDiffCacheFolder, RuleDiffDismissalsInForceFile);
    } catch (error: unknown) {
      /* eslint-disable-next-line no-console -- no structured logger is available in the tooling. */
      console.warn('Could not write the list of rule-diff dismissals in force', error);
      return null;
    }
  }
}
