import type { EngineInterface, Register, Timer } from 'claude-code';

import {
  CommandDescription,
  CommandName,
  PaneId,
  PaneTitle,
  RefreshIntervalMs,
  StatusScriptPath,
  UnreadableLine,
} from '../lib/constants.mts';

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null;

const isPaneRender = (event: unknown): boolean =>
  isRecord(event) && event.component === 'Pane' && event.requestId === PaneId;

export const readPanelLines = async ($: EngineInterface): Promise<string[]> => {
  const [checkout, sessionId] = await Promise.all([
    $.process.run(['git', 'rev-parse', '--show-toplevel']),
    $.session.id(),
  ]);
  if (checkout.exitCode !== 0) {
    return [UnreadableLine];
  }
  const { exitCode, stdout } = await $.process.run([
    'node',
    `${checkout.stdout.trim()}/${StatusScriptPath}`,
    'show',
    '--session',
    sessionId,
  ]);
  if (exitCode !== 0) {
    return [UnreadableLine];
  }
  const shown = stdout.trimEnd();
  return shown === '' ? [] : shown.split('\n');
};

let lines: string[] = [];

let poll: Timer | undefined;

const refresh = async ($: EngineInterface): Promise<void> => {
  lines = await readPanelLines($).catch((error: unknown) => {
    $.ui.log(`pr-progress-panel: the status refresh failed: ${String(error)}`, { to: 'debug' });
    return [UnreadableLine];
  });
  $.ui.invalidate('ui.render');
};

export const register: Register = on => {
  on('session.start', async ($, event, next) => {
    await $.command.register({ description: CommandDescription, name: CommandName });
    return next(event);
  });

  on('command.run', async ($, event, next) => {
    if (!isRecord(event) || event.command !== CommandName) {
      return next(event);
    }
    poll ??= $.clock.every(RefreshIntervalMs, () => {
      void refresh($);
    });
    await refresh($);
    await $.ui.open({ id: PaneId, title: PaneTitle });
    return { text: 'Opened the pull request progress panel.' };
  });

  on('ui.close', async (_$, event, next) => {
    if (isRecord(event) && event.id === PaneId) {
      poll?.cancel();
      poll = undefined;
    }
    return next(event);
  });

  on('ui.render', async ($, event, next) => {
    if (!isPaneRender(event)) {
      return next(event);
    }
    const { Box, Text } = $.ui.resolve(event);
    return h(Box, { flexDirection: 'column' }, ...lines.map(line => h(Text, null, line)));
  });
};
