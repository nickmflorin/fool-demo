import {
  accessSync,
  appendFileSync,
  constants,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import type { ILibraryRule, IRequirementsCard } from '@tooling/monorepo/model';

import type { SentinelOptions } from '../../sessions/index.mts';

import {
  BundleReleasedSentinelSuffix,
  CardedSentinelSuffix,
  claimOnce,
  contextSegmentOf,
  hasClaim,
  ReadSentinelSuffix,
} from '../../sessions/index.mts';

export { CardedSentinelSuffix, ReadSentinelSuffix } from '../../sessions/index.mts';

/**
 * Spells a rule's stem as one segment of a sentinel's file name, with each `/` as `__`.
 *
 * @param {string} stem The rule's stem, relative to its tree.
 *
 * @returns {string} The stem as it appears in a sentinel's name.
 */
export const ruleSentinelSegmentOf = (stem: string): string => stem.replaceAll('/', '__');

/**
 * Recovers a rule's stem from the segment {@link ruleSentinelSegmentOf} spelled.
 *
 * @param {string} segment The stem as it appears in a sentinel's name.
 *
 * @returns {string} The rule's stem, relative to its tree.
 */
export const ruleStemOfSentinelSegment = (segment: string): string => segment.replaceAll('__', '/');

interface SentinelPathOptions extends SentinelOptions {
  /**
   * The suffix that ends the sentinel's name and tells the read, advised and agent-advised kinds
   * apart.
   */
  readonly suffix: string;
}

const sentinelPath = (stem: string, { sessionId, stateDir, suffix }: SentinelPathOptions): string =>
  join(stateDir, `${sessionId}-${ruleSentinelSegmentOf(stem)}${suffix}`);

interface TouchOptions {
  readonly content?: string;
  readonly sentinel: string;
  readonly stateDir: string;
  /**
   * The sentinel's subject in words, used in the note written when it cannot be created.
   */
  readonly what: string;
}

const touch = ({ content = '', sentinel, stateDir, what }: TouchOptions): void => {
  try {
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(sentinel, content);
  } catch (error) {
    stdout.warn(`The write-scope-reminder hook could not record ${what}: ${messageOf(error)}`);
  }
};

/**
 * Reports whether a session's sentinels can be written to the state directory.
 *
 * The gate releases a held write on a read sentinel, so a directory that cannot be written holds
 * every retry forever, the opposite of the fail-open posture a hook owes the turn. Checking once
 * lets the gate fall back to naming the rules.
 *
 * @returns {boolean} Whether the directory exists and accepts a write.
 */
export const canRecord = (stateDir: string): boolean => {
  try {
    mkdirSync(stateDir, { recursive: true });
    accessSync(stateDir, constants.W_OK);
    return true;
  } catch {
    return false;
  }
};

/**
 * Claims a rule as named for a session, and answers whether it was unclaimed.
 *
 * The claim is an exclusive create, so of two calls made at once only one answers `true`. An
 * unwritable state directory answers `true`: it costs the once-per-session deduplication, never the
 * reminder.
 *
 * @param {Pick<ILibraryRule, 'stem'>} rule The rule to claim.
 * @param {SentinelOptions} options The session and the state directory.
 *
 * @returns {boolean} Whether the session had not been reminded of the rule.
 */
export const claimNamed = (rule: Pick<ILibraryRule, 'stem'>, options: SentinelOptions): boolean => {
  try {
    return claimOnce(ruleSentinelSegmentOf(rule.stem), options);
  } catch (error) {
    stdout.warn(`The write-scope-reminder hook could not record ${rule.stem}: ${messageOf(error)}`);
    return true;
  }
};

/**
 * Reports whether a rule has been claimed as named for a session, leaving the claim as it is.
 *
 * @param {string} stem The rule's stem.
 * @param {SentinelOptions} options The session and the state directory.
 */
export const wasNamed = (stem: string, options: SentinelOptions): boolean =>
  hasClaim(ruleSentinelSegmentOf(stem), options);

/**
 * Records that a rule was read by one agent in a session.
 *
 * @param {string} stem The rule's stem.
 * @param {SentinelOptions} options The session, the agent and the state directory.
 */
export const recordRead = (stem: string, options: SentinelOptions): void => {
  touch({
    sentinel: sentinelPath(stem, { ...options, suffix: options.readSuffix }),
    stateDir: options.stateDir,
    what: `${stem} as read`,
  });
};

/**
 * Reports whether a rule has been read by one agent in a session.
 *
 * @param {string} stem The rule's stem.
 * @param {SentinelOptions} options The session, the agent and the state directory.
 */
export const wasRead = (stem: string, options: SentinelOptions): boolean =>
  existsSync(sentinelPath(stem, { ...options, suffix: options.readSuffix }));

const cardedPath = (stem: string, options: SentinelOptions): string =>
  sentinelPath(stem, {
    ...options,
    suffix: `${contextSegmentOf(options)}${CardedSentinelSuffix}`,
  });

const bundleReleasedPath = (options: SentinelOptions): string =>
  join(
    options.stateDir,
    `${options.sessionId}-${contextSegmentOf(options)}${BundleReleasedSentinelSuffix}`,
  );

/**
 * Reports whether one agent's preloaded bundle has already been read in a session.
 *
 * @param {SentinelOptions} options The session, the agent and the state directory.
 */
export const wasBundleReleased = (options: SentinelOptions): boolean =>
  existsSync(bundleReleasedPath(options));

/**
 * Records that one agent's preloaded bundle was read in a session, whether or not it held a card.
 *
 * @param {SentinelOptions} options The session, the agent and the state directory.
 */
export const recordBundleReleased = (options: SentinelOptions): void => {
  touch({
    sentinel: bundleReleasedPath(options),
    stateDir: options.stateDir,
    what: 'the bundle release',
  });
};

/**
 * Records that a rule's requirements card was delivered or read in one context, against the digest
 * of the rule body the card was cut from.
 */
export const recordCarded = (
  card: Pick<IRequirementsCard, 'bodyDigest' | 'stem'>,
  options: SentinelOptions,
): void => {
  touch({
    content: card.bodyDigest,
    sentinel: cardedPath(card.stem, options),
    stateDir: options.stateDir,
    what: `${card.stem} as carded`,
  });
};

/**
 * Reports whether a rule's requirements card was delivered or read in one context, for the rule
 * body with the given digest.
 */
export const wasCarded = (
  card: Pick<IRequirementsCard, 'bodyDigest' | 'stem'>,
  options: SentinelOptions,
): boolean => {
  const sentinel = cardedPath(card.stem, options);
  if (!existsSync(sentinel)) {
    return false;
  }
  try {
    return readFileSync(sentinel, 'utf8') === card.bodyDigest;
  } catch (error) {
    stdout.warn(
      `The write-scope-reminder hook could not read ${card.stem} as carded: ${messageOf(error)}`,
    );
    return false;
  }
};

/**
 * Defines the suffix of the sentinel that records a card a denial carried before any later message
 * shows the context received it.
 */
export const PendingCardSentinelSuffix = '.carded-pending';

/**
 * Defines a card a denial carried that no later message has yet shown delivered.
 */
export interface PendingCard {
  readonly bodyDigest: string;
  readonly toolUseId: string;
}

/**
 * Defines where a pending card is recorded, and which denial carried it.
 */
export interface PendingCardOptions extends SentinelOptions {
  readonly toolUseId: string;
}

const pendingCardPath = (stem: string, options: SentinelOptions): string =>
  sentinelPath(stem, {
    ...options,
    suffix: `${contextSegmentOf(options)}${PendingCardSentinelSuffix}`,
  });

/**
 * Defines how many denials carrying one rule's card a context keeps on record, the oldest dropped
 * first.
 *
 * A parallel batch of writes has been observed at five calls, each of which can carry the same
 * card, so the limit keeps every denial of such a batch.
 */
export const PendingCardLimit = 8;

const PendingFieldSeparator = '\t';

const readPendingText = (sentinel: string, stem: string): string => {
  try {
    return existsSync(sentinel) ? readFileSync(sentinel, 'utf8') : '';
  } catch (error) {
    stdout.warn(
      `The write-scope-reminder hook could not read ${stem} as pending carded: ${messageOf(error)}`,
    );
    return '';
  }
};

const pendingRecordOf = (line: string): PendingCard[] => {
  const fields = line.split(PendingFieldSeparator);
  const toolUseId = fields.at(0);
  const bodyDigest = fields.at(1);
  return fields.length === 2 && toolUseId && bodyDigest ? [{ bodyDigest, toolUseId }] : [];
};

const pendingRecordsIn = (text: string): PendingCard[] => {
  const lines = text.split('\n').filter(line => line !== '');
  return lines.some(line => line.includes(PendingFieldSeparator))
    ? lines.flatMap(pendingRecordOf).slice(-PendingCardLimit)
    : pendingRecordOf(lines.join(PendingFieldSeparator));
};

const pendingLineOf = ({ bodyDigest, toolUseId }: PendingCard): string =>
  `${toolUseId}${PendingFieldSeparator}${bodyDigest}\n`;

const isAppendable = (text: string): boolean =>
  text === '' || (text.endsWith('\n') && text.split('\n').length <= PendingCardLimit);

/**
 * Reads the denials recorded in one context as carrying a rule's card and not yet shown delivered,
 * keeping those that carried the card's current body.
 *
 * A missing, malformed or unreadable record answers an empty list.
 */
export const pendingCardsOf = (
  card: Pick<IRequirementsCard, 'bodyDigest' | 'stem'>,
  options: SentinelOptions,
): PendingCard[] =>
  pendingRecordsIn(readPendingText(pendingCardPath(card.stem, options), card.stem)).filter(
    pending => pending.bodyDigest === card.bodyDigest,
  );

/**
 * Records that a denial carried a rule's card in one context, against the tool call that carried
 * it, beside the earlier records up to {@link PendingCardLimit}.
 *
 * Claude Code runs the hooks of calls made in parallel at the same time, so the record is appended
 * rather than rewritten, since a rewrite could drop a record another hook wrote meanwhile.
 */
export const recordPendingCard = (
  card: Pick<IRequirementsCard, 'bodyDigest' | 'stem'>,
  { toolUseId, ...options }: PendingCardOptions,
): void => {
  const sentinel = pendingCardPath(card.stem, options);
  const text = readPendingText(sentinel, card.stem);
  const record = { bodyDigest: card.bodyDigest, toolUseId };
  const what = `${card.stem} as pending carded`;
  try {
    mkdirSync(options.stateDir, { recursive: true });
    if (isAppendable(text)) {
      appendFileSync(sentinel, pendingLineOf(record));
    } else {
      writeFileSync(
        sentinel,
        [...pendingRecordsIn(text).slice(1 - PendingCardLimit), record].map(pendingLineOf).join(''),
      );
    }
  } catch (error) {
    stdout.warn(`The write-scope-reminder hook could not record ${what}: ${messageOf(error)}`);
  }
};

/**
 * Lists the other contexts a read of a rule is recorded for, by the state directory sentinels.
 *
 * A read releases only the agent and the session that made it, so a hold that outlives a read the
 * writer remembers making is usually a read recorded for a different one. The gate counts these
 * contexts and says so once in its header, which turns a hold that looks like a defect into one
 * that says what to do.
 *
 * @param {string} stem The rule's stem.
 * @param {SentinelOptions} options The session, the agent and the state directory.
 *
 * @returns {string[]} A description of each other context, empty when there is none.
 */
export const readsRecordedElsewhere = (stem: string, options: SentinelOptions): string[] => {
  if (!existsSync(options.stateDir)) {
    return [];
  }
  const own = `${options.sessionId}-${ruleSentinelSegmentOf(stem)}${options.readSuffix}`;
  const marker = `-${ruleSentinelSegmentOf(stem)}.`;
  return readdirSync(options.stateDir)
    .filter(name => name !== own && name.endsWith(ReadSentinelSuffix) && name.includes(marker))
    .toSorted()
    .map(name => {
      const at = name.indexOf(marker);
      const session = name.slice(0, at);
      const rest = name.slice(at + marker.length);
      const agent =
        rest === ReadSentinelSuffix.slice(1) ? '' : rest.slice(0, -ReadSentinelSuffix.length);
      const context = session === options.sessionId ? '' : `session ${session}`;
      return [context, agent === '' ? '' : `agent ${agent}`].filter(part => part !== '').join(' ');
    })
    .map(description => (description === '' ? 'the main context' : description));
};

/**
 * Defines the suffix of the sentinel that records which files a rule was advised on, which the
 * `stop` mode reads back to raise a rule the session never read.
 *
 * As with {@link ReadSentinelSuffix}, no stem ends in the suffix.
 */
export const AdvisedSentinelSuffix = '.advised';

/**
 * Defines the suffix ending the sentinel that records which files a rule was advised on in a
 * subagent, which the `stop` mode never reads.
 *
 * The suffix is distinct from {@link AdvisedSentinelSuffix} because {@link unreadAdvisoriesOf}
 * enumerates files by the `.advised` suffix without knowing their stems, and a stem can carry a
 * dot, as `workflow/collaboration.local` does, so a subagent's record must not end in `.advised`.
 */
export const AgentAdvisedSentinelSuffix = '.advised-in-agent';

const advisedPath = (stem: string, options: SentinelOptions): string => {
  const suffix =
    options.readSuffix === ReadSentinelSuffix
      ? AdvisedSentinelSuffix
      : `.${contextSegmentOf(options).slice(1)}${AgentAdvisedSentinelSuffix}`;
  return sentinelPath(stem, { ...options, suffix });
};

/**
 * Reports whether a rule was already advised on a write to a file in one context.
 *
 * @param {string} stem The rule's stem.
 * @param {string} repoPath The file the write is to, relative to its checkout.
 * @param {SentinelOptions} options The session, the agent and the state directory.
 */
export const wasAdvised = (stem: string, repoPath: string, options: SentinelOptions): boolean => {
  const sentinel = advisedPath(stem, options);
  try {
    return existsSync(sentinel) && readFileSync(sentinel, 'utf8').split('\n').includes(repoPath);
  } catch {
    return false;
  }
};

/**
 * Records that a rule was advised on a write to a file, in the context that wrote it.
 *
 * The main context's record is what the `stop` mode raises; a subagent's is kept only so the
 * advisory is listed once per file, since a subagent has no stop of its own to raise it at.
 *
 * @param {Pick<ILibraryRule, 'stem'>} rule The rule the gate listed without holding the write.
 * @param {string} repoPath The file the write is to, relative to its checkout.
 * @param {SentinelOptions} options The session, the agent and the state directory.
 */
export const recordAdvised = (
  rule: Pick<ILibraryRule, 'stem'>,
  repoPath: string,
  options: SentinelOptions,
): void => {
  const sentinel = advisedPath(rule.stem, options);
  try {
    mkdirSync(options.stateDir, { recursive: true });
    const known = existsSync(sentinel) ? readFileSync(sentinel, 'utf8').split('\n') : [];
    if (!known.includes(repoPath)) {
      appendFileSync(sentinel, `${repoPath}\n`);
    }
  } catch (error) {
    stdout.warn(
      `The write-scope-reminder hook could not record ${rule.stem} as advised: ${messageOf(error)}`,
    );
  }
};

/**
 * Defines a rule that applies to only some writes, which the session was advised on and never read.
 */
export interface UnreadAdvisory {
  /**
   * The files the session wrote under the rule's advice.
   */
  readonly paths: readonly string[];
  readonly stem: string;
}

/**
 * Lists the advised rules the main context never read, and forgets every advice it reads.
 *
 * Forgetting is what makes the raise once-only: the turn the session answers it with is not raised
 * again.
 *
 * @param {SentinelOptions} options The session, the agent and the state directory.
 *
 * @returns {UnreadAdvisory[]} The unread rules, each with the files it was advised on.
 */
export const unreadAdvisoriesOf = (options: SentinelOptions): UnreadAdvisory[] => {
  if (!existsSync(options.stateDir)) {
    return [];
  }
  const prefix = `${options.sessionId}-`;
  return readdirSync(options.stateDir)
    .filter(name => name.startsWith(prefix) && name.endsWith(AdvisedSentinelSuffix))
    .flatMap(name => {
      const sentinel = join(options.stateDir, name);
      const paths = readFileSync(sentinel, 'utf8')
        .split('\n')
        .filter(line => line !== '');
      rmSync(sentinel, { force: true });
      const stem = ruleStemOfSentinelSegment(
        name.slice(prefix.length, -AdvisedSentinelSuffix.length),
      );
      return wasRead(stem, options) ? [] : [{ paths, stem }];
    });
};
