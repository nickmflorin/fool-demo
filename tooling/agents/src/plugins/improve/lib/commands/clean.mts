import fs from 'node:fs';
import path from 'node:path';

import type { CleanGroup, PlannedProposal, PromoteStep, StrandProposal } from '../clean/types.mts';
import type { Args, Io, SuccessResult } from '../cli/types.mts';
import type { Ledger, UsableEntry } from '../ledger/types.mts';
import type { DocumentKind } from '../schema/constants.mts';
import type { Candidate, Disposition, HistoryEntry, Observation } from '../schema/types.mts';

import { collapseObservationHistory, hasUsableFocusArea, planClean } from '../clean/clean-plan.mts';
import { CleanGroupRanks } from '../clean/constants.mts';
import { defineCommand, open, positional, refuse, save, succeed } from '../cli/command.mts';
import {
  appendNote,
  canonicalJson,
  discardsSightings,
  formatTimestamp,
  historyEntry,
  newObservation,
  recordOccurrence,
  sightingWindowOf,
} from '../ledger/ledger.mts';
import { focusDir, observationPath, relativeTo } from '../ledger/paths.mts';
import { slugFromTitle } from '../session/session.mts';

type ChosenProposal =
  | { readonly area: string; readonly group: 'strand'; readonly proposal: StrandProposal }
  | {
      readonly area?: never;
      readonly group: Exclude<CleanGroup, 'strand'>;
      readonly proposal: Exclude<PlannedProposal, StrandProposal>;
    };

type StrandChoice = Extract<ChosenProposal, { readonly group: 'strand' }>;

type ChoiceOutcome =
  | { readonly chosen: ChosenProposal; readonly problem?: never }
  | { readonly chosen?: never; readonly problem: string };

interface ProposalChoice {
  readonly area: string | undefined;
  readonly id: string;
}

interface PendingWrite {
  readonly document: unknown;
  readonly kind: DocumentKind;
}

interface AppliedProposal {
  readonly files: string[];
  readonly group: CleanGroup;
  readonly id: string;
  readonly summary: string;
}

interface ApplyContext {
  readonly changes: CleanChanges;
  readonly now: Date;
  readonly root: string;
  readonly stamp: string;
  readonly taken: Set<string>;
  readonly windowMinutes: number;
}

interface LogDispositionOptions {
  readonly session: string;
  readonly stamp: string;
}

export const help = [
  {
    prints:
      'Every mechanical proposal, each with a stable id and the ' +
      'command that applies it, in these groups: **reopen** (a ' +
      '`suppress` whose `until` date has passed, on an observation not ' +
      'resolved); **promote** (the unhandled candidates of a session ' +
      'file whose last activity is more than 14 days old, to `log` ' +
      'observations, then the file is deleted); **collapse** ' +
      '(neighboring history entries with equal canonicalized ' +
      '`details`, or from the same session within ' +
      '`sightingWindowMinutes` of each other, re-collapsed into ' +
      '`count`); **delete-session** (a ' +
      'session file with no candidates, started more than 14 days ' +
      'ago); **remove-focus** (a focus area whose `config.yaml` is ' +
      'missing, empty or unreadable and that holds no observation ' +
      'file); **strand** (an observation whose only error is a removed ' +
      'focus area, for a move into an area named on apply). Then the ' +
      '**flags**, which have no mechanical fix: every `doctor` finding ' +
      '(among them a dangling `related` slug, an unfinished merge, a ' +
      'tracked branch gone locally and on the last-fetched `origin`, ' +
      'and a `mainCommit` unreachable from the local `origin/main`), ' +
      'an observation in `researching` for more than 14 days, and a ' +
      'stale candidate that cannot be promoted because it names no ' +
      'focus area or names an unusable focus area or observation',
    section: 'Clean',
    usage: 'clean scan',
    writes:
      'Nothing. Never fetches and reads no tracker or network; git is read only for what the ' +
      'local clone holds',
  },
  {
    prints: 'What it applied',
    section: 'Clean',
    usage: 'clean apply <proposal-id>[=<focus-id>]...',
    writes:
      'The change each named proposal states, one atomic write per file; a `strand` proposal ' +
      'takes the destination area as `<proposal-id>=<focus-id>`. Refuses, writing nothing, an id ' +
      'the current ledger would not produce, a missing or unusable destination area, and a ' +
      '`strand` destination file that already exists. Stops at the first file whose result would ' +
      'not validate, keeping the files written before it',
  },
];

const ChoicePattern = /^([0-9a-f]{8})(?:=(.*))?$/;

const removeIfEmpty = (dir: string): void => {
  if (fs.existsSync(dir) && fs.readdirSync(dir).length === 0) {
    fs.rmdirSync(dir);
  }
};

class CleanChanges {
  private readonly directories: string[] = [];
  private readonly drafts = new Map<string, Observation>();
  private readonly emptied: string[] = [];
  private readonly removals: string[] = [];
  private readonly writes = new Map<string, PendingWrite>();

  public commit(root: string): void {
    for (const [file, pending] of this.writes) {
      save(root, { document: pending.document, file, kind: pending.kind });
    }
    for (const file of this.removals) {
      fs.rmSync(file, { force: true });
    }
    for (const dir of this.emptied) {
      removeIfEmpty(dir);
      removeIfEmpty(path.dirname(dir));
    }
    for (const dir of this.directories) {
      fs.rmSync(dir, { force: true, recursive: true });
    }
  }

  public draftOf(entry: UsableEntry<'observation'>): Observation {
    const existing = this.drafts.get(entry.file);
    if (existing !== undefined) {
      return existing;
    }
    const draft = structuredClone(entry.document);
    this.drafts.set(entry.file, draft);
    this.writes.set(entry.file, { document: draft, kind: entry.kind });
    return draft;
  }

  public removeDirectory(dir: string): void {
    this.directories.push(dir);
  }

  public removeFile(file: string): void {
    this.removals.push(file);
  }

  public removeFileAndTidy(file: string): void {
    this.removals.push(file);
    this.emptied.push(path.dirname(file));
  }

  public write(file: string, pending: PendingWrite): void {
    this.writes.set(file, pending);
  }
}

const logDisposition = ({ session, stamp }: LogDispositionOptions): Disposition => ({
  at: stamp,
  kind: 'log',
  session,
  until: null,
});

const sighting = (candidate: Candidate, session: string): HistoryEntry =>
  historyEntry({
    branch: null,
    details: candidate.details ?? {},
    mainCommit: null,
    now: new Date(candidate.staged),
    session,
  });

const recordSighting = (document: Observation, entry: HistoryEntry): void => {
  const { history } = document;
  const at = Date.parse(entry.at);
  const index = history.findIndex(item => Date.parse(item.at) > at);
  if (index === -1) {
    recordOccurrence(document, entry);
    return;
  }

  const same = (item: HistoryEntry): boolean =>
    canonicalJson(item.details) === canonicalJson(entry.details);

  const previous = index > 0 ? history[index - 1] : undefined;
  const next = history.at(index);
  if (previous !== undefined && same(previous)) {
    previous.count += 1;
    if (at > Date.parse(previous.lastSeen)) {
      previous.lastSeen = entry.lastSeen;
    }
  } else if (next !== undefined && same(next)) {
    next.count += 1;
    next.at = entry.at;
  } else {
    history.splice(index, 0, entry);
  }
};

const unchosen = (problem: string): ChoiceOutcome => ({ problem });

const parseChoice = (text: string): null | ProposalChoice => {
  const match = ChoicePattern.exec(text);
  const id = match?.at(1);
  return id === undefined ? null : { area: match?.at(2), id };
};

const chooseProposal = (
  text: string,
  byId: ReadonlyMap<string, PlannedProposal>,
  ledger: Ledger,
): ChoiceOutcome => {
  const choice = parseChoice(text);
  if (choice === null) {
    return unchosen(
      `"${text}" is not a proposal id (8 hex characters, and =<focus-id> for strand)`,
    );
  }
  const proposal = byId.get(choice.id);
  if (!proposal) {
    return unchosen(
      `no proposal ${choice.id} in the current ledger; run improve clean scan for the current ids`,
    );
  }
  if (proposal.needsArea) {
    if (!choice.area) {
      return unchosen(
        `${choice.id} moves an observation, so it needs a destination: ${choice.id}=<focus-id>`,
      );
    }
    if (!hasUsableFocusArea(ledger, choice.area)) {
      return unchosen(`${choice.id}=${choice.area}: no usable focus area ${choice.area}`);
    }
    return { chosen: { area: choice.area, group: proposal.group, proposal } };
  }
  if (choice.area !== undefined) {
    return unchosen(`${choice.id} is a ${proposal.group} proposal and takes no =<focus-id>`);
  }
  return { chosen: { group: proposal.group, proposal } };
};

const chooseProposals = (
  given: readonly string[],
  proposals: readonly PlannedProposal[],
  ledger: Ledger,
): ChosenProposal[] => {
  const byId = new Map(proposals.map(proposal => [proposal.id, proposal]));
  const outcomes = given.map(text => chooseProposal(text, byId, ledger));
  const chosen = outcomes.flatMap(outcome =>
    outcome.problem === undefined ? [outcome.chosen] : [],
  );
  if (chosen.length < outcomes.length) {
    const problems = outcomes.flatMap(outcome =>
      outcome.problem === undefined ? [] : [outcome.problem],
    );
    refuse(`refused, nothing written: ${problems.join('; ')}`);
  }
  return [
    ...new Map(chosen.map((item): [string, ChosenProposal] => [item.proposal.id, item])).values(),
  ];
};

const reopenObservation = (
  entry: UsableEntry<'observation'>,
  { changes, now, stamp }: ApplyContext,
): string[] => {
  const draft = changes.draftOf(entry);
  delete draft.disposition;
  appendNote(draft, { body: null, line: 'Reopened: removed the suppress disposition.', now });
  draft.updated = stamp;
  return [entry.rel];
};

const collapseObservation = (
  entry: UsableEntry<'observation'>,
  { changes, stamp, windowMinutes }: ApplyContext,
): string[] => {
  const draft = changes.draftOf(entry);
  draft.history = collapseObservationHistory(draft.history, windowMinutes);
  draft.updated = stamp;
  return [entry.rel];
};

const promoteStep = (
  step: PromoteStep,
  session: string,
  { changes, now, root, stamp, taken }: ApplyContext,
): string[] => {
  if (step.op === 'add') {
    const id = slugFromTitle(step.candidate.title, taken);
    taken.add(id);
    const file = observationPath(root, step.focus, id);
    const document = newObservation({
      description: step.candidate.description,
      focus: step.focus,
      id,
      now: new Date(step.candidate.staged),
      options: step.candidate.options,
      sighting: sighting(step.candidate, session),
      title: step.candidate.title,
    });
    changes.write(file, {
      document: { ...document, disposition: logDisposition({ session, stamp }), updated: stamp },
      kind: 'observation',
    });
    return [relativeTo(root, file)];
  }
  if (step.op === 'log' && step.observation.document.disposition) {
    return [];
  }
  const draft = changes.draftOf(step.observation);
  if (step.op === 'occur' && !discardsSightings(draft, now)) {
    recordSighting(draft, sighting(step.candidate, session));
  }
  draft.disposition ??= logDisposition({ session, stamp });
  draft.updated = stamp;
  return [step.observation.rel];
};

const promoteSession = (
  entry: UsableEntry<'session'>,
  steps: readonly PromoteStep[],
  context: ApplyContext,
): string[] => {
  const touched = steps.flatMap(step => promoteStep(step, entry.document.session, context));
  context.changes.removeFile(entry.file);
  return [...touched, entry.rel];
};

const strandObservation = (
  choice: StrandChoice,
  { changes, root, stamp }: ApplyContext,
): string[] => {
  const { entry } = choice.proposal;
  const target = observationPath(root, choice.area, entry.context.name);
  if (fs.existsSync(target)) {
    refuse(`refused, nothing written: ${relativeTo(root, target)} already exists`);
  }
  changes.write(target, {
    document: { ...structuredClone(choice.proposal.source), focus: choice.area, updated: stamp },
    kind: 'observation',
  });
  changes.removeFileAndTidy(entry.file);
  return [entry.rel, relativeTo(root, target)];
};

const applyPlainProposal = (
  proposal: Exclude<PlannedProposal, StrandProposal>,
  context: ApplyContext,
): string[] => {
  switch (proposal.group) {
    case 'collapse':
      return collapseObservation(proposal.entry, context);
    case 'delete-session':
      context.changes.removeFile(proposal.entry.file);
      return [proposal.entry.rel];
    case 'promote':
      return promoteSession(proposal.entry, proposal.steps, context);
    case 'remove-focus':
      context.changes.removeDirectory(focusDir(context.root, proposal.area.id));
      return [proposal.file];
    case 'reopen':
      return reopenObservation(proposal.entry, context);
  }
};

const applyChosenProposal = (item: ChosenProposal, context: ApplyContext): AppliedProposal => {
  const files =
    item.group === 'strand'
      ? strandObservation(item, context)
      : applyPlainProposal(item.proposal, context);
  return {
    files,
    group: item.proposal.group,
    id: item.proposal.id,
    summary:
      item.area === undefined ? item.proposal.summary : `${item.proposal.summary}: ${item.area}`,
  };
};

const publicProposal = ({ command, file, group, id, summary }: PlannedProposal) => ({
  command,
  file,
  group,
  id,
  summary,
});

const scan = (io: Io): SuccessResult => {
  const { git, ledger } = open(io);
  const { flags, proposals } = planClean(ledger, git, io.now());
  const lines = [
    proposals.length === 0 ? 'proposals: none' : 'proposals:',
    ...proposals.map(
      proposal => `  ${proposal.id}  ${proposal.group}  ${proposal.summary}  [${proposal.command}]`,
    ),
    flags.length === 0 ? 'flags: none' : 'flags:',
    ...flags.map(
      flag =>
        `  ${flag.id}  ${flag.severity}  ${flag.file}  ${flag.field || '(file)'}  ${flag.code}: ` +
        `${flag.message}`,
    ),
  ];
  return succeed(lines.join('\n'), {
    flags: flags.map(({ code, field, file, id, message, severity }) => ({
      code,
      field,
      file,
      id,
      message,
      severity,
    })),
    proposals: proposals.map(publicProposal),
  });
};

const apply = (args: Args, io: Io): SuccessResult => {
  const given = args.positionals.slice(1);
  if (given.length === 0) {
    refuse('clean apply needs at least one proposal id from clean scan');
  }
  const { git, ledger, root } = open(io);
  const now = io.now();
  const chosen = chooseProposals(given, planClean(ledger, git, now).proposals, ledger);
  const changes = new CleanChanges();
  const context: ApplyContext = {
    changes,
    now,
    root,
    stamp: formatTimestamp(now),
    taken: new Set(ledger.observations.map(entry => entry.context.name)),
    windowMinutes: sightingWindowOf(ledger),
  };
  const applied = chosen
    .toSorted(
      (left, right) => CleanGroupRanks[left.proposal.group] - CleanGroupRanks[right.proposal.group],
    )
    .map(item => applyChosenProposal(item, context));
  changes.commit(root);
  return succeed(
    applied.map(item => `applied ${item.id}  ${item.group}  ${item.summary}`).join('\n'),
    { applied },
  );
};

/**
 * Defines the `clean` command, which lists the mechanical proposals and flags for a ledger and
 * applies the proposals the developer names.
 */
export const run = defineCommand({
  run: (args, io) => {
    const action = positional(args, 0, 'a subcommand (scan, apply)');
    if (action === 'scan') {
      if (args.positionals.length > 1) {
        refuse(`unexpected argument: ${args.positionals.slice(1).join(' ')}`);
      }
      return scan(io);
    }
    if (action === 'apply') {
      return apply(args, io);
    }
    return refuse(`unknown clean subcommand ${action}`);
  },
});
