import { stdout } from '@larder/node-lib/output/stdout';
import { dependencyClosure } from '@tooling/github/affected';
import { RootScopeChecks } from '@tooling/monorepo/config/checks';
import { CheckFamily, RootInputs, SuiteInputs } from '@tooling/monorepo/config/local-verifying';
import type { IWorkspace } from '@tooling/monorepo/model';
import {
  fingerprintRootInput,
  isRootChangeInput,
  movedRootScopeInput,
} from '@tooling/monorepo/workspaces/root-changes';

import type { Fingerprints } from './fingerprints.mts';
import type { RevalidatedFamily } from './invalidation.mts';
import type { PlanFacts } from './plan-facts.mts';
import type { CheckRecord } from './types.mts';

import { canonicalBlob, fileStateOf, readFileRecord } from '../../ledger.mts';
import { commandScopeKeyOf } from '../../test-commands.mts';

import { reachOf, readsOf } from './change-set.mts';
import { gitLines } from './checkout.mts';
import { keepsPass } from './invalidation.mts';

export interface RevalidatorQuery {
  readonly command: string;
  readonly family: RevalidatedFamily;
  readonly workspace: IWorkspace;
}

/**
 * Defines the judges a recorded pass is held to once the tree has moved past its fingerprint.
 */
export interface Revalidators {
  readonly keepsRepoFormatPass: (record: CheckRecord) => boolean;
  readonly revalidatorFor: (query: RevalidatorQuery) => (record: CheckRecord) => boolean;
}

interface PathSince {
  readonly from: string;
  readonly path: string;
}

const treeChangeOf = (line: string, base: string, tree: string) => {
  const tab = line.indexOf('\t');
  const fields = line.slice(0, tab).split(' ');
  const status = fields.at(4) ?? '';
  return {
    added: status === 'A',
    after: fields.at(3) ?? '',
    base,
    before: fields.at(2) ?? '',
    deleted: status === 'D',
    path: line.slice(tab + 1),
    status,
    tree,
  };
};

/**
 * Decides whether a recorded pass ran the command the check runs now, and so may be weighed at all,
 * or false where the pass recorded no command.
 */
export const recordedCommandMatches = (
  { command, family }: Pick<RevalidatorQuery, 'command' | 'family'>,
  recorded: string | undefined,
): boolean => {
  if (recorded === undefined) {
    return false;
  }
  return family === CheckFamily.Test
    ? commandScopeKeyOf(recorded) === commandScopeKeyOf(command)
    : recorded === command;
};

/**
 * Builds the judges a recorded pass is held to when its fingerprint has moved.
 */
export const createRevalidators = (facts: PlanFacts, fingerprints: Fingerprints): Revalidators => {
  /**
   * Lists the `diff-tree -r` lines between a recorded run's tree and this one, or null where that
   * tree is gone and the run it recorded can no longer be judged.
   */
  const changesSince = (from: string, run: string): null | string[] => {
    try {
      return gitLines(facts.root, ['diff-tree', '-r', '--no-renames', from, facts.tree]);
    } catch (error) {
      stdout.warn(`note: ${run} ran against a tree that is gone, so it re-runs`, { cause: error });
      return null;
    }
  };
  const sourcesReach = (workspace: IWorkspace, path: string): boolean =>
    facts.sources.reaches(workspace.path, path);
  const rootInputMoved = ({ from, path }: PathSince): boolean =>
    !isRootChangeInput(path) ||
    fingerprintRootInput(path, facts.blobs.read(from, path)) !==
      fingerprintRootInput(path, facts.blobs.read(facts.tree, path));
  return {
    keepsRepoFormatPass: record => {
      const from = record.tree;
      if (record.command !== RootScopeChecks.format.command || from === undefined) {
        return false;
      }
      const lines = changesSince(from, `the last ${RootScopeChecks.format.id}`);
      if (lines === null) {
        return false;
      }
      const since = lines.map(line => ({
        deleted: line.split('\t')[0].endsWith(' D'),
        path: line.split('\t')[1],
      }));
      return (
        movedRootScopeInput({
          changedPaths: since.map(change => change.path),
          inputs: RootScopeChecks.format,
          readBase: path => facts.blobs.read(from, path),
          readHead: path => facts.blobs.read(facts.tree, path),
        }) === null &&
        since.every(
          ({ deleted, path }) =>
            deleted ||
            fileStateOf(
              readFileRecord(facts.root, 'format', path),
              fingerprints.fileEntryOf({ directory: '.', family: 'format', path }).key,
            ) === 'pass',
        )
      );
    },
    revalidatorFor:
      ({ command, family, workspace }) =>
      record => {
        const from = record.tree;
        if (!recordedCommandMatches({ command, family }, record.command) || from === undefined) {
          return false;
        }
        const lines = changesSince(from, `${workspace.name}'s last ${family}`);
        if (lines === null) {
          return false;
        }
        const closureNames = new Set([
          workspace.name,
          ...dependencyClosure(workspace.name, facts.graph.dependencies),
        ]);
        const changes = lines.map(line => treeChangeOf(line, from, facts.tree));
        facts.blobs.prefetch(changes.flatMap(readsOf));
        return changes.every(change => {
          if (
            change.status === 'M' &&
            canonicalBlob(facts.root, change.before) === canonicalBlob(facts.root, change.after)
          ) {
            return true;
          }
          const owner = facts.repository.findWorkspace({ path: change.path });
          return keepsPass(family, {
            isDeleted: change.deleted,
            isOwnedByCheckedWorkspace: owner?.name === workspace.name,
            isRootInput:
              RootInputs.some(
                input => change.path === input || change.path.startsWith(`${input}/`),
              ) && rootInputMoved({ from, path: change.path }),
            isSuiteInput: SuiteInputs.some(input => input === change.path),
            ownerIsCompiled: owner?.isCompiled === true,
            ownerIsInClosure: owner !== null && closureNames.has(owner.name),
            reach: reachOf(change, facts.blobs),
            reachesPath: () => sourcesReach(workspace, change.path),
          });
        });
      },
  };
};
