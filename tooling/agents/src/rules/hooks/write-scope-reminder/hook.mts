import { existsSync, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { Checkout } from '@tooling/github/checkouts';
import type { Hook, HookOutcome } from '@tooling/lib/claude-hooks';
import { advice, denial, field, FileWrite, hasField, stringField } from '@tooling/lib/claude-hooks';
import { BulkEditStateDir } from '@tooling/monorepo/config/bulk-edit';
import { isMachineWrittenPath } from '@tooling/monorepo/config/paths';
import { MainContextName, RuleCorpora } from '@tooling/monorepo/config/rules';
import type {
  HoldDecision,
  ILibraryRule,
  SessionTranscript,
  WritingContext,
} from '@tooling/monorepo/model';
import {
  HoldDecisionKind,
  Lazy,
  libraryEntries,
  PendingWrite,
  Regeneration,
  RuleStem,
} from '@tooling/monorepo/model';
import { BulkEditMarker } from '@tooling/monorepo/model/claude/bulk-edit-marker';

import type { CardsAhead } from './cards-ahead.mts';
import type { SentinelOptions } from '../../../sessions/index.mts';

import { checkoutRootFieldOf, recordDocDebt } from '../../../doc-debt/ledger.mts';
import { recordWriteDocDebt } from '../../../doc-debt/recording.mts';
import { sentinelOptionsOf } from '../../../sessions/index.mts';
import { loadedSettingsRootsOf } from '../../../settings/index.mts';
import { contextNameOf } from '../../context-name.mts';
import {
  cardedRulesOf,
  deliveryTranscriptOf,
  isCardInAnotherCallResult,
  recordCardFileRead,
  recordPendingCards,
  releaseAgentBundle,
} from '../../reads/card-delivery.mts';
import { ContextPathKind, recordContextPath } from '../../reads/context-paths.mts';
import {
  canRecord,
  claimNamed,
  readsRecordedElsewhere,
  recordAdvised,
  recordRead,
  wasAdvised,
  wasNamed,
  wasRead,
} from '../../reads/read-sentinels.mts';
import {
  advisoryReason,
  readTextOrUndefined,
  recorderRegisteredIn,
} from '../../reads/write-hold.mts';

import { cardsAheadOf, recordCarriedAhead } from './cards-ahead.mts';
import { isCarriedText } from './carried-text.mts';
import {
  fittedDenialOf,
  proseDeferredReason,
  proseOnlyReason,
  regeneratedReason,
  reminderFor,
} from './reminder.mts';
import { turnEndOutput } from './stop.mts';

/**
 * Records the rule whose file a `Read` call read in the library, the index, the wiki or the mirror,
 * or the rule whose requirements card file it read, so a later write it governs is not held on it.
 * Any other file a subagent read is added to its log of files read. The main thread's reads are not
 * logged, because it reads broadly for context and writes few of the files it reads.
 *
 * A windowed `Read` (one with an `offset` or a `limit`) of a rule or a card records nothing,
 * because a rule read in part is a rule the write can still get wrong. A windowed read of a source
 * file still comes before an edit to it, so its cards are as useful early.
 *
 * @param {unknown} payload The hook payload.
 * @param {string} cwd The directory a relative path in the payload resolves against.
 */
const record = (payload: unknown, cwd: string): void => {
  const input = field(payload, 'tool_input');
  const options = sentinelOptionsOf(payload);
  const filePath = stringField(input, 'file_path');
  if (filePath === undefined) {
    return;
  }
  const absolutePath = resolve(cwd, filePath);
  const checkout = Checkout.containing(absolutePath);
  if (checkout === null) {
    return;
  }
  const repoPath = checkout.relativePathOf(absolutePath);
  const stem = RuleStem.ofTreePath(repoPath);
  const cardStem = RuleStem.ofCardPath(repoPath);
  const isWindowed = hasField(input, 'offset') || hasField(input, 'limit');
  if (stem !== null) {
    if (!isWindowed) {
      recordRead(stem, options);
    }
    return;
  }
  if (cardStem === null) {
    if (stringField(payload, 'agent_id')) {
      recordContextPath(ContextPathKind.Read, { ...options, repoPath });
    }
    return;
  }
  if (!isWindowed) {
    recordCardFileRead({ stem: cardStem, text: readTextOrUndefined(absolutePath) }, options);
  }
};

const recordLanded = (payload: unknown, cwd: string): void => {
  const filePath = stringField(field(payload, 'tool_input'), 'file_path');
  if (filePath === undefined) {
    return;
  }
  const absolutePath = resolve(cwd, filePath);
  const checkout = Checkout.containing(absolutePath);
  if (checkout === null) {
    return;
  }
  recordContextPath(ContextPathKind.Written, {
    ...sentinelOptionsOf(payload),
    repoPath: checkout.relativePathOf(absolutePath),
  });
};

/**
 * Returns the output that names the gated rules a write does not exercise and lets the write
 * through.
 *
 * A notice withholds nothing: the rules are named once so a later write to the same file is not
 * named again, and none of them is being required. Denying to deliver the notice costs the session
 * a whole turn per file, at whatever context that turn carries, and buys ordering that nothing
 * depends on, because a rule nobody is held on is as useful read after the write as before it.
 *
 * @param {string} reason The composed notice.
 *
 * @returns {HookOutcome} The `PreToolUse` answer.
 */
const namingOutput = (reason: string): HookOutcome => advice(reason);

/**
 * Returns the output that holds a write until the rules gating it have been read.
 *
 * The deny is the one channel a session reads before the write lands, which is what a gate needs
 * and a notice does not.
 *
 * @param {string} reason The composed gate.
 *
 * @returns {HookOutcome} The `PreToolUse` answer.
 */
const holdingOutput = (reason: string): HookOutcome => denial(reason);

/**
 * Reports whether a write creates the file rather than changing one already there.
 *
 * The hook runs before the tool does, so a file on disk is one the write is changing. Whether the
 * write creates the file separates a rule about where a file goes from a rule about what is in it,
 * and a reader taking the tool's name for the answer holds a create-scoped rule on every later
 * edit.
 *
 * @param {{ repoPath: string, root: string }} located The checkout, and the path inside it.
 */
const isCreating = (located: { repoPath: string; root: string }): boolean =>
  !existsSync(resolve(located.root, located.repoPath));

const WholeFileDeclaration = '(file)';

const WriteTools: ReadonlySet<string> = new Set(['Edit', 'MultiEdit', 'Write']);

interface CodeBulkEditQuery {
  readonly checkoutRoot: string;
  readonly env: Readonly<Record<string, string | undefined>>;
}

const isCodeBulkEdit = ({ checkoutRoot, env }: CodeBulkEditQuery): boolean =>
  new BulkEditMarker({
    root: realpathSync(checkoutRoot),
    stateDir: env[BulkEditStateDir.variable],
  }).state({ env }).mode === 'code';

type ListedHoldDecision = Extract<HoldDecision, { readonly kind: typeof HoldDecisionKind.Listed }>;

interface ListedOutputOptions {
  readonly ahead: Lazy<CardsAhead>;
  readonly repoPath: string;
  readonly sentinels: SentinelOptions;
  readonly toolUseId: string | undefined;
  readonly transcript: Lazy<SessionTranscript | undefined>;
}

const listedOutput = (
  { kind, named, ...listed }: ListedHoldDecision,
  { ahead, repoPath, sentinels, toolUseId, transcript }: ListedOutputOptions,
): HookOutcome => {
  for (const rule of listed.advised) {
    recordAdvised(rule, repoPath, sentinels);
  }

  const recordedElsewhere = listed.gated.filter(
    entry => readsRecordedElsewhere(entry.stem, sentinels).length > 0,
  ).length;

  for (const rule of listed.gated) {
    claimNamed(rule, sentinels);
  }

  const unclaimed = named.filter(entry => claimNamed(entry, sentinels));

  if (listed.gated.length === 0 && unclaimed.length === 0 && listed.advised.length === 0) {
    return null;
  }

  const carriesCards = canRecord(sentinels.stateDir);

  const cardsAhead = carriesCards && listed.gated.length > 0 ? ahead.value : undefined;

  const aheadRules = cardsAhead?.rules ?? [];

  const isInConversation = (rule: ILibraryRule): boolean =>
    isCardInAnotherCallResult(rule.card, {
      sentinels,
      text: rule.cardBlock,
      toolUseId,
      transcript,
    });

  const inConversationStems = new Set(
    [...listed.gated, ...aheadRules].flatMap(rule => (isInConversation(rule) ? [rule.stem] : [])),
  );

  const reminder = {
    ...listed,
    named: unclaimed,
    recordedElsewhere,
    referenced: listed.gated.filter(rule => inConversationStems.has(rule.stem)),
  };

  const { carriedAhead, carriedHeld, reason } = carriesCards
    ? fittedDenialOf(repoPath, {
        ...reminder,
        aheadCandidates: inConversationStems.size > 0 ? [] : aheadRules,
      })
    : { carriedAhead: [], carriedHeld: [], reason: reminderFor(repoPath, reminder) };

  const carried = [...carriedHeld, ...carriedAhead];

  recordPendingCards(
    carried.map(rule => rule.card),
    { sentinels, toolUseId },
  );

  if (cardsAhead !== undefined) {
    recordCarriedAhead(cardsAhead.paths, {
      carriedStems: new Set([...inConversationStems, ...carried.map(rule => rule.stem)]),
      sentinels,
    });
  }
  return listed.gated.length === 0 ? namingOutput(reason) : holdingOutput(reason);
};

const proseOnlyDetailOf = ({
  creating,
  isDirective,
}: Extract<HoldDecision, { kind: typeof HoldDecisionKind.ProseOnly }>) => {
  if (creating) {
    return 'creates a file';
  }
  return isDirective
    ? 'changes a directive comment'
    : 'changes code, a string, a file that is not a script, or text that cannot be classified';
};

/**
 * Answers a write with the output that holds it, the notice that names its rules, or `null`.
 *
 * A holding output that carries cards also carries those of the files a subagent has read, within a
 * budget of their own.
 *
 * A denial under `PROSE DEFERRED` also records the whole file in the doc-debt ledger, because the
 * write owes prose, and one under `PROSE ONLY` says whether a directive comment alone caused it.
 *
 * For an agent, the cards of its preloaded bundle are released before the hold is decided, so they
 * count as delivered.
 *
 * A card a denial carries counts as carded through the denial only once the context's transcript
 * records the denial's result holding the card's text and shows that result reached the model, as
 * {@link cardedRulesOf} sets out.
 *
 * A write to a file {@link Regeneration} declares generated, other than a hand-written local
 * mirror, is refused under `GENERATED FILE` before any rule is selected, in every mode. Under the
 * `code` bulk edit mode the gate lets a `Listed` or `PROSE ONLY` hold through and keeps
 * `PROSE DEFERRED` with its ledger line, so a write still cannot carry prose.
 *
 * @param {unknown} payload The hook payload.
 * @param {string} cwd The directory a relative path in the payload resolves against.
 * @param {boolean} isCodeBulk Whether a bulk edit in the `code` mode is armed for the checkout.
 *
 * @returns {HookOutcome} The `PreToolUse` answer, or `null`.
 */
const gate = (payload: unknown, cwd: string, isCodeBulk: boolean): HookOutcome => {
  const input = field(payload, 'tool_input');
  const filePath = stringField(input, 'file_path');
  if (filePath === undefined || filePath === '') {
    return null;
  }
  const absolutePath = resolve(cwd, filePath);
  const checkout = Checkout.containing(absolutePath);
  if (checkout === null) {
    return null;
  }
  const repoPath = checkout.relativePathOf(absolutePath);
  if (isMachineWrittenPath(repoPath)) {
    return null;
  }
  const command = Regeneration.declared.refusedCommandOf(repoPath, { checkoutRoot: checkout.root });
  if (command !== null) {
    return denial(regeneratedReason(repoPath, { command }));
  }
  const creating = isCreating({ repoPath, root: checkout.root });
  const contextName = contextNameOf(payload);
  const options = sentinelOptionsOf(payload);

  const advisory = new Lazy(() =>
    advisoryReason({
      canWrite: canRecord(options.stateDir),
      isRecorderRegistered: loadedSettingsRootsOf(field(payload, 'cwd'), checkout.root).every(
        settingsRoot => recorderRegisteredIn(settingsRoot) !== false,
      ),
    }),
  );

  const before = new Lazy(() => (creating ? undefined : readTextOrUndefined(absolutePath)));
  const library = new Lazy(() => libraryEntries(checkout.root, { corpora: RuleCorpora }));

  const agentId = stringField(payload, 'agent_id');
  const transcriptPath = stringField(payload, 'transcript_path');
  const transcript = deliveryTranscriptOf({ agentId, transcriptPath });
  releaseAgentBundle({ agentId, library, sentinels: options, transcriptPath });

  const context: WritingContext = {
    advised: { has: stem => wasAdvised(stem, repoPath, options) },
    get advisory() {
      return advisory.value;
    },
    carded: cardedRulesOf({ library, sentinels: options, transcript }),
    name: contextName,
    named: { has: stem => wasNamed(stem, options) },
    read: { has: stem => wasRead(stem, options) },
  };

  const decision = new PendingWrite({
    before,
    creating,
    input,
    isCarried: new Lazy(() =>
      isCarriedText(new FileWrite(input).addedText, checkout.root, repoPath),
    ),
    library,
    repoPath,
    text: new Lazy(() => new FileWrite(input).textAfter(before.value ?? '')),
  }).holdDecisionIn(context);

  switch (decision.kind) {
    case HoldDecisionKind.Listed:
      return isCodeBulk
        ? null
        : listedOutput(decision, {
            ahead: new Lazy(() =>
              cardsAheadOf({
                checkoutRoot: checkout.root,
                context,
                gated: decision.gated,
                library: library.value,
                sentinels: options,
              }),
            ),
            repoPath,
            sentinels: options,
            toolUseId: stringField(payload, 'tool_use_id'),
            transcript,
          });
    case HoldDecisionKind.Pass:
      return null;
    case HoldDecisionKind.ProseDeferred:
      if (canRecord(options.stateDir)) {
        recordDocDebt(
          [
            {
              agentId: stringField(payload, 'agent_id') || MainContextName,
              ...checkoutRootFieldOf(dirname(absolutePath)),
              declaration: WholeFileDeclaration,
              hasBlock: false,
              kind: 'inline',
              repoPath,
            },
          ],
          options,
        );
      }
      return denial(proseDeferredReason(repoPath, contextName, decision.declarations));
    case HoldDecisionKind.ProseOnly:
      return isCodeBulk
        ? null
        : denial(
            proseOnlyReason(repoPath, proseOnlyDetailOf(decision), {
              isDirective: decision.isDirective,
            }),
          );
  }
};

/**
 * Answers one of its three modes, and stays silent where it has nothing to say.
 *
 * A rule whose `operations` exclude `read` has no symlink in `.claude/rules/`, so the harness never
 * loads it; the hook is the other half of that trade.
 *
 * The deny is the one `PreToolUse` channel the agent reads before the tool runs;
 * `additionalContext` would reach it after the file was written. A design document is held on every
 * rule its path selects, gates aside: a plan sketches code its own text does not yet carry, so what
 * it binds cannot be read off its text.
 *
 * A subagent sent to read a rule releases nothing for the context that sent it: its `Agent` call
 * returns at launch, before it has read anything, and the reads it makes later release only its own
 * writes.
 */
export const hook: Hook = (payload, { args, checkoutRoot, cwd, mode }) => {
  if (args[0] === 'record') {
    if (WriteTools.has(stringField(payload, 'tool_name') ?? '')) {
      recordWriteDocDebt(payload, { cwd, isCarried: isCarriedText });
      recordLanded(payload, cwd);
    } else {
      record(payload, cwd);
    }
    return null;
  }
  if (args[0] === 'stop') {
    return turnEndOutput(payload, { checkoutRoot, mode });
  }
  return gate(payload, cwd, isCodeBulkEdit({ checkoutRoot, env: process.env }));
};
