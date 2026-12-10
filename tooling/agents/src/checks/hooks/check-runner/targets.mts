import { existsSync, realpathSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import {
  changedFiles,
  Checkout,
  checkoutRootOf,
  checkoutsWithin,
  rootsToCheck,
  touchedFilesOf,
} from '@tooling/github/checkouts';
import { isLocalPath } from '@tooling/github/git/files';
import { isMachineWrittenPath } from '@tooling/monorepo/config/paths';

import type { HookPayload } from './types.mts';
import type { CheckTarget } from '../../run-target.mts';

interface CheckTargetsFields {
  readonly launchRoot: string;
  readonly payload: HookPayload;
}

/**
 * Resolves the files a hook payload asks to check, as one target per checkout holding them, at the
 * after-edit, Stop and subagent Stop passes.
 */
export class CheckTargets {
  public get afterEdit(): CheckTarget | null {
    if (
      this.#payload.tool_input?.file_path === undefined ||
      this.#payload.tool_input.file_path === ''
    ) {
      return null;
    }
    const file = resolve(this.#launchRoot, this.#payload.tool_input.file_path);
    if (!existsSync(file)) {
      return null;
    }
    const realFile = realpathSync(file);
    const root = checkoutRootOf(realFile);
    if (root === null || !Checkout.at(this.#launchRoot).isSameRepositoryAs(root)) {
      return null;
    }
    if (isMachineWrittenPath(relative(realpathSync(root), realFile))) {
      return null;
    }
    return { files: [realFile], root: realpathSync(root) };
  }

  public get atStop(): CheckTarget[] {
    const written = touchedFilesOf(this.#payload);
    return rootsToCheck(this.#payload, this.#launchRoot)
      .map(root => ({
        files: changedFiles(root)
          .map(file => join(root, file))
          .filter(file => written.has(file)),
        root,
      }))
      .filter(target => target.files.length > 0);
  }

  public get atStopLocal(): CheckTarget[] {
    const filesByRoot = new Map<string, string[]>();
    for (const written of touchedFilesOf(this.#payload)) {
      if (!existsSync(written)) {
        continue;
      }
      const file = realpathSync(written);
      const holder = checkoutRootOf(file);
      const root = holder === null ? undefined : checkoutsWithin([holder], this.#launchRoot).at(0);
      if (root === undefined) {
        continue;
      }
      const checkoutPath = relative(root, file);
      if (!isMachineWrittenPath(checkoutPath) && isLocalPath(checkoutPath, { cwd: root })) {
        filesByRoot.set(root, [...(filesByRoot.get(root) ?? []), file]);
      }
    }
    return [...filesByRoot].map(([root, files]) => ({ files, root }));
  }

  readonly #launchRoot: string;
  readonly #payload: HookPayload;

  private constructor({ launchRoot, payload }: CheckTargetsFields) {
    this.#launchRoot = launchRoot;
    this.#payload = payload;
  }

  public static of(fields: CheckTargetsFields): CheckTargets {
    return new CheckTargets(fields);
  }

  public atSubagentStop(written: ReadonlySet<string>): CheckTarget[] {
    const launch = Checkout.at(this.#launchRoot);
    const roots = new Set(
      [...written].flatMap(file => {
        const root = checkoutRootOf(file);
        return root === null || !launch.isSameRepositoryAs(root) ? [] : [realpathSync(root)];
      }),
    );
    return [...roots]
      .map(root => ({
        files: changedFiles(root).flatMap(file => {
          const changed = join(root, file);
          return written.has(changed) && !isMachineWrittenPath(file) ? [changed] : [];
        }),
        root,
      }))
      .filter(target => target.files.length > 0);
  }

  public isLocal({ files, root }: CheckTarget): boolean {
    return files.every(file => isLocalPath(relative(root, file), { cwd: root }));
  }
}
