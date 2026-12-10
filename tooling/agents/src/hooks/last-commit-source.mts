import { readFileSync, realpathSync, writeSync } from 'node:fs';
import { findPackageJSON, registerHooks } from 'node:module';
import { extname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import type { HookSourceLocation } from '../../../monorepo/src/model/claude/types.mts';
import type { ResolveHookContext, ResolveHookSync } from 'node:module';

import {
  HookFallbackChannel,
  HookFallbackSignal,
  HookFallbackVariable,
} from '../../../monorepo/src/config/hook-fallback.mts';
import { HookSourceSnapshot } from '../../../monorepo/src/model/claude/hook-source-snapshot.mts';

interface FailedResolution {
  readonly context: ResolveHookContext;
  readonly nextResolve: Parameters<ResolveHookSync>[2];
  readonly specifier: string;
}

const ExtensionFormats: Readonly<Partial<Record<string, string>>> = {
  '.cjs': 'commonjs',
  '.cts': 'commonjs-typescript',
  '.js': 'module',
  '.json': 'json',
  '.mjs': 'module',
  '.mts': 'module-typescript',
  '.ts': 'module-typescript',
};

const RelativeSpecifierPattern = /^\.\.?\//;

const snapshotFileOf = (location: HookSourceLocation, url: URL): null | string =>
  url.protocol === 'file:' ? HookSourceSnapshot.fileIn(location, fileURLToPath(url)) : null;

const workingFormatOf = (
  url: string,
  loadWorkingFile: () => null | string | undefined,
): string | undefined => {
  try {
    return loadWorkingFile() ?? ExtensionFormats[extname(new URL(url).pathname)];
  } catch (error) {
    process.stderr.write(`${url} takes its format from its extension: ${String(error)}\n`);
    return ExtensionFormats[extname(new URL(url).pathname)];
  }
};

const committedRelativeUrlOf = (
  location: HookSourceLocation,
  { context, specifier }: FailedResolution,
): null | URL => {
  if (!context.parentURL?.startsWith('file:')) {
    return null;
  }
  const url = new URL(specifier, context.parentURL);
  return snapshotFileOf(location, url) === null ? null : url;
};

const workingManifestOf = (specifier: string, parentUrl: string): null | string => {
  try {
    const manifest = findPackageJSON(specifier, parentUrl);
    return manifest === undefined ? null : realpathSync(manifest);
  } catch (error) {
    process.stderr.write(
      `${specifier} has no manifest the working tree can find from ${parentUrl}: ` +
        `${String(error)}\n`,
    );
    return null;
  }
};

const committedExportOf = (
  { context, nextResolve, specifier }: FailedResolution,
  committedManifestUrl: string,
): null | string => {
  try {
    return nextResolve(specifier, { ...context, parentURL: committedManifestUrl }).url;
  } catch (error) {
    process.stderr.write(
      `${specifier} is not exported by the last commit's manifest at ${committedManifestUrl}: ` +
        `${String(error)}\n`,
    );
    return null;
  }
};

/**
 * Resolves a package specifier the working tree could not resolve to the URL of the checkout path
 * that the last commit's copy of the package exports for it, or null where the last commit holds no
 * such file.
 *
 * Node resolves a package's own name through the `exports` of the nearest manifest before it
 * searches `node_modules`, so a resolution made from the committed manifest reaches the file that
 * manifest exports.
 */
const committedPackageUrlOf = (
  location: HookSourceLocation,
  { context, nextResolve, specifier }: FailedResolution,
): null | URL => {
  if (context.parentURL === undefined) {
    return null;
  }
  const manifest = workingManifestOf(specifier, context.parentURL);
  if (manifest === null) {
    return null;
  }
  const committedManifest = HookSourceSnapshot.fileIn(location, manifest);
  if (committedManifest === null) {
    return null;
  }
  const committedUrl = committedExportOf(
    { context, nextResolve, specifier },
    pathToFileURL(committedManifest).href,
  );
  if (committedUrl === null) {
    return null;
  }
  const url = pathToFileURL(
    join(location.root, relative(location.directory, fileURLToPath(committedUrl))),
  );
  return snapshotFileOf(location, url) === null ? null : url;
};

const committedUrlOf = (location: HookSourceLocation, resolution: FailedResolution): null | URL =>
  RelativeSpecifierPattern.test(resolution.specifier)
    ? committedRelativeUrlOf(location, resolution)
    : committedPackageUrlOf(location, resolution);

const registerSnapshotHooks = (location: HookSourceLocation): void => {
  registerHooks({
    load: (url, context, nextLoad) => {
      const file = snapshotFileOf(location, new URL(url));
      return file === null
        ? nextLoad(url, context)
        : {
            format: workingFormatOf(url, () => nextLoad(url, context).format),
            shortCircuit: true,
            source: readFileSync(file),
          };
    },
    resolve: (specifier, context, nextResolve) => {
      try {
        return nextResolve(specifier, context);
      } catch (error) {
        const url = committedUrlOf(location, { context, nextResolve, specifier });
        if (url === null) {
          throw error;
        }
        process.stderr.write(`${url.href} resolves from the last commit: ${String(error)}\n`);
        return { shortCircuit: true, url: url.href };
      }
    },
  });
};

const announceLoaded = (): void => {
  try {
    writeSync(HookFallbackChannel, `${HookFallbackSignal.Loaded}\n`);
  } catch (error) {
    process.stderr.write(
      `The last commit's source could not report that it loaded: ${String(error)}\n`,
    );
  }
};

const SnapshotDirectory = process.env[HookFallbackVariable.Snapshot];

const SnapshotRoot = process.env[HookFallbackVariable.Root];

if (SnapshotDirectory !== undefined && SnapshotRoot !== undefined) {
  registerSnapshotHooks({ directory: SnapshotDirectory, root: SnapshotRoot });
  announceLoaded();
}
