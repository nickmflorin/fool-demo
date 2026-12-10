import { code } from '@tooling/lib/markdown';

import type { MergeHoldKind } from '../pull-requests/landing.mts';

import { Vocabulary } from '../../model/vocabulary/index.mts';
import { GeneratedPageId, GeneratedPages } from '../pages.mts';
import { MergeHoldKinds, MergeHolds, WatchEventKind } from '../pull-requests/landing.mts';

const LandingPage = GeneratedPages.get(GeneratedPageId.PrLandingAndMerging);

const MergeHoldId = Object.freeze({
  BaseCiFailing: 'base-ci-failing',
  ChangesRequested: 'changes-requested',
  CheckFailing: 'check-failing',
  CheckPending: 'check-pending',
  CiFailing: 'ci-failing',
  CiMissing: 'ci-missing',
  CiPending: 'ci-pending',
  Conflicting: 'conflicting',
  Draft: 'draft',
  MergeabilityUnknown: 'mergeability-unknown',
  NotOpen: 'not-open',
  PendingNotes: 'pending-notes',
  ReviewRequired: 'review-required',
  UnansweredFeedback: 'unanswered-feedback',
  UnrepliedOwnThreads: 'unreplied-own-threads',
  WaitingOn: 'waiting-on',
} as const satisfies Readonly<Record<string, MergeHoldKind>>);

const MergeHoldMeanings = {
  'base-ci-failing':
    "The base branch's own CI run is failing, so a merge would land on a broken base",
  'changes-requested': 'A reviewer asked for changes that no later approval has replaced',
  'check-failing': 'A check other than ci-success concluded without passing',
  'check-pending': 'A check other than ci-success has not concluded',
  'ci-failing': 'The required check concluded as a failure on the head',
  'ci-missing': 'No CI run exists on the head',
  'ci-pending': 'A CI run on the head has not concluded',
  conflicting: 'The head conflicts with the base',
  draft: 'The pull request is a draft',
  'mergeability-unknown': 'GitHub has not computed whether the head merges cleanly',
  'not-open': 'The pull request is closed or already merged',
  'pending-notes': 'A pending review of the author holds comments',
  'review-required': 'The base branch requires an approval the pull request does not have',
  'unanswered-feedback': 'Feedback from anyone has no reply, and its reviewer has not resolved it',
  'unreplied-own-threads': "A thread opened by the pull request's author has no reply",
  'waiting-on': 'The pull request declares another pull request that has not merged or closed',
} as const satisfies Record<MergeHoldKind, string>;

export const MergeHoldsVocabulary = Vocabulary.define({
  columns: [
    { field: 'clearedBy', header: 'Cleared by' },
    { field: 'step', format: code, header: 'Step' },
  ],
  entries: MergeHoldKinds.map(hold => ({
    clearedBy: MergeHolds[hold].clearedBy,
    docs: { meaning: MergeHoldMeanings[hold] },
    id: hold,
    step: MergeHolds[hold].step,
  })),
  ids: MergeHoldId,
  keyHeader: 'Hold',
  page: GeneratedPageId.PrLandingAndMerging,
  region: LandingPage.regions.mergeHolds,
});

const WatchEventMeanings = {
  'base-moved': "The base branch's head differs from the read before",
  conflicts:
    'The first local read, or a trial merge onto the base flipped between clean and conflicting',
  'failing-job': "A workflow's job is failing that the read before, on the same head, did not hold",
  mergeable: 'The first read, or the pull request is mergeable in a way it was not before',
  'new-feedback':
    "An activity is newer than the watch's start, from neither the viewer nor a noise login",
  'new-head': 'The head differs from the read before',
  'required-check':
    'The rollup is terminal, and the verdict or the head changed since the read before',
  state: 'The first read, or the pull request changed state',
} as const satisfies Record<WatchEventKind, string>;

const WatchEventLines = {
  'base-moved': 'base-moved=<base>@<short sha>',
  conflicts: 'conflicts=<clean|conflicting>',
  'failing-job': 'FAILING JOB <name>',
  mergeable: 'mergeable=<VALUE>',
  'new-feedback': 'NEW FEEDBACK from <login> (<STATE>): <url>',
  'new-head': 'new head <short commit id>',
  'required-check': 'ci-success=<VERDICT>, then failing=[...]',
  state: 'state=<STATE>',
} as const satisfies Record<WatchEventKind, string>;

export const WatchEventsVocabulary = Vocabulary.define({
  columns: [{ field: 'line', format: code, header: 'Line' }],
  entries: Object.values(WatchEventKind).map(kind => ({
    docs: { meaning: WatchEventMeanings[kind] },
    id: kind,
    line: WatchEventLines[kind],
  })),
  ids: WatchEventKind,
  keyHeader: 'Event',
  page: GeneratedPageId.PrLandingAndMerging,
  region: LandingPage.regions.watchEvents,
});
