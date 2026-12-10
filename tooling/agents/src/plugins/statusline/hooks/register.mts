import type { PendingDecisionCounts, UnsavedReading } from '../lib/indicators/readings.mts';
import type { StatuslineEnvironment } from '../lib/toggles.mts';
import type { EngineInterface, Register } from 'claude-code';

import {
  decisionsFileOf,
  formatDecisions,
  formatUnsaved,
  isString,
  parseDecisionCounts,
  parseGitStatus,
  StoreDataDirectory,
} from '../lib/indicators/readings.mts';
import { StatuslineToggles } from '../lib/toggles.mts';

const RefreshIntervalMs = 2000;

const IndicatorSeparator = ' │ ';

const UnknownUnsaved: UnsavedReading = {
  changedFiles: 0,
  hasUpstream: false,
  isKnown: false,
  isSafe: false,
  unpushedCommits: 0,
};

const runGit = async ($: EngineInterface, args: readonly string[]): Promise<null | string> => {
  const { exitCode, stdout } = await $.process.run(['git', ...args]);
  return exitCode === 0 ? stdout : null;
};

const readEnvironment = async ($: EngineInterface): Promise<StatuslineEnvironment> => {
  const env = await $.settings.read({ key: 'env' });
  if (typeof env !== 'object' || env === null) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(env).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  );
};

const readDecisionCounts = async ($: EngineInterface): Promise<null | PendingDecisionCounts> => {
  const [root, sessionId] = await Promise.all([
    runGit($, ['rev-parse', '--show-toplevel']),
    $.session.id(),
  ]);
  if (root === null) {
    return null;
  }
  const file = `${root.trim()}/${StoreDataDirectory}/${decisionsFileOf(sessionId)}`;
  return (await $.fs.exists(file))
    ? parseDecisionCounts(await $.fs.read(file))
    : { blocking: 0, waiting: 0 };
};

const decisionsIndicator = async ($: EngineInterface): Promise<string> =>
  formatDecisions(await readDecisionCounts($));

const unpushedCommits = async (
  $: EngineInterface,
  aheadOfUpstream: null | number,
): Promise<null | number> => {
  if (aheadOfUpstream !== null) {
    return aheadOfUpstream;
  }
  const count = await runGit($, ['rev-list', '--count', 'HEAD', '--not', '--remotes']);
  return count === null ? null : Number.parseInt(count, 10);
};

const readUnsaved = async ($: EngineInterface): Promise<UnsavedReading> => {
  const status = await runGit($, ['status', '--porcelain=v2', '--branch']);
  if (status === null) {
    return UnknownUnsaved;
  }
  const { aheadOfUpstream, changedFiles, hasUpstream } = parseGitStatus(status);
  const commits = await unpushedCommits($, aheadOfUpstream);
  if (commits === null) {
    return UnknownUnsaved;
  }
  return {
    changedFiles,
    hasUpstream,
    isKnown: true,
    isSafe: changedFiles === 0 && commits === 0,
    unpushedCommits: commits,
  };
};

const unsavedIndicator = async ($: EngineInterface): Promise<string> =>
  formatUnsaved(await readUnsaved($));

const isPanelOnly = async ($: EngineInterface): Promise<boolean> => {
  const surfaces = await $.session.surfaces();
  return surfaces.includes('vscode') && !surfaces.includes('terminal');
};

const statusText = async ($: EngineInterface): Promise<string | undefined> => {
  const toggles = new StatuslineToggles(await readEnvironment($));
  if (!toggles.isEnabled()) {
    return undefined;
  }
  const [decisions, unsaved] = await Promise.all([
    toggles.shows('decisions') ? decisionsIndicator($) : undefined,
    toggles.shows('unsaved') ? unsavedIndicator($) : undefined,
  ]);
  const indicators = [decisions ?? null, unsaved ?? null].filter(isString);
  return indicators.length === 0 ? undefined : indicators.join(IndicatorSeparator);
};

const RefreshThrottle: { lastRefreshAt: null | number } = { lastRefreshAt: null };

const refresh = async ($: EngineInterface, isForced: boolean): Promise<void> => {
  if (!(await isPanelOnly($))) {
    return;
  }
  const now = await $.clock.now();
  if (
    !isForced &&
    RefreshThrottle.lastRefreshAt !== null &&
    now - RefreshThrottle.lastRefreshAt < RefreshIntervalMs
  ) {
    return;
  }
  RefreshThrottle.lastRefreshAt = now;
  $.ui.status(await statusText($));
};

const refreshInBackground = ($: EngineInterface, isForced: boolean): void => {
  void refresh($, isForced).catch((error: unknown) => {
    $.ui.log(`statusline: the status refresh failed: ${String(error)}`, { to: 'debug' });
  });
};

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e);
    refreshInBackground($, false);
    return started;
  });

  on('tool.call', async ($, e, next) => {
    const called = await next(e);
    refreshInBackground($, false);
    return called;
  });

  on('turn.complete', async ($, e, next) => {
    const completed = await next(e);
    refreshInBackground($, true);
    return completed;
  });
};
