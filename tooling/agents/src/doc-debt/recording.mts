import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { Checkout } from '@tooling/github/checkouts';
import { field, FileWrite, stringField } from '@tooling/lib/claude-hooks';
import { isMachineWrittenPath } from '@tooling/monorepo/config/paths';
import { MainContextName, RuleCorpora, RuleId } from '@tooling/monorepo/config/rules';
import { isSpecifierOnlyEdit } from '@tooling/monorepo/imports';
import { isMildProseOnlyWrite, libraryEntries } from '@tooling/monorepo/model';
import {
  isLayoutOnlyEdit,
  resolvesConflictsFromSides,
  topLevelDeclarationsOf,
} from '@tooling/monorepo/source';

import { contextNameOf } from '../rules/context-name.mts';
import { canRecord } from '../rules/reads/read-sentinels.mts';
import { readTextOrUndefined } from '../rules/reads/write-hold.mts';
import { sentinelOptionsOf } from '../sessions/index.mts';

import { checkoutRootFieldOf, recordDocDebt } from './ledger.mts';

/**
 * Defines one region a write changed, as offsets into the file as written.
 */
interface TouchedSpan {
  /**
   * The offset one past the region's end.
   */
  readonly end: number;
  /**
   * The text the region replaced, empty for a write carrying the whole file.
   */
  readonly previous: string;
  readonly start: number;
}

/**
 * Locates the regions a write changed in the file as written.
 *
 * The recorder runs after the write, when the file's earlier text is gone, so an edit's region is
 * wherever its replacement now sits and a write carrying the whole file spans all of it. An edit
 * whose replacement no longer appears in the file locates nothing.
 */
const touchedSpansOf = (input: unknown, text: string): TouchedSpan[] => {
  if (stringField(input, 'content') !== undefined) {
    return [{ end: text.length, previous: '', start: 0 }];
  }
  const edits = field(input, 'edits');
  const each: unknown[] = Array.isArray(edits) ? edits : [input];
  return each.flatMap(edit => {
    const replacement = stringField(edit, 'new_string');
    if (replacement === undefined || replacement === '') {
      return [];
    }
    const start = text.indexOf(replacement);
    return start === -1
      ? []
      : [
          {
            end: start + replacement.length,
            previous: stringField(edit, 'old_string') ?? '',
            start,
          },
        ];
  });
};

export interface RecordWriteDocDebtOptions {
  readonly cwd: string;
  readonly isCarried: (added: string, root: string, excludePath: string) => boolean;
}

/**
 * Records in the ledger, for a write from a context outside the prose audience, each top-level
 * declaration the write touched that carries a JSDoc block, and each exported one it introduced
 * without a block, each line naming the top level of the checkout the file sits in.
 *
 * A declaration with a block is recorded whether or not the write changed what the block says: the
 * session that writes the prose afterwards can read a block and keep it, and cannot find one that
 * nobody listed.
 *
 * A declaration counts as introduced only where no top-level declaration of the same kind and name
 * stood in the text before the write, because a type and a value may legally share a name.
 *
 * A write that resolves every merge-conflict hunk it edits with lines from that hunk's two sides
 * alone records nothing.
 */
export const recordWriteDocDebt = (
  payload: unknown,
  { cwd, isCarried }: RecordWriteDocDebtOptions,
): void => {
  const input = field(payload, 'tool_input');
  const filePath = stringField(input, 'file_path');
  if (
    filePath === undefined ||
    filePath === '' ||
    isSpecifierOnlyEdit(input) ||
    isLayoutOnlyEdit(input)
  ) {
    return;
  }
  const absolutePath = resolve(cwd, filePath);
  const checkout = Checkout.containing(absolutePath);
  if (checkout === null) {
    return;
  }
  const repoPath = checkout.relativePathOf(absolutePath);
  if (isMachineWrittenPath(repoPath)) {
    return;
  }
  if (isCarried(new FileWrite(input).addedText, checkout.root, repoPath)) {
    return;
  }
  const contextName = contextNameOf(payload);
  const options = sentinelOptionsOf(payload);
  if (
    libraryEntries(checkout.root, { corpora: RuleCorpora })
      .find(entry => entry.stem === RuleId.Comments)
      ?.audienceIncludes(contextName) !== false ||
    !existsSync(absolutePath) ||
    !canRecord(options.stateDir)
  ) {
    return;
  }
  const text = readTextOrUndefined(absolutePath);
  if (text === undefined) {
    return;
  }
  const before = new FileWrite(input).textBefore(text);
  if (
    resolvesConflictsFromSides(input, { fileText: before }) ||
    isMildProseOnlyWrite(input, { repoPath, text }, before ?? null)
  ) {
    return;
  }
  const spans = touchedSpansOf(input, text);
  if (spans.length === 0) {
    return;
  }
  const agentId = stringField(payload, 'agent_id') || MainContextName;

  const previousDeclarations =
    before === undefined
      ? undefined
      : new Set(
          topLevelDeclarationsOf(before, repoPath).map(({ kind, name }) => `${kind}\0${name}`),
        );

  const owed = topLevelDeclarationsOf(text, repoPath).flatMap(declaration => {
    const hits = spans.filter(span => declaration.start < span.end && declaration.end > span.start);

    const isIntroduced =
      previousDeclarations === undefined
        ? hits.some(span => !span.previous.includes(declaration.name))
        : !previousDeclarations.has(`${declaration.kind}\0${declaration.name}`);
    return hits.length > 0 && (declaration.hasBlock || (declaration.exported && isIntroduced))
      ? [
          {
            agentId,
            declaration: declaration.name,
            hasBlock: declaration.hasBlock,
            kind: declaration.kind,
            repoPath,
          },
        ]
      : [];
  });

  if (owed.length === 0) {
    return;
  }
  const rootField = checkoutRootFieldOf(dirname(absolutePath));
  recordDocDebt(
    owed.map(entry => ({ ...entry, ...rootField })),
    options,
  );
};
