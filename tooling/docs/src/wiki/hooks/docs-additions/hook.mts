import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { Checkout } from '@tooling/github/checkouts';
import type { HookContext, HookOutcome } from '@tooling/lib/claude-hooks';
import {
  advice,
  approvalPrompt,
  denial,
  field,
  FileWrite,
  stringField,
} from '@tooling/lib/claude-hooks';

import type { WriteShape } from './closed-regions.mts';
import type { ClosedScope } from './closed-scopes.mts';

import { additionIn, markerLiftIn, regionAdditionIn } from './closed-regions.mts';
import { closedScopeFor, isGoverned } from './closed-scopes.mts';

type HoldMode = 'ask' | 'deny' | 'warn';

type HeldSubject = 'addition' | 'marker';

interface HeldWrite {
  readonly description: string;
  readonly subject: HeldSubject;
}

const HoldOutcomes: Record<HeldSubject, Record<HoldMode, string>> = {
  addition: {
    ask: 'Approve it only where the developer asked for this addition',
    deny: "Adding it needs the marker lifted, which is the author's call rather than this write's",
    warn: 'Write it only where the developer asked for this addition',
  },
  marker: {
    ask: 'Approve it only where the developer asked for the marker to change',
    deny: "Changing a marker is the author's call rather than this write's",
    warn: 'Write it only where the developer asked for the marker to change',
  },
};

interface HoldReasonOptions {
  readonly held: HeldWrite;
  readonly holdMode: HoldMode;
  readonly scope: ClosedScope | null;
}

const holdReasonFor = (repoPath: string, { held, holdMode, scope }: HoldReasonOptions): string =>
  `DOCS ADDITIONS: ${repoPath} is closed to net new content by ` +
  (scope === null
    ? 'a region marker inside it'
    : `the ${scope.whole}-level marker in ${scope.declaredIn} — ${scope.reason}`) +
  `, and ${held.description}. A correction to what is already there passes. ` +
  `${HoldOutcomes[held.subject][holdMode]}.`;

/**
 * Defines a write the hook judges: whether it creates the document, what closes the document, and
 * the text on either side of it.
 */
interface JudgedWrite {
  readonly creating: boolean;
  readonly scope: ClosedScope | null;
  readonly write: WriteShape;
}

/**
 * Names what a write does that its document holds, where it does anything held.
 *
 * A region is asked about whether or not a file-level or module-level marker reaches the document,
 * which is what lets a page be open everywhere but one table.
 *
 * @param {JudgedWrite} judged The write, and what closes its document.
 *
 * @returns {HeldWrite | null}
 *   What the write adds, or does to a marker, or null where it does neither.
 */
const heldWriteFor = ({ creating, scope, write }: JudgedWrite): HeldWrite | null => {
  const addition =
    creating && scope !== null
      ? 'it creates a page in a module closed to them'
      : ((scope === null ? null : additionIn(write)) ?? regionAdditionIn(write));
  if (addition !== null) {
    return { description: addition, subject: 'addition' };
  }
  const lift = markerLiftIn(write);
  return lift === null ? null : { description: lift, subject: 'marker' };
};

/**
 * Holds net new content in a document marked closed to it, and says nothing for a write that adds
 * nothing closed, a file no marker reaches and a write it cannot read.
 *
 * A correction to a finished page is always welcome, but a new section is a different act, and on
 * some pages the wrong one: a page whose set is fixed by a module, a taxonomy whose members are
 * declared elsewhere. The marker `<!-- additions: closed: reason -->` before the first heading
 * closes the file, the same marker in an `index.md` closes every page in that module, and a pair
 * around a passage closes that passage alone.
 *
 * The marker makes an addition the author's call, and a hook cannot tell an addition the developer
 * asked for from one nobody did. The mode decides what the hook does with one:
 *
 * 1. **`ask`** (the default): puts the call to the developer as an approval prompt
 * 2. **`deny`**: refuses the write outright
 * 3. **`warn`**: injects the reason as context
 * 4. **`off`**: silences the hook.
 */
export const hook = (payload: unknown, context: HookContext): HookOutcome => {
  if (context.mode === 'off') {
    return null;
  }
  const input = field(payload, 'tool_input');
  const filePath = stringField(input, 'file_path');
  if (filePath?.endsWith('.md') !== true) {
    return null;
  }

  const absolute = resolve(context.cwd, filePath);
  const checkout = Checkout.containing(absolute);
  if (checkout === null) {
    return null;
  }
  const repoPath = checkout.relativePathOf(absolute);
  if (!isGoverned(repoPath)) {
    return null;
  }
  const creating = !existsSync(absolute);
  const before = creating ? '' : readFileSync(absolute, 'utf8');
  const scope = closedScopeFor(checkout.root, repoPath, before);

  const fileWrite = new FileWrite(input);
  if (
    !fileWrite.isWholeFile &&
    (fileWrite.edits.length === 0 ||
      fileWrite.edits.some(edit => edit.old_string === undefined || edit.new_string === undefined))
  ) {
    return null;
  }

  const held = heldWriteFor({
    creating,
    scope,
    write: { after: fileWrite.textAfter(before, { onMissing: 'keep' }), before },
  });
  if (held === null) {
    return null;
  }

  const holdMode: HoldMode =
    context.mode === 'deny' || context.mode === 'warn' ? context.mode : 'ask';
  const reason = holdReasonFor(repoPath, { held, holdMode, scope });
  if (holdMode === 'warn') {
    return advice(reason);
  }
  return holdMode === 'deny' ? denial(reason) : approvalPrompt(reason);
};
