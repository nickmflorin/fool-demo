import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { Checkout, checkoutRootOf } from '@tooling/github/checkouts';
import type {
  ContextEventName,
  HookContext,
  HookOutcome,
  HookSpecificOutput,
} from '@tooling/lib/claude-hooks';
import {
  AdditionalContextLimit,
  advice,
  denial,
  field,
  FileWrite,
  stringField,
} from '@tooling/lib/claude-hooks';
import { DesignDocumentMode, DesignDocumentModes } from '@tooling/monorepo/config/hooks';
import { PlanScaffoldKinds } from '@tooling/monorepo/config/plans';
import type { DesignUnit } from '@tooling/monorepo/config/rules';
import { DesignUnits } from '@tooling/monorepo/config/rules';
import { isDesignDocument } from '@tooling/monorepo/journal';
import { fileTreesOf } from '@tooling/monorepo/markdown';
import type { ILibraryRule } from '@tooling/monorepo/model';
import {
  DesignDocumentWrite,
  DesignEditKind,
  designEditKindOf,
  gatedStemsFor,
  JournalPath,
  Repository,
  textBeforeWrite,
} from '@tooling/monorepo/model';
import { isLayoutOnlyEdit } from '@tooling/monorepo/source';

import type { EditPlacement } from './edit-placement.mts';
import type { FileListingEdit } from './file-listing-edit.mts';
import type { DesignDocumentSelection, HeldRuleGroup, RuleGroup } from './types.mts';
import type { SentinelOptions } from '../../../../sessions/index.mts';

import { claimOnce, hasClaim, sentinelOptionsOf } from '../../../../sessions/index.mts';
import { loadedSettingsRootsOf } from '../../../../settings/index.mts';
import { contextNameOf } from '../../../context-name.mts';
import {
  canRecord,
  claimNamed,
  ruleSentinelSegmentOf,
  wasNamed,
  wasRead,
} from '../../../reads/read-sentinels.mts';
import {
  advisoryReason,
  appliesWhenLinesOf,
  recorderRegisteredIn,
} from '../../../reads/write-hold.mts';

import { isCheckboxTick, isChecklistItemEdit } from './checkbox-tick.mts';
import { WriteTool } from './constants.mts';
import { editPlacementOf } from './edit-placement.mts';
import { fileListingEditOf } from './file-listing-edit.mts';
import { isLocalDesignDocument } from './local-settings.mts';
import { isProseOnlyEdit } from './prose-only-edit.mts';
import { designDocumentSelection, PlacementStems } from './selection.mts';
import { mentionedPathsOf, selectionScopeOf, touchedTreePaths } from './signals.mts';
import { HeldGroupKind, SelectionScope } from './types.mts';

const TemplateNotice = [
  'DESIGN DOCUMENT TEMPLATE: start from the template of its kind',
  `(${Object.values(PlanScaffoldKinds)
    .map(({ template }) => template)
    .join(', ')}),`,
  'and scaffold a committed document with the docs-writing-design skill.',
].join(' ');

const NamingNotice = [
  'DESIGN DOCUMENT NAME: a new engineering-journal document is named <subject>-<Mon><DD><YYYY>,',
  'and the parts of a plan folder keep their fixed names. Rename what this write creates:',
].join(' ');

const isMode = (value: unknown): value is DesignDocumentMode =>
  DesignDocumentModes.includes(value as DesignDocumentMode);

const readMode = (value: string): DesignDocumentMode =>
  isMode(value) ? value : DesignDocumentMode.Hold;

interface DesignDocument {
  readonly isNewJournalDocument: boolean;
  /**
   * The files an edit names only in prose in the document it leaves, which select rules that hold
   * nothing; empty on a whole-document write and on an edit that cannot be placed in the file, so
   * every file such a call names holds it.
   */
  readonly mentionedPaths: readonly string[];
  /**
   * The stems a narrowed edit may be held on (the gated rules its changed text exercises, and for a
   * tree addition or a file listing the placement rules the files it adds select), or null where
   * the edit's kind narrows nothing and the units it changes decide the hold alone.
   */
  readonly narrowedStems: null | ReadonlySet<string>;
  /**
   * The checkout whose library the rules are selected from.
   */
  readonly root: string;
  readonly scope: SelectionScope;
  /**
   * The text whose signals select rules: what the write adds, or the whole plan.
   */
  readonly signalText: string;
  /**
   * The name the notice gives the call it holds, such as `this write to <path>`.
   */
  readonly subject: string;
  readonly text: string;
  /**
   * The files held by the file trees the write touches, empty where the call has no placement.
   */
  readonly treePaths: readonly string[];
  /**
   * The units of the document the call changes, which decide the rules that can hold it.
   */
  readonly units: ReadonlySet<DesignUnit>;
}

const isPlanMode = (payload: unknown): boolean =>
  stringField(payload, 'permission_mode') === 'plan';

interface ScopeOptions {
  /**
   * Whether the file sits outside every checkout and is not the plan file.
   */
  readonly isOutside: boolean;
  readonly root: string;
  /**
   * The files held by the file trees the write touches, which count as paths the write names.
   */
  readonly treePaths: readonly string[];
}

/**
 * Chooses which signals a write is judged on.
 *
 * A write that adds no path, no workspace and no code block makes nothing concrete, so what it adds
 * can break only the plan tier. One that does is judged on the signals it adds rather than the
 * whole document's, so an edit naming one workspace is not held on the rules of every workspace the
 * page names elsewhere, which the edit never touched.
 */
const scopeOf = (input: unknown, { isOutside, root, treePaths }: ScopeOptions): SelectionScope =>
  isOutside
    ? SelectionScope.Language
    : selectionScopeOf(new FileWrite(input).addedText, {
        repository: Repository.at(root),
        treePaths,
      });

const placementOfCall = (
  payload: unknown,
  { before }: { readonly before: string },
): EditPlacement | null =>
  stringField(payload, 'tool_name') === WriteTool.Write
    ? null
    : editPlacementOf(field(payload, 'tool_input'), before);

const mentionedPathsOfCall = (
  input: unknown,
  { placement }: { readonly placement: EditPlacement | null },
): readonly string[] =>
  placement === null
    ? []
    : mentionedPathsOf(placement.text, {
        added: new FileWrite(input).addedText,
        spans: placement.spans,
      });

const treeFilesOf = (document: string): string[] =>
  fileTreesOf(document).flatMap(tree => tree.paths);

/**
 * Lists the files an edit adds to the document's file trees, or returns `null` where it drops or
 * moves a file an existing tree held.
 *
 * An edit that changes where existing entries resolve has changed what they mean, so it keeps the
 * full hold.
 */
const addedTreeFilesOf = ({
  before,
  text,
}: {
  readonly before: string;
  readonly text: string;
}): null | string[] => {
  const prior = new Set(treeFilesOf(before));
  const posterior = new Set(treeFilesOf(text));
  return [...prior].some(path => !posterior.has(path))
    ? null
    : [...posterior].filter(path => !prior.has(path));
};

interface NarrowedStemsOptions {
  readonly before: string;
  readonly contextName: string;
  readonly repoPath: string;
  readonly root: string;
  readonly text: string;
}

const placementStemsOf = (
  paths: readonly string[],
  { contextName, root, text }: Pick<NarrowedStemsOptions, 'contextName' | 'root' | 'text'>,
): string[] =>
  designDocumentSelection(text, {
    contextName,
    root,
    scope: SelectionScope.Full,
    signalText: '',
    treePaths: paths,
  }).groups.flatMap(group =>
    group.rules.flatMap(rule => (PlacementStems.has(rule.stem) ? [rule.stem] : [])),
  );

const treeAdditionStemsOf = (
  gated: readonly string[],
  options: NarrowedStemsOptions,
): null | ReadonlySet<string> => {
  const added = addedTreeFilesOf(options);
  return added === null ? null : new Set([...gated, ...placementStemsOf(added, options)]);
};

const listingStemsOf = (
  listing: FileListingEdit,
  options: NarrowedStemsOptions,
): ReadonlySet<string> =>
  new Set([
    ...gatedStemsFor(options),
    ...(listing.isEntryChanged ? placementStemsOf(listing.paths, options) : []),
  ]);

const narrowedStemsOf = (
  kind: DesignEditKind,
  options: NarrowedStemsOptions,
): null | ReadonlySet<string> => {
  switch (kind) {
    case DesignEditKind.Full:
      return null;
    case DesignEditKind.Prose:
      return new Set(gatedStemsFor(options));
    case DesignEditKind.TreeAddition:
      return treeAdditionStemsOf(gatedStemsFor(options), options);
  }
};

const createsTemplatedDocument = (absolute: string): boolean => {
  const checkout = Checkout.containing(absolute);
  return (
    checkout !== null &&
    !existsSync(absolute) &&
    JournalPath.of(checkout.relativePathOf(absolute)).takesTemplate
  );
};

const templateNoticesOf = (payload: unknown, cwd: string): string[] => {
  const filePath = stringField(field(payload, 'tool_input'), 'file_path');
  return filePath !== undefined && createsTemplatedDocument(resolve(cwd, filePath))
    ? [TemplateNotice]
    : [];
};

/**
 * Resolves the design document a write produces, or `null` where the file is none or the edit is of
 * a kind that holds nothing.
 *
 * In plan mode Claude Code writes its plan file under its own plans directory, outside every
 * checkout, so a write in that mode outside every checkout is the plan; one inside a checkout is a
 * change the developer approved, and is judged by its path. A file outside every checkout is
 * selected from the session's checkout, and outside plan mode it runs the plan tier and the
 * language signal alone.
 */
const writtenDocumentOf = (payload: unknown, cwd: string): DesignDocument | null => {
  const input = field(payload, 'tool_input');
  const filePath = stringField(input, 'file_path');
  if (filePath === undefined || filePath === '') {
    return null;
  }
  const absolute = resolve(cwd, filePath);
  const checkout = Checkout.containing(absolute);
  const repoPath = checkout?.relativePathOf(absolute);
  const root = checkout?.root ?? checkoutRootOf(cwd);
  if (root === null) {
    return null;
  }
  const isPlanFile = checkout === null && isPlanMode(payload);
  const isDocument =
    (repoPath !== undefined && isDesignDocument(repoPath)) ||
    isPlanFile ||
    isLocalDesignDocument(absolute, { checkoutRoot: root });
  if (!isDocument || isCheckboxTick(input)) {
    return null;
  }
  const before = textBeforeWrite(absolute);
  if (
    isChecklistItemEdit(input, { fileText: before }) ||
    isLayoutOnlyEdit(input) ||
    isProseOnlyEdit(input, { fileText: before })
  ) {
    return null;
  }
  const placement = placementOfCall(payload, { before });
  const treePaths =
    placement === null ? [] : touchedTreePaths(placement.text, { spans: placement.spans });
  const text = new FileWrite(input).textAfter(before);
  const exists = existsSync(absolute);
  const listing = exists ? fileListingEditOf(input, { fileText: before, placement }) : null;
  const narrowing: NarrowedStemsOptions = {
    before,
    contextName: contextNameOf(payload),
    repoPath: repoPath ?? absolute,
    root,
    text,
  };
  const { units } = DesignDocumentWrite.of({ before: exists ? before : undefined, input });
  return {
    isNewJournalDocument: createsTemplatedDocument(absolute),
    mentionedPaths: mentionedPathsOfCall(input, { placement }),
    narrowedStems:
      listing === null
        ? narrowedStemsOf(
            designEditKindOf(input, { fileText: exists ? before : undefined }),
            narrowing,
          )
        : listingStemsOf(listing, narrowing),
    root,
    scope: scopeOf(input, { isOutside: checkout === null && !isPlanFile, root, treePaths }),
    signalText: new FileWrite(input).addedText,
    subject: `this write to ${repoPath ?? absolute}`,
    text,
    treePaths,
    units,
  };
};

const plannedDocumentOf = (payload: unknown, cwd: string): DesignDocument | null => {
  const root = checkoutRootOf(cwd);
  if (root === null) {
    return null;
  }
  const text = stringField(field(payload, 'tool_input'), 'plan') ?? '';
  const { units } = DesignDocumentWrite.of({
    before: undefined,
    input: { content: text },
  });
  return {
    isNewJournalDocument: false,
    mentionedPaths: [],
    narrowedStems: null,
    root,
    scope: SelectionScope.Full,
    signalText: text,
    subject: 'this plan',
    text,
    treePaths: [],
    units,
  };
};

interface ListFormOptions {
  readonly isCompact: boolean;
}

interface GroupedListOfOptions<Group extends RuleGroup> extends ListFormOptions {
  readonly listed: readonly ILibraryRule[];
  readonly originOf: (group: Group, rule: ILibraryRule) => string;
}

const groupedListOf = <Group extends RuleGroup>(
  groups: readonly Group[],
  { isCompact, listed, originOf }: GroupedListOfOptions<Group>,
): string[] => {
  const stems = new Set(listed.map(rule => rule.stem));
  return groups.flatMap(group => {
    const rules = group.rules.filter(rule => stems.has(rule.stem));
    return rules.length === 0
      ? []
      : [
          `${group.heading}:`,
          ...rules.flatMap(rule =>
            isCompact
              ? [`- ${rule.path}`]
              : [
                  `- ${rule.path}: ${rule.description}${originOf(group, rule)}`,
                  ...appliesWhenLinesOf(rule),
                ],
          ),
        ];
  });
};

const compactSentenceOf = ({ isCompact }: ListFormOptions): string =>
  isCompact
    ? " The descriptions are left out to fit: each rule's own file states what it governs."
    : '';

const bindingNotesOf = ({ kind }: HeldRuleGroup, rule: ILibraryRule): string[] => {
  switch (kind) {
    case HeldGroupKind.CodeFences:
      return [];
    case HeldGroupKind.NamedFiles:
    case HeldGroupKind.NamedWorkspaces:
      return PlacementStems.has(rule.stem) ? ['placement'] : [];
    case HeldGroupKind.PlanTier:
      return [
        rule.designUnits === null ? 'binds every unit' : `binds ${rule.designUnits.join(', ')}`,
      ];
  }
};

interface HeldOriginOfOptions {
  readonly rule: ILibraryRule;
  readonly sources: ReadonlyMap<string, string>;
}

const heldOriginOf = (group: HeldRuleGroup, { rule, sources }: HeldOriginOfOptions): string => {
  const source = sources.get(rule.stem);
  const notes = [
    ...bindingNotesOf(group, rule),
    ...(source === undefined ? [] : [`from ${source}`]),
  ];
  return notes.length === 0 ? '' : ` (${notes.join(', ')})`;
};

const listOf = (
  { groups, sources }: DesignDocumentSelection,
  listed: readonly ILibraryRule[],
  { isCompact }: ListFormOptions,
): string[] =>
  groupedListOf(groups, {
    isCompact,
    listed,
    originOf: (group, rule) => heldOriginOf(group, { rule, sources }),
  });

const advisedListOf = (
  groups: readonly RuleGroup[],
  listed: readonly ILibraryRule[],
  { isCompact }: ListFormOptions,
): string[] => groupedListOf(groups, { isCompact, listed, originOf: () => '' });

const gapNotice = (selection: DesignDocumentSelection): string =>
  `DESIGN DOCUMENT: this document carries a ${selection.gap.join(', ')} code block and names no ` +
  'workspace or path. Name the workspace or the files the code lands in, and the rules for them ' +
  'are selected.';

interface RulesNoticeOptions extends ListFormOptions {
  readonly isHolding: boolean;
  readonly listed: readonly ILibraryRule[];
  readonly scoped: number;
  readonly selection: DesignDocumentSelection;
}

const narrowingSentenceOf = (scoped: number): string =>
  scoped === 0
    ? ''
    : ` It is held on the rules the changed text describes; the ${String(scoped)} others the ` +
      `page names are listed under WRITE SCOPE.`;

const rulesNotice = (
  document: DesignDocument,
  { isHolding, listed, scoped, selection, ...form }: RulesNoticeOptions,
): string => {
  const count = String(listed.length);
  const opening = isHolding
    ? `DESIGN DOCUMENT: ${document.subject} is held on ${count} rule(s) that bind the design it ` +
      'describes and have not been read this session. Read each in full with the Read tool, no ' +
      'offset and no limit, every one in the same message so the reads run in parallel, then ' +
      'make the same call again. A retry before the read is held again.'
    : `DESIGN DOCUMENT: ${count} rule(s) bind the design ${document.subject} describes. Read ` +
      'every one in full before going on.';
  return [
    `${opening}${narrowingSentenceOf(scoped)}${compactSentenceOf(form)}`,
    ...listOf(selection, listed, form),
  ].join('\n');
};

const unitsPhraseOf = (units: ReadonlySet<DesignUnit>): string =>
  units.size === 0
    ? 'no unit'
    : DesignUnits.filter(unit => [...units].some(changed => changed === unit)).join(', ');

interface NarrowedNoticeOptions extends ListFormOptions {
  readonly named: readonly ILibraryRule[];
  readonly selection: DesignDocumentSelection;
}

const narrowedNotice = (
  document: DesignDocument,
  { named, selection, ...form }: NarrowedNoticeOptions,
): string =>
  [
    `WRITE SCOPE: ${String(named.length)} further rule(s) bind the design ${document.subject} ` +
      `describes, and the units it changes (${unitsPhraseOf(document.units)}) cannot break ` +
      'them, so they do not hold it. A rule declaring `plan` holds only the units its ' +
      '`design-units` field names; a file or workspace the write names holds it on the ' +
      'placement rules alone unless the write changes a code block; the code-fence rules hold ' +
      'only a code-block change; a code-block change holds no rule scoped to programming ' +
      'languages that none of the code blocks of the document is written in, a placement rule ' +
      'excepted; and an edit that changes prose, a table or a file listing is held only on the ' +
      'rules the text it changes exercises. Each one listed holds a later write that changes a ' +
      `unit it binds.${compactSentenceOf(form)}`,
    ...listOf(selection, named, form),
  ].join('\n');

interface HeldOfOptions {
  readonly narrowedStems: null | ReadonlySet<string>;
  readonly selection: DesignDocumentSelection;
}

const heldOf = (
  unread: readonly ILibraryRule[],
  { narrowedStems, selection }: HeldOfOptions,
): readonly ILibraryRule[] => {
  const unitHeld = unread.filter(rule => selection.held.has(rule.stem));
  return narrowedStems === null ? unitHeld : unitHeld.filter(rule => narrowedStems.has(rule.stem));
};

interface ScopeNoticeOptions extends ListFormOptions {
  readonly advised: readonly ILibraryRule[];
  readonly selection: DesignDocumentSelection;
}

const scopeNotice = (
  document: DesignDocument,
  { advised, selection, ...form }: ScopeNoticeOptions,
): string =>
  [
    `WRITE SCOPE: ${String(advised.length)} further rule(s) attach to the files ` +
      `${document.subject} names only in prose, outside every code block and file tree. A ` +
      'mention sketches no code for those files, so the rules do not hold it. Each one holds a ' +
      'later write that names its file inside a code block or a file tree, that adds a code ' +
      `block in its language, or that writes the whole document.${compactSentenceOf(form)}`,
    ...advisedListOf(selection.advised, advised, form),
  ].join('\n');

const degradedNoticesOf = (
  mode: DesignDocumentMode,
  { advisory }: { readonly advisory: string },
): string[] => {
  switch (mode) {
    case DesignDocumentMode.Hold:
      return [`DESIGN DOCUMENT GATE DEGRADED: ${advisory}`];
    /* istanbul ignore next -- the hook returns before this when the mode is off */
    case DesignDocumentMode.Off:
    case DesignDocumentMode.Warn:
      return [];
  }
};

type NoticeForm =
  | { readonly isRulesCompact: false; readonly isScopeCompact: boolean }
  | { readonly isRulesCompact: true; readonly isScopeCompact: true };

const cutNoticesOf = (cut: number): string[] =>
  cut === 0
    ? []
    : [
        `NOTICE CUT: ${String(cut)} further rule(s) are left out of this notice to keep it ` +
          'within the context limit. None of them is recorded as named, so a later notice can ' +
          'still list them.',
      ];

interface FittedNotice {
  readonly count: number;
  readonly text: string;
}

interface FittedNoticeOptions<Form> {
  readonly compactest: Form;
  readonly noticeOf: (form: Form, count: number) => string;
  readonly roomier: readonly Form[];
  readonly total: number;
}

const fittedNoticeOf = <Form,>({
  compactest,
  noticeOf,
  roomier,
  total,
}: FittedNoticeOptions<Form>): FittedNotice => {
  for (const form of roomier) {
    const text = noticeOf(form, total);
    if (text.length <= AdditionalContextLimit) {
      return { count: total, text };
    }
  }
  let count = total;
  let text = noticeOf(compactest, count);
  while (count > 0 && text.length > AdditionalContextLimit) {
    count -= 1;
    text = noticeOf(compactest, count);
  }
  return { count, text };
};

interface NoticeRules {
  readonly advised: readonly ILibraryRule[];
  readonly listed: readonly ILibraryRule[];
  readonly named: readonly ILibraryRule[];
}

const leadingRulesOf = ({ advised, listed, named }: NoticeRules, count: number): NoticeRules => ({
  advised: advised.slice(0, Math.max(0, count - listed.length - named.length)),
  listed: listed.slice(0, count),
  named: named.slice(0, Math.max(0, count - listed.length)),
});

const scopeClaimKeyOf = (rule: ILibraryRule): string =>
  `write-scope--${ruleSentinelSegmentOf(rule.stem)}`;

const claimDelivered = ({ listed, named }: NoticeRules, options: SentinelOptions): void => {
  for (const rule of listed) {
    claimNamed(rule, options);
  }
  for (const rule of named) {
    claimOnce(scopeClaimKeyOf(rule), options);
  }
};

interface RespondOptions {
  readonly mode: DesignDocumentMode;
  readonly namingNotices?: readonly string[];
  readonly payload: unknown;
}

interface HookCall {
  /**
   * The directory the payload's relative paths resolve against.
   */
  readonly cwd: string;
  readonly mode: DesignDocumentMode;
}

/**
 * Returns the output that holds a design document's call until the rules that hold it have been
 * read, the advice within {@link AdditionalContextLimit} that names them where it does not hold or
 * points a new journal document that takes a template at the templates, or `null` where nothing is
 * left to say. The naming notices a caller passes lead the output.
 *
 * Advice leaves out the rules that do not fit and records as named only the rules it delivers, so a
 * later notice offers the rest again. Claude Code replaces hook context past that limit with a
 * short preview, so advice that overran it would reach the session cut short.
 *
 * Claude Code takes one answer from each hook call, so a naming notice reaches the session only in
 * the same output as the rules, fitted under the same limit.
 */
const respond = (
  document: DesignDocument,
  { mode, namingNotices = [], payload }: RespondOptions,
): HookOutcome => {
  const selection = designDocumentSelection(document.text, {
    contextName: contextNameOf(payload),
    mentionedPaths: document.mentionedPaths,
    root: document.root,
    scope: document.scope,
    signalText: document.signalText,
    treePaths: document.treePaths,
    units: document.units,
  });
  const options = sentinelOptionsOf(payload);
  const advisory = advisoryReason({
    canWrite: canRecord(options.stateDir),
    isRecorderRegistered: loadedSettingsRootsOf(field(payload, 'cwd'), document.root).every(
      settingsRoot => recorderRegisteredIn(settingsRoot) !== false,
    ),
  });
  const isHolding = mode === DesignDocumentMode.Hold && advisory === undefined;
  const unread = selection.groups
    .flatMap(group => group.rules)
    .filter(rule => !wasRead(rule.stem, options));
  const held = heldOf(unread, { narrowedStems: document.narrowedStems, selection });
  const heldStems = new Set(held.map(rule => rule.stem));
  const scoped = unread.filter(rule => !heldStems.has(rule.stem));
  const offered: NoticeRules = {
    advised: selection.advised
      .flatMap(group => group.rules)
      .filter(rule => !wasRead(rule.stem, options)),
    listed: isHolding ? held : held.filter(rule => !wasNamed(rule.stem, options)),
    named: scoped.filter(rule => !hasClaim(scopeClaimKeyOf(rule), options)),
  };
  const total = offered.listed.length + offered.named.length + offered.advised.length;

  const noticeIn = ({ isRulesCompact, isScopeCompact }: NoticeForm, count: number): string => {
    const { advised, listed, named } = leadingRulesOf(offered, count);
    return [
      ...namingNotices,
      ...(listed.length === 0
        ? []
        : [
            rulesNotice(document, {
              isCompact: isRulesCompact,
              isHolding,
              listed,
              scoped: scoped.length,
              selection,
            }),
          ]),
      ...(named.length === 0
        ? []
        : [narrowedNotice(document, { isCompact: isScopeCompact, named, selection })]),
      ...(advised.length === 0
        ? []
        : [scopeNotice(document, { advised, isCompact: isScopeCompact, selection })]),
      ...cutNoticesOf(total - count),
      ...(advisory !== undefined && offered.listed.length > 0
        ? degradedNoticesOf(mode, { advisory })
        : []),
      ...(selection.gap.length === 0 ? [] : [gapNotice(selection)]),
      ...(document.isNewJournalDocument ? [TemplateNotice] : []),
    ].join('\n\n');
  };

  const reason = noticeIn({ isRulesCompact: false, isScopeCompact: false }, total);
  if (reason === '') {
    return null;
  }
  if (isHolding && offered.listed.length > 0) {
    claimDelivered(offered, options);
    return denial(reason);
  }
  const fitted = fittedNoticeOf<NoticeForm>({
    compactest: { isRulesCompact: true, isScopeCompact: true },
    noticeOf: noticeIn,
    roomier: [
      { isRulesCompact: false, isScopeCompact: false },
      { isRulesCompact: false, isScopeCompact: true },
    ],
    total,
  });
  claimDelivered(leadingRulesOf(offered, fitted.count), options);
  return advice(fitted.text);
};

interface PlanModeContextOptions {
  /**
   * The event the context answers, which the harness requires the answer to name.
   */
  readonly event: ContextEventName;
  readonly mode: DesignDocumentMode;
  readonly text: string;
}

const PlanModeHeldNotices = {
  [DesignDocumentMode.Hold]:
    ', and ExitPlanMode is held on those that bind a unit the plan contains',
  [DesignDocumentMode.Off]: '',
  [DesignDocumentMode.Warn]: '',
} as const satisfies Record<DesignDocumentMode, string>;

/**
 * Returns the context a session entering plan mode, or sending a prompt in it, receives: the rules
 * that bind its plan's design that it has neither read nor been named, so they arrive before
 * drafting rather than at `ExitPlanMode`, followed by the pointer to the design document templates
 * wherever it names any rule.
 *
 * The context is fitted within {@link AdditionalContextLimit}, leaving out the rules that do not
 * fit and recording as named only the rules it delivers, so a later prompt offers the rest again.
 * Claude Code replaces hook context past that limit with a short preview.
 */
const planModeContext = (
  payload: unknown,
  cwd: string,
  { event, mode, text }: PlanModeContextOptions,
): HookSpecificOutput | null => {
  const root = checkoutRootOf(cwd);
  if (root === null) {
    return null;
  }
  const selection = designDocumentSelection(text, {
    contextName: contextNameOf(payload),
    root,
    scope: SelectionScope.Full,
  });
  const options = sentinelOptionsOf(payload);
  const offered = selection.groups
    .flatMap(group => group.rules)
    .filter(rule => !wasRead(rule.stem, options) && !wasNamed(rule.stem, options));
  if (offered.length === 0) {
    return null;
  }

  const noticeIn = (form: ListFormOptions, count: number): string => {
    const listed = offered.slice(0, count);
    return [
      [
        `PLAN MODE: ${String(listed.length)} rule(s) bind the design this plan describes` +
          `${PlanModeHeldNotices[mode]}. Read every one in full before drafting, every one in ` +
          `the same message so the reads run in parallel.${compactSentenceOf(form)}`,
        ...listOf(selection, listed, form),
      ].join('\n'),
      ...cutNoticesOf(offered.length - count),
      TemplateNotice,
    ].join('\n\n');
  };

  const fitted = fittedNoticeOf<ListFormOptions>({
    compactest: { isCompact: true },
    noticeOf: noticeIn,
    roomier: [{ isCompact: false }],
    total: offered.length,
  });
  for (const rule of offered.slice(0, fitted.count)) {
    claimNamed(rule, options);
  }
  return { additionalContext: fitted.text, hookEventName: event };
};

const namingReasonOf = (payload: unknown, cwd: string): null | string => {
  const filePath = stringField(field(payload, 'tool_input'), 'file_path');
  const absolute = resolve(cwd, filePath ?? '');
  const checkout = filePath === undefined ? null : Checkout.containing(absolute);
  if (checkout === null) {
    return null;
  }
  const defects = JournalPath.of(checkout.relativePathOf(absolute)).creationDefects(path =>
    existsSync(join(checkout.root, path)),
  );
  return defects.length === 0 ? null : [NamingNotice, ...defects].join('\n');
};

const rulesOrTemplateOutcomeOf = (
  payload: unknown,
  { cwd, mode, namingNotices = [] }: HookCall & Pick<RespondOptions, 'namingNotices'>,
): HookOutcome => {
  const document = writtenDocumentOf(payload, cwd);
  if (document !== null) {
    return respond(document, { mode, namingNotices, payload });
  }
  const notices = [...namingNotices, ...templateNoticesOf(payload, cwd)];
  return notices.length === 0 ? null : advice(notices.join('\n\n'));
};

const writeOutcomeOf = (payload: unknown, call: HookCall): HookOutcome => {
  const naming = namingReasonOf(payload, call.cwd);
  if (naming === null) {
    return rulesOrTemplateOutcomeOf(payload, call);
  }
  switch (call.mode) {
    case DesignDocumentMode.Hold:
      return denial(naming);
    /* istanbul ignore next -- the hook returns before this when the mode is off */
    case DesignDocumentMode.Off:
      return null;
    case DesignDocumentMode.Warn:
      return rulesOrTemplateOutcomeOf(payload, { ...call, namingNotices: [naming] });
  }
};

const preToolUse = (payload: unknown, call: HookCall): HookOutcome => {
  const tool = stringField(payload, 'tool_name');
  if (tool === 'ExitPlanMode') {
    const document = plannedDocumentOf(payload, call.cwd);
    return document === null ? null : respond(document, { mode: call.mode, payload });
  }
  return tool !== undefined && Object.values(WriteTool).includes(tool as WriteTool)
    ? writeOutcomeOf(payload, call)
    : null;
};

const dispatch = (payload: unknown, call: HookCall): HookOutcome => {
  const event = stringField(payload, 'hook_event_name');
  if (event === 'PreToolUse') {
    return preToolUse(payload, call);
  }
  if (event === 'UserPromptSubmit' && isPlanMode(payload)) {
    return planModeContext(payload, call.cwd, {
      event,
      mode: call.mode,
      text: stringField(payload, 'prompt') ?? '',
    });
  }
  if (event === 'PostToolUse' && stringField(payload, 'tool_name') === 'EnterPlanMode') {
    return planModeContext(payload, call.cwd, { event, mode: call.mode, text: '' });
  }
  return null;
};

/**
 * Holds a design document's write or plan until the rules that bind its design and a unit it
 * changes have been read (for a narrowed edit, only those its changed text exercises), or names
 * them as context where the mode does not hold, and points a write that creates a journal document
 * for which {@link JournalPath.takesTemplate} is true at the templates.
 *
 * A write that creates a journal path breaking the naming convention is denied where the mode
 * holds, and advised on where it warns.
 *
 * A mode the registry entry does not declare holds, as `hold` does.
 */
export const hook = (payload: unknown, context: HookContext): HookOutcome => {
  const mode = readMode(context.mode);
  if (mode === DesignDocumentMode.Off) {
    return null;
  }
  return dispatch(payload, { cwd: context.cwd, mode });
};
