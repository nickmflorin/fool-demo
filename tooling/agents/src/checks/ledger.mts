import { relative } from 'node:path';

import { blobHashAt } from '@tooling/github/git/revisions';
import { gitOrNull } from '@tooling/github/git/runner';
import type { SnapshotTreeOptions } from '@tooling/github/git/trees';
import { entriesAt, snapshotTree } from '@tooling/github/git/trees';
import { CheckTool } from '@tooling/monorepo/config/checks';
import {
  HeadKeyedFamilies,
  LocalVerifyingFileFamily,
} from '@tooling/monorepo/config/local-verifying';

import type { FileCheck } from './families/outcome.mts';

import {
  configDigestAt,
  configInputsOf,
  isTrustedPass,
  readFileRecord,
  recordFixerRewrite,
  writeFileRecord,
} from '../skills/local-verifying/index.mts';

import { workspaceOf } from './families/eslint.mts';

/**
 * Defines the ledger family each file check records its passes under, and the families whose
 * current pass it accepts in place of running.
 */
export const CheckFamilies = {
  [CheckTool.Cspell]: {
    records: LocalVerifyingFileFamily.Spelling,
    trusts: [LocalVerifyingFileFamily.Spelling],
  },
  [CheckTool.Eslint]: {
    records: LocalVerifyingFileFamily.LintProgramFree,
    trusts: [LocalVerifyingFileFamily.LintProgramFree, LocalVerifyingFileFamily.Lint],
  },
  [CheckTool.EslintTyped]: null,
  [CheckTool.Jsdoc]: {
    records: LocalVerifyingFileFamily.Jsdoc,
    trusts: [LocalVerifyingFileFamily.Jsdoc],
  },
  [CheckTool.Prettier]: {
    records: LocalVerifyingFileFamily.Format,
    trusts: [LocalVerifyingFileFamily.Format],
  },
  [CheckTool.RuleDiff]: null,
} as const satisfies Record<
  FileCheck,
  null | {
    readonly records: LocalVerifyingFileFamily;
    readonly trusts: readonly LocalVerifyingFileFamily[];
  }
>;

/**
 * Defines what a run reads from, and writes to, the local-verifying ledger of one checkout.
 */
export interface CheckLedger {
  /**
   * A callback that answers whether the ledger holds a pass for an absolute file that a check may
   * accept in place of running, at the file's content and configuration when the run began.
   */
  readonly isVerified: (tool: FileCheck, file: string) => boolean;
  /**
   * The ledger write for the absolute files a check judged and left with no finding, at the content
   * they hold now.
   */
  readonly recordPasses: (tool: FileCheck, files: readonly string[]) => void;
  /**
   * The ledger write for the run's own rewrites of repository-relative files, entered as a fixer's.
   */
  readonly recordRewrites: (paths: readonly string[]) => void;
}

/**
 * Builds the ledger of one checkout, snapshotting its working state before any check runs.
 *
 * The snapshot fixes each file's blob and the configuration it is judged under before anything is
 * rewritten, which is both what a recorded pass is compared against and what a rewrite is recorded
 * as descending from. The configuration always comes from the working tree, whatever tree the blobs
 * come from, because ESLint and Prettier load it from disk: at a commit, an unstaged edit to a
 * config is what the check runs under.
 *
 * @param {string} root The checkout root.
 * @param {SnapshotTreeOptions} [options]
 *   The state whose blobs the run judges: the working tree by default, or the index for a commit.
 */
export const ledgerFor = (root: string, options?: SnapshotTreeOptions): CheckLedger => {
  const tree = snapshotTree(root, options);
  const configTree = options?.source === 'index' ? snapshotTree(root) : tree;
  const blobs = new Map<string, string>();
  const configs = new Map<string, string>();
  const heads = new Map<string, string>();

  const entryBlobOf = (path: string): string => {
    const entry = entriesAt(root, tree, [path]).get(path);
    /* istanbul ignore next -- entriesAt answers every path it is given, `absent` where nothing is
       on disk. Permanent: a Map lookup is typed as possibly missing whatever the map holds. */
    if (entry === undefined) {
      return 'absent';
    }
    return entry;
  };
  const blobBefore = (path: string): string => {
    const blob = blobs.get(path) ?? entryBlobOf(path);
    blobs.set(path, blob);
    return blob;
  };
  const headBlobOf = (path: string): string => {
    const blob = heads.get(path) ?? blobHashAt(path, { cwd: root, revision: 'HEAD' }) ?? 'absent';
    heads.set(path, blob);
    return blob;
  };
  const configOf = (family: LocalVerifyingFileFamily, file: string): string => {
    const workspace =
      family === LocalVerifyingFileFamily.Lint ||
      family === LocalVerifyingFileFamily.LintProgramFree
        ? relative(root, workspaceOf(file, root) ?? root) || '.'
        : '.';
    const key = `${family}|${workspace}`;
    const config =
      configs.get(key) ?? configDigestAt(root, configTree, configInputsOf(family, workspace));
    configs.set(key, config);
    return config;
  };
  const baseOf = (family: LocalVerifyingFileFamily, path: string): string =>
    HeadKeyedFamilies.some(keyed => keyed === family) ? headBlobOf(path) : '';
  return {
    isVerified: (tool, file) => {
      const path = relative(root, file);
      return (CheckFamilies[tool]?.trusts ?? []).some(family => {
        const record = readFileRecord(root, family, path);
        return (
          record?.status === 'pass' &&
          isTrustedPass(record, {
            base: baseOf(family, path),
            blob: blobBefore(path),
            config: configOf(family, file),
          })
        );
      });
    },
    recordPasses: (tool, files) => {
      const family = CheckFamilies[tool]?.records;
      if (family === undefined) {
        return;
      }
      const at = new Date().toISOString();
      for (const file of files) {
        const path = relative(root, file);
        const blob = gitOrNull(['hash-object', '--', path], { cwd: root })?.trim();
        if (blob !== undefined) {
          writeFileRecord(root, {
            at,
            base: baseOf(family, path),
            blob,
            blockingRules: [],
            closure: '',
            config: configOf(family, file),
            family,
            path,
            status: 'pass',
            typeAwareMessages: 0,
            typeAwareRules: [],
          });
        }
      }
    },
    recordRewrites: paths => {
      for (const path of paths) {
        const after = gitOrNull(['hash-object', '--', path], { cwd: root });
        if (after !== null) {
          recordFixerRewrite(root, blobBefore(path), after.trim());
        }
      }
    },
  };
};
